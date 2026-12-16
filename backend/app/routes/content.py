"""Recipes (Utilization agent) and Nutrition agent."""
from flask import Blueprint, current_app, g, jsonify, request

from ..knowledge import FOODS, NUTRIENTS, RECIPES, food_info, nutrient_level
from ..models import FoodItem
from ..services import gemini
from .util import login_required

bp = Blueprint("content", __name__)


def _pantry(user_id):
    items = FoodItem.query.filter_by(user_id=user_id, state="active").all()
    return {i.food: i for i in items if i.current_status() != "spoiled"}


@bp.get("/recipes")
@login_required
def recipes():
    flt = request.args.get("filter", "expiring")
    pantry = _pantry(g.user.id)
    out = []
    for r in RECIPES:
        have = [k for k in r["uses"] if k in pantry]
        if flt == "quick" and "quick" not in r["tags"]:
            continue
        if flt == "kids" and "kids" not in r["tags"]:
            continue
        if flt == "nocook" and "nocook" not in r["tags"]:
            continue
        urgent = min((pantry[k].days_left() for k in have), default=99)
        if len(have) > 1:
            badge = f"Uses {len(have)} items" + (" expiring today" if urgent == 0 else "")
        elif have:
            d = pantry[have[0]].days_left()
            badge = f"Uses {FOODS[have[0]]['name'].lower()} ({'today' if d == 0 else f'{d} days left'})"
        else:
            badge = None
        you_have = [n for n in r["needs"] if any(FOODS[k]["name"].lower() in n.lower() or FOODS[k]["plural"].lower() in n.lower() for k in have)]
        out.append({**r, "badge": badge, "you_have": you_have, "urgency": urgent, "have_count": len(have)})
    if flt == "expiring":
        out.sort(key=lambda r: (r["urgency"], -r["have_count"]))
    return jsonify(recipes=out)


@bp.post("/recipes/ai")
@login_required
def ai_recipes():
    """LLM recipe ideas from the foods that expire first. Falls back to the built-in list."""
    pantry = sorted(_pantry(g.user.id).values(), key=lambda i: i.days_left())
    foods = [food_info(i.food)["name"] for i in pantry[:4]] or ["Banana"]
    ideas = gemini.recipe_ideas(current_app.config, foods)
    if ideas:
        return jsonify(recipes=ideas, source="gemini")
    return jsonify(recipes=[], source="fallback",
                   message="AI recipes need a Gemini API key. Showing our recipe list instead.")


@bp.get("/nutrition")
@login_required
def nutrition():
    key = request.args.get("n", "vitamin_c")
    if key not in NUTRIENTS:
        key = "vitamin_c"
    pantry = _pantry(g.user.id)
    rows = []
    for k, f in FOODS.items():
        val = f["nutrients"].get(key, 0)
        rows.append({"food": k, "name": f["name"], "image": f["image"], "value": val, "unit": NUTRIENTS[key]["unit"],
                     "level": nutrient_level(key, val), "have": k in pantry})
    rows.sort(key=lambda r: -r["value"])
    top = rows[0]["value"] or 1
    for r in rows:
        r["percent"] = round(r["value"] / top * 100)
    return jsonify(nutrient={"key": key, **{k: v for k, v in NUTRIENTS[key].items() if k != "levels"}},
                   nutrients=[{"key": k, "label": v["label"]} for k, v in NUTRIENTS.items()],
                   foods=rows[:6], note="Simple guide only. Not medical advice. Ask your doctor about your diet.")
