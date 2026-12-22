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
import threading
import time
from concurrent.futures import FIRST_COMPLETED, ThreadPoolExecutor, wait

import requests
from PIL import Image

log = logging.getLogger(__name__)
URL = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
COOLDOWN_S = 600
_down: dict[str, float] = {}  # provider name -> time when we may try it again


def _is_down(name):
    return _down.get(name, 0) > time.time()


def _mark_down(name, status):
    # bad key / no quota: back off for a while; model gone (404): for a day. An overloaded model (5xx) is NOT
    # paused: overload comes and goes per request, and pausing it sent every scan to the weaker built-in check.
    pause = 86400 if status == 404 else COOLDOWN_S if status in (401, 402, 403, 429) else 0
    if pause:
        _down[name] = time.time() + pause
    log.warning("AI provider %s unavailable (HTTP %s)%s", name, status, "; skipping it for a while" if pause else "")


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
    """GEMINI_MODEL first, then GEMINI_FALLBACK_MODELS, then GEMINI_EXTRA_MODELS (each model has its own quota)."""
    first = cfg.get("GEMINI_MODEL") or "gemini-3.5-flash-lite"
    out = [first]
    for key in ("GEMINI_FALLBACK_MODELS", "GEMINI_EXTRA_MODELS"):
        for m in (cfg.get(key) or "").split(","):
            if m.strip() and m.strip() not in out:
                out.append(m.strip())
    return out


def _ask_model(model, key, body, timeout, json_mode, stop):
    """One Gemini model, with one retry when it is overloaded. Returns parsed data or None."""
    name = f"gemini:{model}"
    for attempt in range(2):
        if stop.is_set() or _is_down(name):
            return None
        try:
            r = requests.post(URL.format(model=model), json=body, timeout=timeout,
                              headers={"x-goog-api-key": key, "Content-Type": "application/json"})
        except requests.RequestException as e:
            log.warning("Gemini %s failed: %s", model, e)
            return None
        if r.status_code in (500, 502, 503, 504) and attempt == 0:
            log.warning("Gemini %s busy (HTTP %s); trying again", model, r.status_code)
            stop.wait(1.5)
            continue
        if r.status_code != 200:
            _mark_down(name, r.status_code)
            return None
        try:
            out = r.json()["candidates"][0]["content"]["parts"]
            return _parse("".join(p.get("text", "") for p in out if not p.get("thought")), json_mode)
        except (KeyError, IndexError, ValueError, TypeError) as e:
            log.warning("Gemini %s gave an unreadable answer: %s", model, e)
            return None
    return None


def _gemini(cfg, parts, json_mode, timeout, stagger=(0, 4, 10, 16, 22)):
    """Ask the Gemini models in a staggered race: the first model starts at once, the next one after a few
    seconds if there is still no answer (or at once when one fails), and the first usable answer wins.
    Free-tier Gemini is often overloaded (HTTP 503) for one model while another answers fine."""
    key = cfg.get("GEMINI_API_KEY")
    if not key:
        return None
    body = {"contents": [{"parts": parts}]}
    if json_mode:
        body["generationConfig"] = {"responseMimeType": "application/json", "temperature": 0.2}
    models = [m for m in gemini_models(cfg) if not _is_down(f"gemini:{m}")]
    if not models:
        return None
    deadline = time.time() + float(cfg.get("GEMINI_DEADLINE_S") or 38)
    stop = threading.Event()
    pool = ThreadPoolExecutor(max_workers=len(models))
    running, start = set(), time.time()
    try:
        nxt = 0
        while time.time() < deadline:
            # start the next model when its turn comes, or straight away if nothing is running any more
            while nxt < len(models) and (not running or time.time() - start >= stagger[min(nxt, len(stagger) - 1)]):
                running.add(pool.submit(_ask_model, models[nxt], key, body,
                                        max(5.0, min(timeout, deadline - time.time())), json_mode, stop))
                nxt += 1
            if not running:
                return None
            done, _ = wait(running, timeout=0.25, return_when=FIRST_COMPLETED)
            for f in done:
                running.discard(f)
                data = f.result()
                if data is not None:
                    return data
        log.warning("Gemini gave no answer within the time limit")
        return None
    finally:
        stop.set()
        pool.shutdown(wait=False, cancel_futures=True)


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


KEY_WORDS = {"apple": "apple", "apples": "apple", "banana": "banana", "bananas": "banana", "tomato": "tomato",
             "tomatoes": "tomato", "spinach": "spinach", "palak": "spinach", "carrot": "carrot", "carrots": "carrot",
             "orange": "orange", "oranges": "orange", "grape": "grapes", "grapes": "grapes", "mango": "mango",
             "mangoes": "mango", "mangos": "mango", "guava": "guava", "guavas": "guava"}
NOT_THE_FRUIT = {"custard", "rose", "wood", "star", "sugar", "elephant", "malabar"}  # custard apple, star apple, malabar spinach...


def _produce_key(food: str, label: str):
    """'Onions' / 'red onion' / 'other' + label 'Red onion' -> 'red onion'. None when nothing usable is left."""
    raw = food if food.strip().lower() not in ("", "other", "unknown", "none", "food", "fruit", "vegetable") else label
    words = re.findall(r"[a-z]+", raw.lower())[:3]
    if not words or words[-1] in ("food", "item", "object", "unknown", "fruit", "vegetable"):
        return None
    last = words[-1]
    if last.endswith("oes"):          # tomatoes, potatoes
        last = last[:-2]
    elif last.endswith("ies") and len(last) > 4:   # berries
        last = last[:-3] + "y"
    elif last.endswith("s") and not last.endswith(("ss", "us")) and len(last) > 3:  # onions, pears
        last = last[:-1]
    key = " ".join(words[:-1] + [last])[:30]
    return KEY_WORDS.get(last) if last in KEY_WORDS and len(words) == 1 else key


def detect_foods(cfg, img: Image.Image, known: list[str], max_items=12):
    """Recognition agent (vision LLM): find every fruit/vegetable in the photo.

    Returns {"is_food": bool, "items": [{food, label, status, confidence, box, days_left, storage}]} or None
    when Gemini fails. food is one of `known`, or None for produce we do not track (label still says what it is).
    box is (x0, y0, x1, y1) as fractions of the image size.
    The same answer also feeds the Expiry agent (days_left: how long this item, as seen, stays good) and the
    Storage agent (storage: {place, tip}). Either is None when the AI did not give a usable value.
    """
    prompt = (
        "You check food for a family food app. Find every separate food item in the photo: fruit, vegetables, "
        "bread, eggs, milk and dairy, meat, fish, cooked dishes, leftovers, snacks or packaged food "
        f"(at most {max_items}; if there are more of the same kind in a bunch or pile, group them as one item). "
        f"Known food keys: {', '.join(known)}. "
        'First decide what the photo mainly shows. Return JSON {"photo": "food" | "person" | "animal" | "plant" | '
        '"object" | "drawing" | "screen" | "other", "items": [{"label": short English name, "food": a known key, or for any other food its simple common name in lowercase singular English (e.g. "onion", "bread", "egg", "paneer", "rice"), '
        '"status": "fresh" | "soon" | "spoiled", "confidence": number 0-100, '
        '"box_2d": [ymin, xmin, ymax, xmax] scaled 0-1000, '
        '"days_left": whole days this item, as it looks now, stays good to eat when stored the best way '
        '(0 if spoiled), "storage": {"place": "room" | "fridge" | "freezer", '
        '"tip": one short sentence on how to store this item now}}]}. '
        "fresh = good for a few more days; soon = ripe, soft, spotty, wilting, stale or near its date, eat today "
        "or tomorrow; spoiled = mould, rot, slime, leaking, sour smell signs or past its date, do not eat. "
        "Judge days_left from what you see (ripeness, spots, softness, dryness, the printed date), not from a "
        "generic table. Return an empty list if there is no food in the photo. "
        "Look carefully before naming a red or round fruit, and check these look-alikes: "
        "tomato = very glossy, smooth, bright even red, often a green star-shaped leafy cap or a stalk scar, "
        "soft skin, may be cut to show seeds in jelly; apple = a woody stem in a dimple, a dent at the bottom, "
        "often streaks, speckles or two colours (red with yellow or green), matt or waxy, white crisp flesh. "
        "orange = dimpled peel, round; carrot = long and tapered root; mango = smooth oval or kidney shape, "
        "green-yellow-red skin; guava = round green-yellow with rough skin, pink or white inside; "
        "spinach = flat dark green leaves. For any food not in the key list "
        "(for example pear, onion, potato, bread, egg, milk, chicken, rice, dal) give its own name, never the nearest known key. "
        "List only real, edible food that you can clearly see. Never list people, faces, skin, hands, hair, "
        "animals, pets, birds, insects, toys, balls, flowers, garden plants, leaves on a tree, plates, bowls, "
        "boxes or other objects, even when their colour or shape looks like a fruit: a person, an animal or a "
        "flower is never food here. Wild things in nature (eggs in a bird's nest, berries or fruit still on a wild "
        "plant, mushrooms in a forest) are not kitchen food either. A drawing, cartoon, logo or a picture on a screen is not real food. "
        "When you are not sure something is real food, leave it out. For packaged food read the "
        "use-by date on the pack if you can see it. "
        "Give a lower confidence when the photo is blurry, dark or the item is far away."
    )
    data, source = _call(cfg, [_jpeg_part(img, 1024), {"text": prompt}], timeout=40, with_source=True)
    if isinstance(data, list):
        data = {"items": data}
    if not isinstance(data, dict):
        return None
    items = []
    photo = str(data.get("photo") or "food").lower().strip()
    for it in (data.get("items") or [])[:max_items]:
        if not isinstance(it, dict):
            continue
        try:
            raw_conf = float(it.get("confidence") or 0)
        except (TypeError, ValueError):
            raw_conf = 0.0
        # a photo of a person, pet, flower or object: only food the AI is really sure about (a banana in a hand)
        if raw_conf and raw_conf < (70 if photo != "food" else 35):
            continue
        food = str(it.get("food") or "").lower().strip()
        label = str(it.get("label") or food or "Food").strip()[:40]
        if food not in known:
            # the model sometimes answers "other" or its own word for a food we track ("baby spinach", "palak"):
            # use the last word of the label ("red apple" -> apple, but "pineapple" or "custard apple" stay other)
            words = re.findall(r"[a-z]+", label.lower())
            head = KEY_WORDS.get(words[-1]) if words else None
            food = head if head in known and not (len(words) > 1 and words[-2] in NOT_THE_FRUIT) else None
            if food is None:
                # any other food keeps its own name as the key ("onion", "pear"), so it can be saved
                food = _produce_key(str(it.get("food") or ""), label)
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
