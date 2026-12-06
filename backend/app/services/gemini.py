"""Google Gemini helpers (optional). Every function returns None when no key is set or the call
fails, so callers always have a rule-based fallback."""
from __future__ import annotations

import base64
import io
import json
import logging

import requests
from PIL import Image

log = logging.getLogger(__name__)
URL = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"


def _call(cfg, parts, json_mode=True, timeout=30):
    key = cfg.get("GEMINI_API_KEY")
    if not key:
        return None
    body = {"contents": [{"parts": parts}]}
    if json_mode:
        body["generationConfig"] = {"responseMimeType": "application/json", "temperature": 0.4}
    try:
        r = requests.post(URL.format(model=cfg.get("GEMINI_MODEL", "gemini-2.5-flash")), json=body, timeout=timeout,
                          headers={"x-goog-api-key": key, "Content-Type": "application/json"})
        r.raise_for_status()
        text = r.json()["candidates"][0]["content"]["parts"][0]["text"]
        return json.loads(text) if json_mode else text
    except Exception as e:
        log.warning("Gemini call failed: %s", e)
        return None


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
