"""Local multi-item detector: finds each fruit/vegetable in a photo without any online AI.

Model: kenantabak/yolo26s-retail-produce-detection-22class-tr (Hugging Face, ONNX, 22 classes), stored in
models/detector.onnx. Used when Gemini and the secondary model are unavailable. It only says *where* each item
is and what kind it is; freshness comes from the freshness model (see freshness.py).
"""
from __future__ import annotations

import json
import logging
from pathlib import Path

import numpy as np
from PIL import Image

log = logging.getLogger(__name__)
MODELS_DIR = Path(__file__).resolve().parent.parent.parent / "models"
# detector class -> Fruvanta food key (None = a food we show but do not track yet)
FOOD_MAP = {"apple": "apple", "banana": "banana", "orange": "orange", "grape": "grapes"}
_det = {"session": None, "meta": None, "path": None}


def _load(cfg):
    setting = (cfg.get("DETECTOR_MODEL_PATH") or "")
    if setting.lower() == "off":
        return None
    path = Path(setting or MODELS_DIR / "detector.onnx")
    if _det["path"] == str(path):
        return _det["session"]
    _det.update(path=str(path), session=None, meta=None)
    meta = path.with_suffix(".json")
    if not path.exists() or not meta.exists():
        return None
    try:
        import onnxruntime as ort

        opts = ort.SessionOptions()
        opts.intra_op_num_threads = 2
        _det["session"] = ort.InferenceSession(str(path), opts, providers=["CPUExecutionProvider"])
        _det["meta"] = json.loads(meta.read_text())
    except Exception as e:  # pragma: no cover
        log.warning("Could not load detector: %s", e)
    return _det["session"]


def available(cfg) -> bool:
    return _load(cfg) is not None


def _iou(a, b):
    x0, y0 = np.maximum(a[0], b[:, 0]), np.maximum(a[1], b[:, 1])
    x1, y1 = np.minimum(a[2], b[:, 2]), np.minimum(a[3], b[:, 3])
    inter = np.clip(x1 - x0, 0, None) * np.clip(y1 - y0, 0, None)
    area = lambda r: (r[..., 2] - r[..., 0]) * (r[..., 3] - r[..., 1])
    return inter / (area(a) + area(b) - inter + 1e-9)


def detect(img: Image.Image, cfg, conf=0.4, iou=0.5, max_items=12):
    """Returns [{label, food, score, box}] with box = (x0, y0, x1, y1) as fractions, or None if no detector."""
    sess = _load(cfg)
    if sess is None:
        return None
    labels, size = _det["meta"]["labels"], int(_det["meta"].get("size", 512))
    im = img.convert("RGB")
    w, h = im.size
    r = size / max(w, h)
    nw, nh = round(w * r), round(h * r)
    px, py = (size - nw) // 2, (size - nh) // 2
    canvas = Image.new("RGB", (size, size), (114, 114, 114))
    canvas.paste(im.resize((nw, nh), Image.BILINEAR), (px, py))
    x = (np.asarray(canvas, np.float32) / 255).transpose(2, 0, 1)[None]
    out = sess.run(None, {sess.get_inputs()[0].name: x})[0][0]  # (4 + classes, anchors)
    scores = out[4:]
    cls, sc = scores.argmax(0), scores.max(0)
    keep = sc >= conf
    if not keep.any():
        return []
    cx, cy, bw, bh = out[0][keep], out[1][keep], out[2][keep], out[3][keep]
    boxes = np.stack([cx - bw / 2, cy - bh / 2, cx + bw / 2, cy + bh / 2], 1)
    cls, sc = cls[keep], sc[keep]
    # non-maximum suppression across all classes (one fruit should get one box)
    order = sc.argsort()[::-1]
    chosen = []
    while order.size and len(chosen) < max_items:
        i = order[0]
        chosen.append(i)
        rest = order[1:]
        order = rest[_iou(boxes[i], boxes[rest]) < iou]
    found = []
    for i in chosen:
        x0, y0, x1, y1 = boxes[i]
        box = (float(np.clip((x0 - px) / nw, 0, 1)), float(np.clip((y0 - py) / nh, 0, 1)),
               float(np.clip((x1 - px) / nw, 0, 1)), float(np.clip((y1 - py) / nh, 0, 1)))
        if box[2] - box[0] < 0.02 or box[3] - box[1] < 0.02:
            continue
        label = labels[int(cls[i])]
        found.append({"label": label.replace("_", " "), "food": FOOD_MAP.get(label), "score": float(sc[i]), "box": box})
    return found
