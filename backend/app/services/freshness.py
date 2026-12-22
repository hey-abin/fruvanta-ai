"""Recognition + Freshness agents.

Provider chain (first one that is configured and works wins):
  1. local   – your own Keras EfficientNetB0 at MODEL_PATH, with real Grad-CAM heatmap
  2b. detector + model – when no online AI answers: a Hugging Face YOLO detector (models/detector.onnx) finds
     each item, the freshness model rates it. Runs on our own server, no outside API or key.
  2. model (+ gemini) – the Hugging Face model hafeezaismail/fruit-freshness-convnext, converted to ONNX
     (models/freshness.onnx, runs on CPU with onnxruntime). Heat map = occlusion map from the model itself.
     When GEMINI_API_KEY is set, Gemini vision runs in parallel to (a) reject photos that are not food,
     (b) name foods the model was not trained on (tomato, spinach, carrot, mango) and (c) catch "use soon".
  3. gemini  – Gemini vision alone (no ONNX model file)
  4. huggingface – HF Inference API (HF_TOKEN + HF_MODEL_ID), for models Hugging Face hosts
  5. demo    – colour heuristic so the app works end to end without any key. Clearly labelled "demo".

Every provider returns: {food, status, confidence, heatmap(PIL.Image|None), provider}
food is None when nothing was recognised.
"""
from __future__ import annotations

import io
import json
import logging
import re
from pathlib import Path

import numpy as np
import requests
from PIL import Image, ImageFilter

from ..knowledge import FOODS

log = logging.getLogger(__name__)

ALIASES = {
    "banana": "banana", "bananas": "banana", "tomato": "tomato", "tomatoes": "tomato",
    "spinach": "spinach", "apple": "apple", "apples": "apple", "carrot": "carrot", "carrots": "carrot",
    "orange": "orange", "oranges": "orange", "grape": "grapes", "grapes": "grapes",
    "mango": "mango", "mangoes": "mango", "mangos": "mango", "guava": "guava", "guavas": "guava",
}


class NotRecognised(Exception):
    pass


# ------------------------------------------------------------------ helpers
def parse_label(label: str):
    """'rottenbanana', 'Banana_Spoiled', 'fresh apples', 'overripe_mango' -> (food_key, status)."""
    s = label.lower()
    status = None
    if re.search(r"rotten|spoil|stale|bad|mould|mold|decay", s):
        status = "spoiled"
    elif re.search(r"overripe|ripe_soon|use_?soon|semi", s):
        status = "soon"
    elif re.search(r"fresh|good|ripe|healthy", s):
        status = "fresh"
    food = None
    for alias in sorted(ALIASES, key=len, reverse=True):
        if alias in s:
            food = ALIASES[alias]
            break
    return food, status


def _prep(img: Image.Image, size=224):
    img = img.convert("RGB")
    return img.resize((size, size))


def _hsv(arr):
    """arr: float RGB 0..1 -> h (deg), s, v."""
    r, g, b = arr[..., 0], arr[..., 1], arr[..., 2]
    mx, mn = arr.max(-1), arr.min(-1)
    d = mx - mn + 1e-6
    h = np.where(mx == r, (g - b) / d % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) * 60
    s = np.where(mx > 0, (mx - mn) / (mx + 1e-6), 0)
    return h, s, mx


def foreground_mask(arr):
    """Pixels that differ from the border colour (the background)."""
    border = np.concatenate([arr[:8].reshape(-1, 3), arr[-8:].reshape(-1, 3),
                             arr[:, :8].reshape(-1, 3), arr[:, -8:].reshape(-1, 3)])
    bg = np.median(border, 0)
    dist = np.sqrt(((arr - bg) ** 2).sum(-1))
    mask = dist > 0.18
    # if the subject fills the frame, the border is the subject: fall back to everything
    if mask.mean() < 0.04:
        mask = np.ones(mask.shape, bool)
    return mask


def saliency_heatmap(img: Image.Image, weight=None) -> Image.Image:
    """Overlay a blue→red heat map on the photo (approximation of 'where the AI looked')."""
    base = _prep(img, 448)
    arr = np.asarray(base, dtype=np.float32) / 255
    if weight is None:
        h, s, v = _hsv(arr)
        fg = foreground_mask(arr).astype(np.float32)
        dark = ((v < 0.3) | ((s > 0.3) & (v < 0.45) & (h > 10) & (h < 45))).astype(np.float32)
        weight = fg * (0.45 + 0.55 * dark) + 0.15 * s
    w = Image.fromarray((np.clip(weight / (weight.max() + 1e-6), 0, 1) * 255).astype(np.uint8))
    w = w.resize(base.size).filter(ImageFilter.GaussianBlur(18))
    return _overlay(base, np.asarray(w, dtype=np.float32) / 255)


def _overlay(base: Image.Image, cam: np.ndarray) -> Image.Image:
    cam = (cam - cam.min()) / (cam.max() - cam.min() + 1e-6)
    # simple jet colour map
    r = np.clip(1.5 - np.abs(4 * cam - 3), 0, 1)
    g = np.clip(1.5 - np.abs(4 * cam - 2), 0, 1)
    b = np.clip(1.5 - np.abs(4 * cam - 1), 0, 1)
    heat = np.stack([r, g, b], -1)
    arr = np.asarray(base, dtype=np.float32) / 255
    alpha = (0.25 + 0.35 * cam)[..., None]
    out = arr * (1 - alpha) + heat * alpha
    return Image.fromarray((out * 255).astype(np.uint8))


# ------------------------------------------------------------------ demo provider
REF_FILE = Path(__file__).resolve().parent.parent / "reference" / "samples.json"
_refs = None


def dhash(img: Image.Image, size=8) -> int:
    g = np.asarray(img.convert("L").resize((size + 1, size), Image.LANCZOS), dtype=np.int16)
    bits = (g[:, 1:] > g[:, :-1]).flatten()
    return int("".join("1" if b else "0" for b in bits), 2)


def _match_sample(img):
    """Demo only: recognise the bundled sample photos (see web/public/images/CREDITS.md)."""
    global _refs
    if _refs is None:
        _refs = json.loads(REF_FILE.read_text()) if REF_FILE.exists() else []
    h = dhash(img)
    best = min(_refs, key=lambda r: bin(h ^ int(r["hash"], 16)).count("1"), default=None)
    if best and bin(h ^ int(best["hash"], 16)).count("1") <= 8:
        return best
    return None


def demo_predict(img: Image.Image):
    ref = _match_sample(img)
    if ref:
        return {"food": ref["food"], "status": ref["status"], "confidence": ref["confidence"],
                "heatmap": saliency_heatmap(img), "provider": "demo"}
    # an unknown photo could be anything (a person, a pet, a toy): never guess a fruit from its colours
    raise NotRecognised("no AI available and not one of the sample photos")


def colour_guess(img: Image.Image):
    """Very rough colour-and-shape guess. Only used when no AI model is configured."""
    arr = np.asarray(_prep(img), dtype=np.float32) / 255
    h, s, v = _hsv(arr)
    if v.mean() < 0.08:
        raise NotRecognised("too dark")
    fg = foreground_mask(arr)
    col = fg & (s > 0.35) & (v > 0.3)
    if col.mean() < 0.06:
        raise NotRecognised("no fruit colours")
    hc, vc, sc = h[col], v[col], s[col]
    share = lambda m: float(m.mean())
    purple = share(((hc >= 250) & (hc < 345)) | ((hc >= 345) & (vc < 0.6)))
    red = share(((hc < 14) | (hc >= 345)) & (vc >= 0.45))
    green = share((hc >= 68) & (hc < 170))
    warm = (hc >= 14) & (hc < 68)
    warm_hue = float(hc[warm].mean()) if warm.any() else 0
    ys, xs = np.nonzero(col)
    ev = np.sort(np.linalg.eigvalsh(np.cov(np.stack([xs, ys]).astype(float))))
    elong = float(ev[1] / max(ev[0], 1e-6))

    scores = {"grapes": purple * 1.6, "red": red, "green": green, "warm": share(warm)}
    top = max(scores, key=scores.get)
    if top == "grapes":
        food = "grapes"
    elif top == "red":
        food = "tomato" if float(sc.mean()) > 0.7 and elong < 1.8 else "apple"
    elif top == "green":
        food = "spinach" if float(vc[(hc >= 68) & (hc < 170)].mean()) < 0.6 else "guava"
    elif warm_hue < 26:
        food = "carrot"
    elif warm_hue < 38:
        food = "banana" if elong > 1.6 else "orange"
    elif warm_hue < 46:
        food = "banana"
    else:
        food = "mango"

    region = fg
    dark = float(((v < 0.25) & region).sum() / max(region.sum(), 1))
    brown = float(((s > 0.25) & (v < 0.45) & (h > 10) & (h < 45) & region).sum() / max(region.sum(), 1))
    spoil = dark * 0.6 + brown
    status = "spoiled" if spoil > 0.35 else ("soon" if spoil > 0.15 else "fresh")
    confidence = float(np.clip(58 + scores[top] * 25, 55, 80))   # a colour guess is never "very sure"
    return {"food": food, "status": status, "confidence": confidence}


# ------------------------------------------------------------------ hugging face provider
HF_URL = "https://router.huggingface.co/hf-inference/models/{model}"


def hf_predict(img: Image.Image, token: str, model_id: str):
    buf = io.BytesIO()
    img.convert("RGB").save(buf, "JPEG", quality=90)
    r = requests.post(HF_URL.format(model=model_id), data=buf.getvalue(), timeout=40,
                      headers={"Authorization": f"Bearer {token}", "Content-Type": "image/jpeg"})
    if r.status_code != 200:
        raise RuntimeError(f"HF {r.status_code}: {r.text[:200]}")
    preds = r.json()
    if isinstance(preds, dict):
        raise RuntimeError(f"HF error: {preds}")
    preds = sorted(preds, key=lambda p: p.get("score", 0), reverse=True)
    food, status, score = None, None, 0.0
    for p in preds[:5]:
        f, st = parse_label(p.get("label", ""))
        if f:
            food, status, score = f, st, float(p.get("score", 0))
            break
    if not food:
        raise NotRecognised(f"labels not mapped: {[p.get('label') for p in preds[:3]]}")
    if status is None:
        # model only knows the fruit type: estimate freshness from colour
        status = colour_guess(img)["status"]
    if status == "fresh" and score < 0.6:
        status = "soon"
    return {"food": food, "status": status, "confidence": score * 100,
            "heatmap": saliency_heatmap(img), "provider": "huggingface"}


# ------------------------------------------------------------------ ONNX model (converted from Hugging Face)
MODELS_DIR = Path(__file__).resolve().parent.parent.parent / "models"
_onnx = {"session": None, "meta": None, "path": None}


def _onnx_load(cfg):
    setting = cfg.get("ONNX_MODEL_PATH") or ""
    if setting.lower() == "off":
        return None
    path = Path(setting or MODELS_DIR / "freshness.onnx")
    if _onnx["path"] == str(path):
        return _onnx["session"]
    _onnx.update(path=str(path), session=None, meta=None)
    meta = path.with_suffix(".json")
    if not path.exists() or not meta.exists():
        return None
    try:
        import onnxruntime as ort  # optional dependency

        opts = ort.SessionOptions()
        opts.intra_op_num_threads = 2
        _onnx["session"] = ort.InferenceSession(str(path), opts, providers=["CPUExecutionProvider"])
        _onnx["meta"] = json.loads(meta.read_text())
    except Exception as e:  # pragma: no cover
        log.warning("Could not load ONNX model: %s", e)
    return _onnx["session"]


def onnx_available(cfg) -> bool:
    return _onnx_load(cfg) is not None


def _onnx_input(img: Image.Image, meta) -> np.ndarray:
    """ConvNeXt preprocessing: resize shortest edge to size/crop_pct (bicubic), centre crop, normalise."""
    size = int(meta.get("size", 224))
    short = int(size / meta.get("crop_pct", 0.875))
    im = img.convert("RGB")
    w, h = im.size
    scale = short / min(w, h)
    im = im.resize((max(size, round(w * scale)), max(size, round(h * scale))), Image.BICUBIC)
    w, h = im.size
    left, top = (w - size) // 2, (h - size) // 2
    im = im.crop((left, top, left + size, top + size))
    arr = np.asarray(im, dtype=np.float32) / 255
    arr = (arr - np.array(meta["mean"], np.float32)) / np.array(meta["std"], np.float32)
    return arr.transpose(2, 0, 1)[None]


def _onnx_run(x: np.ndarray) -> np.ndarray:
    sess = _onnx["session"]
    return sess.run(None, {sess.get_inputs()[0].name: x.astype(np.float32)})[0]


def _model_foods(meta):
    out = {}
    for i, label in enumerate(meta["labels"]):
        food, status = parse_label(label)
        if food:
            out.setdefault(food, {})[status] = i
    return out


def onnx_predict(img: Image.Image, cfg):
    """Returns {food, status, confidence, p_rotten, probs} from the converted Hugging Face model, or None."""
    if not _onnx_load(cfg):
        return None
    meta = _onnx["meta"]
    x = _onnx_input(img, meta)
    probs = _onnx_run(x)[0]
    foods = _model_foods(meta)
    # score each fruit by fresh+rotten probability
    best, best_mass = None, 0.0
    for food, idx in foods.items():
        mass = float(sum(probs[i] for i in idx.values()))
        if mass > best_mass:
            best, best_mass = food, mass
    if best is None:
        return None
    idx = foods[best]
    p_rot = float(probs[idx["spoiled"]]) / max(best_mass, 1e-6) if "spoiled" in idx else 0.0
    status = "spoiled" if p_rot >= 0.6 else ("soon" if p_rot >= 0.25 else "fresh")
    conf = best_mass * (p_rot if status == "spoiled" else 1 - p_rot if status == "fresh" else 0.75)
    target = idx["spoiled"] if status == "spoiled" else idx.get("fresh", idx.get("spoiled"))
    per_food = {}
    for food, ix in foods.items():
        mass = float(sum(probs[i] for i in ix.values()))
        per_food[food] = {"mass": mass, "p_rot": float(probs[ix["spoiled"]]) / max(mass, 1e-6) if "spoiled" in ix else 0.0}
    return {"food": best, "status": status, "confidence": float(conf * 100), "p_rotten": p_rot, "foods": per_food,
            "x": x, "target": target, "top_label": meta["labels"][int(np.argmax(probs))], "top_p": float(probs.max())}


def _status_from(p_rot):
    return "spoiled" if p_rot >= 0.6 else ("soon" if p_rot >= 0.25 else "fresh")


CROSS_CHECK = {"apple", "orange"}  # detector classes that look-alikes (tomato, carrot) get pushed into


def _tomato_red(crop: Image.Image) -> bool:
    """Glossy, deep, evenly saturated red: what tomatoes look like (apples are duller, streaked or two-tone)."""
    arr = np.asarray(crop.convert("RGB").resize((64, 64)), dtype=np.float32) / 255
    h, s, v = _hsv(arr)
    col = (s > 0.35) & (v > 0.3)
    if col.mean() < 0.15:
        return False
    hue = np.where(h[col] > 180, h[col] - 360, h[col])  # red wraps round 0 degrees
    return bool(float(np.median(s[col])) > 0.82 and -22 < float(np.median(hue)) < 10)


def _colour_status(crop: Image.Image) -> str:
    try:
        return colour_guess(crop)["status"]
    except NotRecognised:
        return "fresh"


def local_multi(img: Image.Image, cfg):
    """No online AI: the Hugging Face detector finds each item, the freshness model rates each one."""
    from . import detector

    found = detector.detect(img, cfg)
    if not found:
        return None
    items = []
    for d in found:
        m = onnx_predict(_crop(img, d["box"]), cfg)
        food, score = d["food"], d["score"]
        if m:
            best = max(m["foods"].items(), key=lambda kv: kv[1]["mass"])
            # the freshness model also knows fruit types: let it correct an unsure or untracked detector label
            # (renaming a box the detector called something else needs a sure answer: a tennis ball is 0.68 "guava")
            if best[0] in FOODS and best[1]["mass"] >= (RENAME if food is None else 0.5) and (
                    food is None or (score < 0.6 and best[0] != food)):
                food, score = best[0], max(score, best[1]["mass"])
        if food not in FOODS:
            # the detector only knows produce, so it calls a hand "peach" or a ball "watermelon":
            # a label the freshness model cannot confirm is never shown
            continue
        label = FOODS[food]["name"]
        # Cross-check: the detector was never trained on tomatoes or carrots, so it calls a tomato "apple" and a
        # carrot "orange". The freshness model knows real apples and oranges well (>= 0.5 on them, < 0.2 on the
        # look-alikes), so when it does not agree we do not show the detector's name.
        if food in CROSS_CHECK and m and m["foods"].get(food, {}).get("mass", 0) < 0.3:
            crop = _crop(img, d["box"])
            if food == "apple" and score >= 0.85 and _tomato_red(crop):
                items.append({"food": "tomato", "label": FOODS["tomato"]["name"], "status": _colour_status(crop),
                              "confidence": 55.0, "box": d["box"], "model_agrees": None})
            else:
                items.append({"food": None, "label": "Not sure", "status": "fresh", "confidence": 30.0,
                              "box": d["box"], "model_agrees": None})
            continue
        if not (m and m["foods"].get(food, {}).get("mass", 0) >= AGREE):
            continue  # the second model does not see this fruit either (an owl is not a banana)
        item = {"food": food, "label": label, "status": "fresh",
                "confidence": score * 100, "box": d["box"], "model_agrees": None}
        if food in FOODS and m and food in m["foods"]:
            p_rot = m["foods"][food]["p_rot"]
            item["status"] = _status_from(p_rot)
            certainty = abs(p_rot - 0.5) * 2  # 0 = coin flip, 1 = certain
            item["confidence"] = 100 * score * (0.6 + 0.4 * certainty)
        items.append(item)
    if not any(it["food"] in FOODS for it in items):
        return None
    return _order(items)


AGREE = 0.4  # freshness-model share a detector box needs (real fruit: 0.5-0.9; animals, hands, flowers: < 0.31)
RENAME = 0.72  # to rename a detector box (real guavas 0.74-0.87)
SINGLE = 0.7  # whole-photo certainty for the one-item fallback (fruit photos 0.74-0.86; a tennis ball 0.68)


def occlusion_heatmap(img: Image.Image, x: np.ndarray, target: int, grid=7) -> Image.Image:
    """'Where the AI looked': grey out each cell of a grid and measure how much the model's answer drops."""
    _, _, H, W = x.shape
    ch, cw = H // grid, W // grid
    batch = np.repeat(x, grid * grid, axis=0)
    for k in range(grid * grid):
        r, c = divmod(k, grid)
        batch[k, :, r * ch:(r + 1) * ch + (H % grid if r == grid - 1 else 0),
              c * cw:(c + 1) * cw + (W % grid if c == grid - 1 else 0)] = 0.0  # 0 = mean colour after normalising
    base = float(_onnx_run(x)[0][target])
    drops = np.empty(grid * grid, np.float32)
    for s in range(0, grid * grid, 16):
        drops[s:s + 16] = base - _onnx_run(batch[s:s + 16])[:, target]
    cam = np.clip(drops.reshape(grid, grid), 0, None)
    if cam.max() <= 1e-4:  # the model is equally sure everywhere: fall back to the colour saliency map
        return saliency_heatmap(img)
    # map the centre-cropped grid back onto the square preview used by the result screen
    base_img = _prep(img, 448)
    cam_img = Image.fromarray((cam / cam.max() * 255).astype(np.uint8)).resize((448, 448), Image.BICUBIC)
    cam_img = cam_img.filter(ImageFilter.GaussianBlur(10))
    return _overlay(base_img, np.asarray(cam_img, dtype=np.float32) / 255)


# ------------------------------------------------------------------ local keras provider
_model = None


def local_predict(img: Image.Image, model_path: str, labels: list[str]):
    """EfficientNetB0 classifier + Grad-CAM. Needs tensorflow installed (see requirements-ml.txt)."""
    global _model
    import tensorflow as tf  # noqa: lazy import, optional dependency

    if _model is None:
        _model = tf.keras.models.load_model(model_path)
    x = np.asarray(_prep(img), dtype=np.float32)[None]
    probs = _model.predict(x, verbose=0)[0]
    idx = int(np.argmax(probs))
    label = labels[idx] if idx < len(labels) else str(idx)
    food, status = parse_label(label)
    if not food:
        raise NotRecognised(label)
    score = float(probs[idx])
    if status == "fresh" and score < 0.7:
        status = "soon"
    heat = None
    try:
        heat = _gradcam(tf, x, idx, img)
    except Exception as e:  # pragma: no cover
        log.warning("Grad-CAM failed: %s", e)
        heat = saliency_heatmap(img)
    return {"food": food, "status": status or "fresh", "confidence": score * 100, "heatmap": heat, "provider": "local"}


def _gradcam(tf, x, idx, img):  # pragma: no cover - needs tensorflow + trained model
    conv = None
    for layer in reversed(_model.layers):
        if len(getattr(layer, "output_shape", ()) or ()) == 4 or "top_conv" in layer.name:
            conv = layer
            break
    grad_model = tf.keras.models.Model(_model.inputs, [conv.output, _model.output])
    with tf.GradientTape() as tape:
        conv_out, preds = grad_model(x)
        loss = preds[:, idx]
    grads = tape.gradient(loss, conv_out)
    weights = tf.reduce_mean(grads, axis=(0, 1, 2))
    cam = tf.nn.relu(tf.reduce_sum(conv_out[0] * weights, axis=-1)).numpy()
    base = _prep(img, 448)
    cam_img = Image.fromarray((cam / (cam.max() + 1e-6) * 255).astype(np.uint8)).resize(base.size, Image.BILINEAR)
    return _overlay(base, np.asarray(cam_img, dtype=np.float32) / 255)


# ------------------------------------------------------------------ multi-item scan
STATUS_RANK = {"spoiled": 0, "soon": 1, "fresh": 2}
STATUS_RGB = {"fresh": (22, 163, 74), "soon": (217, 119, 6), "spoiled": (220, 38, 38), None: (100, 116, 139)}


def _crop(img: Image.Image, box, pad=0.08):
    w, h = img.size
    x0, y0, x1, y1 = box
    bw, bh = x1 - x0, y1 - y0
    return img.crop((int(max(0, x0 - bw * pad) * w), int(max(0, y0 - bh * pad) * h),
                     int(min(1, x1 + bw * pad) * w), int(min(1, y1 + bh * pad) * h)))


def merge_item(vision: dict, model: dict | None) -> dict:
    """One detected item: Gemini/secondary decides what it is; the trained model is a second opinion on freshness."""
    item = {"food": vision["food"], "label": vision["label"], "status": vision["status"],
            "confidence": float(vision["confidence"]), "box": vision["box"], "model_agrees": None,
            "days_left": vision.get("days_left"), "storage": vision.get("storage")}
    if model and vision["food"] and model["food"] == vision["food"] and model["top_p"] >= 0.3:
        item["model_agrees"] = model["status"] == vision["status"] or (
            {model["status"], vision["status"]} == {"fresh", "soon"})
        if item["model_agrees"]:
            item["confidence"] = min(99.0, max(item["confidence"], (item["confidence"] + model["confidence"]) / 2 + 5))
        else:
            item["confidence"] = min(item["confidence"], 72.0)  # the two checks disagree: say we are less sure
    return item


def annotate(img: Image.Image, items: list[dict]) -> Image.Image:
    """'Where the AI looked': heat inside each found item plus a numbered box coloured by status."""
    from PIL import ImageDraw, ImageFont

    base = img.convert("RGB")
    base.thumbnail((1280, 1280))
    W, H = base.size
    arr = np.asarray(base, dtype=np.float32) / 255
    weight = np.zeros((H, W), np.float32)
    for it in items:
        if it.get("box"):
            x0, y0, x1, y1 = it["box"]
            weight[int(y0 * H):int(y1 * H), int(x0 * W):int(x1 * W)] = 1.0
    if weight.max() == 0:
        return saliency_heatmap(img)
    h, s, v = _hsv(arr)
    weight *= 0.5 + 0.5 * foreground_mask(arr) + 0.3 * s
    w = Image.fromarray((np.clip(weight / weight.max(), 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(max(W, H) / 40))
    out = _overlay(base, np.asarray(w, dtype=np.float32) / 255)
    draw = ImageDraw.Draw(out)
    lw = max(3, max(W, H) // 180)
    r = max(16, max(W, H) // 26)
    try:
        font = ImageFont.load_default(size=int(r * 1.2))
    except TypeError:  # very old Pillow
        font = ImageFont.load_default()
    for n, it in enumerate(items, 1):
        if not it.get("box"):
            continue
        x0, y0, x1, y1 = it["box"]
        col = STATUS_RGB.get(it["status"] if it.get("food") else None, STATUS_RGB[None])
        draw.rounded_rectangle((x0 * W, y0 * H, x1 * W, y1 * H), radius=lw * 3, outline=col, width=lw)
        cx, cy = min(max(x0 * W + r, r), W - r), min(max(y0 * H + r, r), H - r)
        draw.ellipse((cx - r, cy - r, cx + r, cy + r), fill=col, outline=(255, 255, 255), width=max(2, lw // 2))
        draw.text((cx, cy), str(n), fill=(255, 255, 255), font=font, anchor="mm")
    return out


def _order(items):
    """Number items left-to-right, top-to-bottom (rows of roughly equal height)."""
    return sorted(items, key=lambda it: (round((it["box"][1] + it["box"][3]) / 2 * 4) if it.get("box") else 0,
                                         it["box"][0] if it.get("box") else 0))


# ------------------------------------------------------------------ chain
def predict(img: Image.Image, cfg) -> dict:
    """Returns {items: [...], provider, heatmap, note}. Raises NotRecognised when nothing usable is found."""
    if cfg.get("MODEL_PATH"):
        try:
            labels = [l.strip() for l in cfg.get("MODEL_LABELS", "").split(",") if l.strip()]
            r = local_predict(img, cfg["MODEL_PATH"], labels)
            return {"items": [{"food": r["food"], "label": FOODS[r["food"]]["name"], "status": r["status"],
                               "confidence": r["confidence"], "box": None, "model_agrees": None}],
                    "provider": "local", "heatmap": r["heatmap"], "note": None}
        except NotRecognised:
            raise
        except Exception as e:
            log.warning("local model failed: %s", e)

    from . import gemini

    has_model = onnx_available(cfg)
    found = gemini.detect_foods(cfg, img, list(FOODS))  # Gemini, then the secondary model
    if found is not None:
        if not found["items"]:
            raise NotRecognised("no food in the photo")
        items = []
        for v in found["items"]:
            # the CNN only knows some fruits: ask it only about those
            model = onnx_predict(_crop(img, v["box"]) if v["box"] else img, cfg) if has_model and v["food"] in FOODS else None
            items.append(merge_item(v, model))
        items = _order(items)
        if not any(it["food"] for it in items):
            raise NotRecognised("the AI could not name the food")
        source = found["source"] + ("+model" if has_model else "")
        return {"items": items, "provider": source, "heatmap": annotate(img, items), "note": None}

    # every online AI is unavailable: the Hugging Face detector + freshness model run on our own server
    if has_model:
        items = local_multi(img, cfg)
        if items:
            return {"items": items, "provider": "detector+model", "heatmap": annotate(img, items),
                    "note": "Our main AI helper is busy, so this was a quick check on our own server. It knows fewer foods."}
    if has_model:
        m = onnx_predict(img, cfg)
        if m and m["top_p"] >= SINGLE and m["foods"][m["food"]]["mass"] >= SINGLE:
            item = {"food": m["food"], "label": FOODS[m["food"]]["name"], "status": m["status"],
                    "confidence": m["confidence"], "box": None, "model_agrees": None}
            if m["food"] in CROSS_CHECK and _tomato_red(img):  # the model has never seen a tomato
                item.update(food="tomato", label=FOODS["tomato"]["name"], status=_colour_status(img), confidence=55.0)
            return {"items": [item], "provider": "model", "heatmap": occlusion_heatmap(img, m["x"], m["target"], grid=5),
                    "note": "Our AI helper is busy, so this was a quick check of one item only."}
    if cfg.get("HF_TOKEN") and cfg.get("HF_MODEL_ID"):
        try:
            r = hf_predict(img, cfg["HF_TOKEN"], cfg["HF_MODEL_ID"])
            return {"items": [{"food": r["food"], "label": FOODS[r["food"]]["name"], "status": r["status"],
                               "confidence": r["confidence"], "box": None, "model_agrees": None}],
                    "provider": "huggingface", "heatmap": r["heatmap"], "note": None}
        except NotRecognised:
            raise
        except Exception as e:
            log.warning("HF hosted model failed: %s", e)
    if has_model:
        raise NotRecognised("model unsure and AI helpers unavailable")
    r = demo_predict(img)
    return {"items": [{"food": r["food"], "label": FOODS[r["food"]]["name"], "status": r["status"],
                       "confidence": r["confidence"], "box": None, "model_agrees": None}],
            "provider": "demo", "heatmap": r["heatmap"], "note": None}


def provider_status(cfg) -> dict:
    from . import gemini

    ai = gemini.ai_status(cfg)
    model = onnx_available(cfg)
    hosted = bool(cfg.get("HF_TOKEN") and cfg.get("HF_MODEL_ID"))
    if cfg.get("MODEL_PATH"):
        active = "local"
    elif ai["gemini"] or ai["secondary"]:
        active = "ai+model" if model else "ai"
    elif model:
        active = "model"
    else:
        active = "huggingface" if hosted else "demo"
    return {"local_model": bool(cfg.get("MODEL_PATH")), "freshness_model": model, "huggingface": hosted,
            "gemini": ai["gemini"], "secondary_ai": ai["secondary"], "paused": ai["paused"], "active": active}


def food_known(key):
    return key in FOODS
