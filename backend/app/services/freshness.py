"""Recognition + Freshness agents.

Provider chain (first one that is configured and works wins):
  1. local   – Keras EfficientNetB0 at MODEL_PATH, with real Grad-CAM heatmap
  2. huggingface – HF Inference API (HF_TOKEN + HF_MODEL_ID); heatmap is an approximate saliency map
  3. demo    – colour heuristic so the app works end to end without any key. Clearly labelled "demo".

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
    return {**colour_guess(img), "heatmap": saliency_heatmap(img), "provider": "demo"}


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


# ------------------------------------------------------------------ chain
def predict(img: Image.Image, cfg) -> dict:
    errors = []
    if cfg.get("MODEL_PATH"):
        try:
            labels = [l.strip() for l in cfg.get("MODEL_LABELS", "").split(",") if l.strip()]
            return local_predict(img, cfg["MODEL_PATH"], labels)
        except NotRecognised:
            raise
        except Exception as e:
            errors.append(f"local: {e}")
    if cfg.get("HF_TOKEN") and cfg.get("HF_MODEL_ID"):
        try:
            return hf_predict(img, cfg["HF_TOKEN"], cfg["HF_MODEL_ID"])
        except NotRecognised:
            raise
        except Exception as e:
            errors.append(f"huggingface: {e}")
    if errors:
        log.warning("Falling back to demo freshness: %s", errors)
    return demo_predict(img)


def provider_status(cfg) -> dict:
    return {
        "local_model": bool(cfg.get("MODEL_PATH")),
        "huggingface": bool(cfg.get("HF_TOKEN") and cfg.get("HF_MODEL_ID")),
        "gemini": bool(cfg.get("GEMINI_API_KEY")),
        "active": "local" if cfg.get("MODEL_PATH") else ("huggingface" if cfg.get("HF_TOKEN") and cfg.get("HF_MODEL_ID") else "demo"),
    }


def food_known(key):
    return key in FOODS
