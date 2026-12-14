"""AI helpers with fallbacks. Every function returns None when nothing is configured or every provider
fails, so callers always have a rule-based fallback.

Order for each call:
  1. Gemini: GEMINI_MODEL, then each model in GEMINI_FALLBACK_MODELS (quota is per model, and one model
     being overloaded does not mean the others are)
  2. Secondary model: any OpenAI-compatible chat API (VISION_FALLBACK_URL / _KEY / _MODEL).
     Default: Hugging Face Inference Providers with HF_TOKEN. GitHub Models, OpenRouter or Groq also work.
A provider that is out of credits, rate-limited or down is skipped for a few minutes.
"""
from __future__ import annotations

import base64
import io
import json
import logging
import re
import time

import requests
from PIL import Image

log = logging.getLogger(__name__)
URL = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
COOLDOWN_S = 600
_down: dict[str, float] = {}  # provider name -> time when we may try it again


def _is_down(name):
    return _down.get(name, 0) > time.time()


def _mark_down(name, status):
    # out of credits / quota / bad key: back off for a while; overload: a shorter pause
    _down[name] = time.time() + (COOLDOWN_S if status in (401, 402, 403, 429) else 60)
    log.warning("AI provider %s unavailable (HTTP %s); skipping it for a while", name, status)


def _parse(text, json_mode):
    if not json_mode:
        return text
    text = text.strip()
    m = re.search(r"```(?:json)?\s*(.*?)```", text, re.S)
    if m:
        text = m.group(1).strip()
    try:
        return json.loads(text)
    except ValueError:
        m = re.search(r"(\{.*\}|\[.*\])", text, re.S)
        return json.loads(m.group(1)) if m else None


def gemini_models(cfg):
    first = cfg.get("GEMINI_MODEL") or "gemini-3.5-flash-lite"
    rest = [m.strip() for m in (cfg.get("GEMINI_FALLBACK_MODELS") or "").split(",") if m.strip()]
    return [first] + [m for m in rest if m != first]


def _gemini(cfg, parts, json_mode, timeout):
    key = cfg.get("GEMINI_API_KEY")
    if not key:
        return None
    body = {"contents": [{"parts": parts}]}
    if json_mode:
        body["generationConfig"] = {"responseMimeType": "application/json", "temperature": 0.4}
    for model in gemini_models(cfg):
        name = f"gemini:{model}"
        if _is_down(name):
            continue
        try:
            r = requests.post(URL.format(model=model), json=body, timeout=timeout,
                              headers={"x-goog-api-key": key, "Content-Type": "application/json"})
        except requests.RequestException as e:
            log.warning("Gemini %s failed: %s", model, e)
            continue
        if r.status_code != 200:
            _mark_down(name, r.status_code)
            continue
        try:
            out = r.json()["candidates"][0]["content"]["parts"]
            data = _parse("".join(p.get("text", "") for p in out if not p.get("thought")), json_mode)
            if data is not None:
                return data
        except (KeyError, IndexError, ValueError) as e:
            log.warning("Gemini %s gave an unreadable answer: %s", model, e)
    return None


def _secondary(cfg, parts, json_mode, timeout):
    """OpenAI-compatible chat completion (Hugging Face router by default)."""
    key = cfg.get("VISION_FALLBACK_KEY") or cfg.get("HF_TOKEN")
    url = cfg.get("VISION_FALLBACK_URL") or "https://router.huggingface.co/v1/chat/completions"
    model = cfg.get("VISION_FALLBACK_MODEL") or "Qwen/Qwen3-VL-8B-Instruct"
    name = f"secondary:{model}"
    if not key or _is_down(name):
        return None
    content = []
    for p in parts:
        if "inline_data" in p:
            d = p["inline_data"]
            content.append({"type": "image_url", "image_url": {"url": f"data:{d['mime_type']};base64,{d['data']}"}})
        elif "text" in p:
            content.append({"type": "text", "text": p["text"] + (" Reply with JSON only." if json_mode else "")})
    try:
        r = requests.post(url, timeout=timeout, headers={"Authorization": f"Bearer {key}"},
                          json={"model": model, "messages": [{"role": "user", "content": content}],
                                "max_tokens": 1500, "temperature": 0.3})
    except requests.RequestException as e:
        log.warning("Secondary model failed: %s", e)
        return None
    if r.status_code != 200:
        _mark_down(name, r.status_code)
        return None
    try:
        return _parse(r.json()["choices"][0]["message"]["content"] or "", json_mode)
    except (KeyError, IndexError, ValueError) as e:
        log.warning("Secondary model gave an unreadable answer: %s", e)
        return None


def _call(cfg, parts, json_mode=True, timeout=30, with_source=False):
    data, source = _gemini(cfg, parts, json_mode, timeout), "gemini"
    if data is None:
        data, source = _secondary(cfg, parts, json_mode, timeout), "secondary"
    return (data, source) if with_source else data


def ai_status(cfg) -> dict:
    """What is configured, and what is currently being skipped because it failed."""
    return {
        "gemini": bool(cfg.get("GEMINI_API_KEY")),
        "secondary": bool(cfg.get("VISION_FALLBACK_KEY") or cfg.get("HF_TOKEN")),
        "paused": sorted(n for n in _down if _is_down(n)),
    }


def recipe_ideas(cfg, foods: list[str], count=3):
    """Utilization agent (LLM): short family recipes that use the given foods first."""
    prompt = (
        "You help Indian families use up fruit and vegetables before they spoil. "
        f"Foods to use first: {', '.join(foods)}. Suggest {count} simple home recipes. "
        "Use plain, short words. Return JSON: a list of objects with keys "
        "title (string), minutes (integer), level ('Very easy'|'Easy'|'Medium'), "
        "needs (list of up to 4 ingredient names), steps (list of 2-5 short steps)."
    )
    data = _call(cfg, [{"text": prompt}])
    if not isinstance(data, list):
        return None
    out = []
    for i, r in enumerate(data[:count]):
        if not isinstance(r, dict) or not r.get("title"):
            continue
        out.append({"id": f"ai-{i}", "title": str(r["title"])[:60], "minutes": int(r.get("minutes") or 15),
                    "level": r.get("level") or "Easy", "needs": [str(x) for x in (r.get("needs") or [])][:4],
                    "steps": [str(x) for x in (r.get("steps") or [])][:6], "image": None, "ai": True})
    return out or None


def read_medicine_name(cfg, img: Image.Image):
    """Read the medicine name and strength printed on a box or strip. Returns dict or None."""
    buf = io.BytesIO()
    im = img.convert("RGB")
    im.thumbnail((1024, 1024))
    im.save(buf, "JPEG", quality=85)
    parts = [
        {"inline_data": {"mime_type": "image/jpeg", "data": base64.b64encode(buf.getvalue()).decode()}},
        {"text": "This is a photo of a medicine box or strip. Read the generic medicine name and the strength. "
                 'Return JSON {"name": string or null, "dose": string or null}. Use null if you cannot read it.'},
    ]
    data = _call(cfg, parts)
    if isinstance(data, dict) and data.get("name"):
        return {"name": str(data["name"])[:80], "dose": str(data.get("dose") or "")[:40]}
    return None


def _jpeg_part(img: Image.Image, side=768):
    buf = io.BytesIO()
    im = img.convert("RGB")
    im.thumbnail((side, side))
    im.save(buf, "JPEG", quality=85)
    return {"inline_data": {"mime_type": "image/jpeg", "data": base64.b64encode(buf.getvalue()).decode()}}


def _days_left(value, status):
    """Expiry agent input from the vision answer, kept consistent with the freshness status."""
    if status == "spoiled":
        return 0
    try:
        days = int(round(float(value)))
    except (TypeError, ValueError):
        return None
    days = max(0, min(days, 30))
    return min(days, 2) if status == "soon" else max(days, 1)


def _storage(value):
    if not isinstance(value, dict):
        return None
    place = str(value.get("place") or "").lower().strip()
    tip = " ".join(str(value.get("tip") or "").split())[:140]
    if place not in ("room", "fridge", "freezer") or not tip:
        return None
    return {"place": place, "tip": tip}


def detect_foods(cfg, img: Image.Image, known: list[str], max_items=12):
    """Recognition agent (vision LLM): find every fruit/vegetable in the photo.

    Returns {"is_food": bool, "items": [{food, label, status, confidence, box, days_left, storage}]} or None
    when Gemini fails. food is one of `known`, or None for produce we do not track (label still says what it is).
    box is (x0, y0, x1, y1) as fractions of the image size.
    The same answer also feeds the Expiry agent (days_left: how long this item, as seen, stays good) and the
    Storage agent (storage: {place, tip}). Either is None when the AI did not give a usable value.
    """
    prompt = (
        "You check fruit and vegetables for a family food app. Find every separate fruit or vegetable in the photo "
        f"(at most {max_items}; if there are more of the same kind in a bunch or pile, group them as one item). "
        f"Known food keys: {', '.join(known)}. "
        'Return JSON {"items": [{"label": short English name, "food": a known key or "other", '
        '"status": "fresh" | "soon" | "spoiled", "confidence": number 0-100, '
        '"box_2d": [ymin, xmin, ymax, xmax] scaled 0-1000, '
        '"days_left": whole days this item, as it looks now, stays good to eat when stored the best way '
        '(0 if spoiled), "storage": {"place": "room" | "fridge" | "freezer", '
        '"tip": one short sentence on how to store this item now}}]}. '
        "fresh = good for a few more days; soon = ripe, soft, spotty or wilting, eat today or tomorrow; "
        "spoiled = mould, rot, leaking or black, do not eat. Judge days_left from what you see (ripeness, spots, "
        "softness), not from a generic table. Return an empty list if there is no fruit or vegetable."
    )
    data, source = _call(cfg, [_jpeg_part(img, 1024), {"text": prompt}], timeout=40, with_source=True)
    if isinstance(data, list):
        data = {"items": data}
    if not isinstance(data, dict):
        return None
    items = []
    for it in (data.get("items") or [])[:max_items]:
        if not isinstance(it, dict):
            continue
        food = str(it.get("food") or "").lower().strip()
        food = food if food in known else None
        label = str(it.get("label") or food or "Food").strip()[:40]
        status = it.get("status") if it.get("status") in ("fresh", "soon", "spoiled") else "fresh"
        try:
            conf = max(0.0, min(float(it.get("confidence") or 0), 100.0))
        except (TypeError, ValueError):
            conf = 0.0
        box = None
        b = it.get("box_2d")
        if isinstance(b, list) and len(b) == 4:
            try:
                y0, x0, y1, x1 = (max(0.0, min(float(v) / 1000, 1.0)) for v in b)
                if x1 - x0 > 0.01 and y1 - y0 > 0.01:
                    box = (x0, y0, x1, y1)
            except (TypeError, ValueError):
                pass
        items.append({"food": food, "label": label, "status": status, "confidence": conf or 80.0, "box": box,
                      "days_left": _days_left(it.get("days_left"), status), "storage": _storage(it.get("storage"))})
    return {"is_food": bool(items), "items": items, "source": source}
