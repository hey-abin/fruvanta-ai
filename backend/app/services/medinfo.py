"""Medicine agent: identify a medicine from any clue, explain side effects and which foods to watch.

1. identify  – vision AI reads every hint in the photo (brand, generic, composition, strength, maker, strip
               imprint, prescription text) or takes a typed name, and names the active ingredient(s).
2. label     – the official US drug label from openFDA (free, no key) is the source for side effects.
3. explain   – the AI turns the label into plain words + a food guide for the foods Fruvanta tracks.
4. rules     – the hand-checked food–medicine rules in knowledge.py always win over the AI.
Everything is general information, never personal medical advice.
"""
from __future__ import annotations

import logging
import re
import time

import requests
from PIL import Image

from ..knowledge import FOODS, find_interaction
from . import gemini

log = logging.getLogger(__name__)
FDA_URL = "https://api.fda.gov/drug/label.json"
VERDICTS = ("avoid", "limit", "ok")
_cache: dict[str, tuple[float, dict]] = {}   # generic name -> (time, analysis)
CACHE_S = 7 * 24 * 3600


# ------------------------------------------------------------------ 1. identify
def identify(cfg, img: Image.Image | None = None, text: str = "") -> dict | None:
    """Returns {found, brand, generic[], generic_us[], strength, form, clues[], confidence} or None if AI is down."""
    prompt = (
        "Identify the medicine. Use every hint you can see or read: brand name, generic name, composition "
        "('Each tablet contains...'), strength, maker, colour/shape/imprint of tablets, strip or bottle text, "
        "prescription handwriting. Indian and international brands are both common (e.g. Dolo 650 = paracetamol). "
        + (f"The user typed: \"{text}\". " if text else "")
        + 'Return JSON {"found": bool, "brand": brand name in English letters or null, '
        '"generic": [one entry per active ingredient: its plain international name in English, e.g. "Paracetamol" '
        '- never the product title, salt form, release type or another language], '
        '"generic_us": [the same ingredients as named on US labels, e.g. Paracetamol -> "acetaminophen"], '
        '"strength": string or null, "form": "tablet"|"capsule"|"syrup"|"injection"|"cream"|"drops"|"inhaler"|"other"|null, '
        '"clues": [short quotes of the text or features you used], "confidence": 0-100}. '
        'Set found=false if this is not a medicine or you cannot tell which one it is.'
        + (' Only a name was typed: answer only if it is a real medicine you know (a brand or a generic, small '
           'spelling mistakes are fine). Never guess what is inside from how the name sounds - if you do not know '
           'this exact product, set found=false.' if img is None else '')
    )
    parts = [{"text": prompt}]
    if img is not None:
        parts.insert(0, gemini._jpeg_part(img, 1280))
    data = gemini._call(cfg, parts, timeout=40)
    if not isinstance(data, dict):
        return None
    clean = lambda xs: [str(x).strip()[:60] for x in (xs or []) if str(x).strip()][:4]
    try:
        conf = max(0.0, min(float(data.get("confidence") or 0), 100.0))
    except (TypeError, ValueError):
        conf = 0.0
    out = {"found": bool(data.get("found")) and bool(data.get("generic")), "brand": (data.get("brand") or None),
           "generic": clean(data.get("generic")), "generic_us": clean(data.get("generic_us") or data.get("generic")),
           "strength": data.get("strength") or None, "form": data.get("form") or None,
           "clues": clean(data.get("clues")), "confidence": conf}
    return out


# ------------------------------------------------------------------ 2. official label
def _fda_search(cfg, field, name):
    params = {"search": f'{field}:"{name}"', "limit": 10}
    if cfg.get("OPENFDA_API_KEY"):
        params["api_key"] = cfg["OPENFDA_API_KEY"]
    try:
        r = requests.get(FDA_URL, params=params, timeout=15)
    except requests.RequestException as e:
        log.warning("openFDA failed: %s", e)
        return []
    return r.json().get("results", []) if r.status_code == 200 else []


def fda_label(cfg, names: list[str]) -> dict | None:
    """Best matching label: prefer a single-ingredient product whose generic name matches."""
    for name in names:
        name = re.sub(r"[^A-Za-z0-9 \-]", " ", name).strip()
        if len(name) < 3:
            continue
        results = _fda_search(cfg, "openfda.generic_name", name) or _fda_search(cfg, "openfda.brand_name", name)
        if not results:
            continue

        def score(r):
            gen = " ".join(r.get("openfda", {}).get("generic_name", [""])).upper()
            combo = " AND " in gen or "," in gen
            rich = sum(k in r for k in ("adverse_reactions", "warnings", "drug_interactions", "information_for_patients"))
            return (not combo, rich, -len(gen))

        best = max(results, key=score)
        sections = {}
        for key in ("boxed_warning", "indications_and_usage", "purpose", "adverse_reactions", "warnings",
                    "warnings_and_cautions", "drug_interactions", "information_for_patients", "do_not_use",
                    "ask_doctor", "stop_use", "when_using"):
            if key in best:
                sections[key] = re.sub(r"\s+", " ", " ".join(best[key]))[:2500]
        of = best.get("openfda", {})
        set_id = best.get("set_id")
        return {"set_id": set_id, "brand": (of.get("brand_name") or [None])[0],
                "generic": (of.get("generic_name") or [name])[0].title(), "sections": sections,
                "url": f"https://dailymed.nlm.nih.gov/dailymed/lookup.cfm?setid={set_id}" if set_id else None}
    return None


# ------------------------------------------------------------------ 3. explain
def explain(cfg, generic: str, label: dict | None) -> dict | None:
    foods = ", ".join(FOODS)
    src = ""
    if label:
        src = "Official label text:\n" + "\n".join(f"[{k}] {v}" for k, v in label["sections"].items())[:9000]
    prompt = (
        f"Medicine: {generic}. Explain it for a family in very simple English (short sentences, no jargon). "
        + ("Base everything on the official label text below. Only add well-established facts if the label is silent. "
           if label else "No official label was found: use only well-established medical facts, and say less rather than guess. ")
        + "Return JSON {\"what_for\": one sentence, "
        "\"common_side_effects\": [up to 6 short items people often notice; if the label lists none, one item like "
        "\"Few side effects at normal doses\"], "
        "\"serious_side_effects\": [up to 5 rare but serious signs that need a doctor right away; skin blisters, liver damage "
        "and allergic reactions belong here, not under common], "
        f"\"foods\": {{for EACH of these food keys: {foods} -> {{\"verdict\": \"avoid\"|\"limit\"|\"ok\", \"why\": short reason}}}}, "
        "\"other_foods\": [up to 5 {\"name\": e.g. grapefruit, alcohol, milk, coffee, \"verdict\": \"avoid\"|\"limit\"|\"ok\", \"why\": short}], "
        "\"tips\": [up to 4 short tips, e.g. take with food]}. "
        "Use \"ok\" when there is no known problem. Do not give doses.\n\n" + src
    )
    data = gemini._call(cfg, [{"text": prompt}], timeout=45)
    return data if isinstance(data, dict) else None


def rule_verdict(rule: dict) -> str:
    """Hand-checked rules say "Avoid ..." for a real clash; anything else means "keep it small / steady"."""
    return "avoid" if rule["caution"].lower().startswith("avoid") else "limit"


def _first_sentences(text: str, n=3) -> list[str]:
    text = re.sub(r"^\s*\d*\s*[A-Z &]{6,}\s*", "", text)  # drop "6 ADVERSE REACTIONS" style headings
    sents = re.split(r"(?<=[.!?])\s+", text)
    return [s.strip()[:180] for s in sents if 20 < len(s.strip())][:n]


# ------------------------------------------------------------------ 4. put it together
def analyse(cfg, img: Image.Image | None = None, text: str = "") -> dict:
    """Full analysis. Raises ValueError("not_found") when no medicine can be identified."""
    ident = identify(cfg, img, text) if (img is not None or text) else None
    if ident is None:  # AI unavailable: a typed name still works
        if not text:
            raise ValueError("ai_unavailable")
        ident = {"found": True, "brand": None, "generic": [text.strip()], "generic_us": [text.strip()],
                 "strength": None, "form": None, "clues": [], "confidence": 0.0}
    if not ident["found"]:
        raise ValueError("not_found")
    generic = " + ".join(g.title() for g in ident["generic"]) or (text.strip().title())
    key = generic.lower()
    cached = _cache.get(key)
    if cached and time.time() - cached[0] < CACHE_S:
        info = dict(cached[1])
    else:
        label = fda_label(cfg, ident["generic_us"] + ident["generic"])
        ex = explain(cfg, generic, label)
        info = build_info(generic, label, ex)
        if ex:  # only cache complete answers
            _cache[key] = (time.time(), info)
    info.update(brand=ident["brand"] or (info.get("brand")), strength=ident["strength"], form=ident["form"],
                clues=ident["clues"], confidence=round(ident["confidence"]))
    return info


def build_info(generic: str, label: dict | None, ex: dict | None) -> dict:
    ex = ex or {}
    lst = lambda k, n: [str(x).strip()[:160] for x in (ex.get(k) or []) if str(x).strip()][:n]
    common, serious = lst("common_side_effects", 6), lst("serious_side_effects", 5)
    if not common and label:  # AI down: show the label's own words
        s = label["sections"]
        common = _first_sentences(s.get("adverse_reactions") or s.get("warnings") or s.get("stop_use") or "")
    foods = {}
    for k in FOODS:
        f = (ex.get("foods") or {}).get(k) or {}
        v = f.get("verdict") if f.get("verdict") in VERDICTS else None
        foods[k] = {"verdict": v, "why": str(f.get("why") or "")[:160], "source": "ai" if v else None}
        rule = find_interaction(k, generic)
        if rule["state"] == "interaction":  # checked rules always win
            foods[k] = {"verdict": rule_verdict(rule),
                        "why": f"{rule['effect']} {rule['caution']}", "source": rule["source"]}
    others = []
    for o in (ex.get("other_foods") or [])[:5]:
        if isinstance(o, dict) and o.get("name") and o.get("verdict") in VERDICTS:
            others.append({"name": str(o["name"])[:40], "verdict": o["verdict"], "why": str(o.get("why") or "")[:160]})
    return {
        "generic": generic,
        "brand": label.get("brand") if label else None,
        "what_for": str(ex.get("what_for") or "")[:200] or None,
        "common_side_effects": common,
        "serious_side_effects": serious,
        "foods": foods,
        "other_foods": others,
        "tips": lst("tips", 4),
        "source": ({"kind": "fda", "title": "Official drug label (US FDA, via DailyMed)", "url": label["url"]} if label
                   else {"kind": "ai", "title": "AI summary of general medical knowledge (no official label found)", "url": None}),
        "explained_by_ai": bool(ex),
    }


def food_notes(food_key: str, medicines) -> list[dict]:
    """For one scanned food: a note per saved medicine that has something to say (avoid/limit first)."""
    notes = []
    for m in medicines:
        info = m.info or {}
        f = (info.get("foods") or {}).get(food_key)
        rule = find_interaction(food_key, info.get("generic") or m.name)
        if rule["state"] == "interaction":
            notes.append({"medicine": m.name, "verdict": rule_verdict(rule),
                          "why": f"{rule['effect']} {rule['caution']}", "source": rule["source"]})
        elif f and f.get("verdict") in ("avoid", "limit"):
            notes.append({"medicine": m.name, "verdict": f["verdict"], "why": f.get("why") or "", "source": f.get("source") or "ai"})
        elif f and f.get("verdict") == "ok":
            notes.append({"medicine": m.name, "verdict": "ok", "why": f.get("why") or "No known problem.", "source": f.get("source") or "ai"})
        elif not f:
            # a food outside our 9: the medicine's AI guide may list it under other_foods (e.g. grapefruit)
            o = next((o for o in info.get("other_foods") or [] if food_key in str(o.get("name", "")).lower()), None)
            if o and o.get("verdict") in ("avoid", "limit"):
                notes.append({"medicine": m.name, "verdict": o["verdict"], "why": o.get("why") or "", "source": "ai"})
    rank = {"avoid": 0, "limit": 1, "ok": 2}
    return sorted(notes, key=lambda n: rank[n["verdict"]])
