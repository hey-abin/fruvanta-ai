"""Scans, My Food, reminders, reports and the home dashboard (Expiry / Storage / Utilization agents)."""
import re
from datetime import timedelta

from flask import Blueprint, abort, current_app, g, jsonify, request

from ..knowledge import FOODS, NUTRIENTS, RECIPES, STATUS_WORD, food_info, is_food
from ..services import medinfo
from ..services.freshness import STATUS_RANK
from ..models import FoodEvent, FoodItem, Medicine, Reminder, Scan, db, now
from ..services.freshness import NotRecognised, predict
from .util import login_required, open_image, save_image

bp = Blueprint("foods", __name__)
WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]


def _own(model, id_):
    obj = db.session.get(model, id_)
    if not obj or obj.user_id != g.user.id:
        abort(404, "Not found.")
    return obj


# ------------------------------------------------------------------ advice (Expiry, Storage, Utilization, Nutrition agents)
PLACE_TITLE = {"room": "Keep at room temperature", "fridge": "Keep in the fridge", "freezer": "Freeze it"}


def shelf_days(it):
    """Expiry agent: the AI's estimate for this item from the photo; the shelf table when no AI answer is there."""
    days = it.get("days_left") if isinstance(it, dict) else None
    if isinstance(days, int) and not isinstance(days, bool):
        return days
    return food_info(it["food"])["shelf"][it["status"]]


def advice_for(food_key, status, item=None):
    f = food_info(food_key)
    days = shelf_days({**(item or {}), "food": food_key, "status": status})
    ai_store = (item or {}).get("storage")
    storage = (PLACE_TITLE[ai_store["place"]], ai_store["tip"]) if ai_store else f["storage"]
    recipe = min((r for r in RECIPES if food_key in r["uses"]), key=lambda r: r["minutes"], default=None)
    nut = f["highlight"]
    nut_label = NUTRIENTS[nut]["label"] if nut else None
    if status == "spoiled":
        alt = [k for k, v in FOODS.items() if k != food_key and nut and v["highlight"] == nut][:2]
        alt_names = " or ".join(FOODS[a]["name"].lower() for a in alt) or "another fruit"
        return [
            {"kind": "storage", "label": "Storage", "title": "Compost it",
             "text": "Put it in the compost or wet-waste bin."},
            {"kind": "expiry", "label": "Expiry", "title": f["spoiled_tip"][0], "text": f["spoiled_tip"][1]},
            {"kind": "recipe", "label": "Recipe idea", "title": "Not for cooking",
             "text": f"Pick a fresh {f['name'].lower()} for {(recipe or {}).get('title', 'cooking').lower()}.",
             "href": "/recipes"},
            {"kind": "nutrition", "label": "Nutrition", "title": f"Need {nut_label}?",
             "text": f"Try a fresh {f['name'].lower()} or {alt_names}.", "href": f"/nutrition?n={nut}"}
            if nut else {"kind": "nutrition", "label": "Nutrition", "title": "Eat a fresh one",
                         "text": "Fresh fruit and vegetables keep the most vitamins.", "href": "/nutrition"},
        ]
    remind = WEEKDAYS[(now() + timedelta(days=max(days - 1, 0))).weekday()]
    expiry_title = "Use today" if days == 0 else f"Use within {days} day{'s' if days != 1 else ''}"
    return [
        {"kind": "storage", "label": "Storage", "title": storage[0], "text": storage[1]},
        {"kind": "expiry", "label": "Expiry", "title": expiry_title, "text": f"We will remind you on {remind}."},
        {"kind": "recipe", "label": "Recipe idea", "title": (recipe or {}).get("title", "Eat it fresh"),
         "text": f"Ready in {recipe['minutes']} minutes with {' and '.join(n.lower() for n in recipe['needs'][1:3]) or 'what you have'}." if recipe else "Great as a snack.",
         "href": f"/recipes#{recipe['id']}" if recipe else "/recipes"},
        {"kind": "nutrition", "label": "Nutrition", "title": f"Good for {nut_label}",
         "text": NUTRIENTS[nut]["why"], "href": f"/nutrition?n={nut}"} if nut else
        {"kind": "nutrition", "label": "Nutrition", "title": "Part of a healthy plate",
         "text": "Fresh fruit and vegetables give vitamins, minerals and fibre.", "href": "/nutrition"},
    ]


def scan_payload(scan):
    out = scan.to_dict()
    if scan.food:
        head = next((it for it in scan.item_list() if it.get("food") == scan.food and it.get("status") == scan.status), None)
        out["advice"] = advice_for(scan.food, scan.status, head)
        out["status_word"] = STATUS_WORD[scan.status]
    meds = Medicine.query.filter_by(user_id=g.user.id).all()
    for it in out["items"]:
        if it["tracked"]:
            it["advice"] = advice_for(it["food"], it["status"], it)
            it["medicine_notes"] = medinfo.food_notes(it["food"], meds)
    out["medicine_count"] = len(meds)
    pending = [m.id for m in meds if not m.info and m.name != "Medicine photo"]
    out["medicines_pending"] = len(pending)
    if pending:
        from .medicines import analyse_later
        analyse_later(pending)
    out["warn_after_scan"] = g.user.to_dict()["settings"]["warn_after_scan"]
    return out


# ------------------------------------------------------------------ scans
@bp.post("/scans")
@login_required
def create_scan():
    img = open_image(request.files.get("photo"))
    try:
        result = predict(img, current_app.config)
    except NotRecognised as e:
        current_app.logger.info("not recognised: %s", e)
        return jsonify(error="not_recognised",
                       message="No food found in this photo. We only check food, not people, animals or other things. If this is food, try again in better light with the food in clear view."), 422
    items = [{**it, "box": list(it["box"]) if it.get("box") else None, "outcome": ""} for it in result["items"]]
    tracked = [it for it in items if is_food(it.get("food"))]
    primary = min(tracked, key=lambda it: STATUS_RANK[it["status"]])  # most urgent item headlines the scan
    image_path = save_image(img, "scans")
    heat_path = save_image(result["heatmap"], "scans", suffix="_heat") if result.get("heatmap") is not None else None
    scan = Scan(user_id=g.user.id, food=primary["food"], status=primary["status"], confidence=primary["confidence"],
                image=image_path, heatmap=heat_path, provider=result["provider"], items=items, note=result.get("note"))
    db.session.add(scan)
    db.session.commit()
    return jsonify(scan=scan_payload(scan)), 201


@bp.get("/scans")
@login_required
def list_scans():
    scans = Scan.query.filter(Scan.user_id == g.user.id, Scan.food.isnot(None)).order_by(Scan.created_at.desc()).limit(10)
    return jsonify(scans=[s.to_dict() for s in scans])


@bp.get("/scans/<int:sid>")
@login_required
def get_scan(sid):
    return jsonify(scan=scan_payload(_own(Scan, sid)))


def _scan_item(scan, idx):
    items = [dict(it) for it in scan.item_list()]
    if not 0 <= idx < len(items):
        abort(404, "This item is not in the scan.")
    if not is_food(items[idx].get("food")):
        abort(400, "Fruvanta does not track this food yet.")
    return items, items[idx]


def _store_items(scan, items):
    scan.items = items  # assign a new list so SQLAlchemy saves the JSON change
    done = [it for it in items if is_food(it.get("food"))]
    if done and all(it.get("outcome") for it in done):
        scan.outcome = "saved" if any(it["outcome"] == "saved" for it in done) else "composted"


def _save_item(scan, it, qty):
    days = shelf_days(it)
    conf = it.get("confidence") or 0
    item = FoodItem.query.filter_by(user_id=g.user.id, food=it["food"], state="active").first()
    if item:
        item.status, item.confidence, item.image = it["status"], conf, scan.image
        item.quantity = min(99, (item.quantity or 1) + (qty if scan.items and len(scan.items) > 1 else 0))
        item.expires_at = now() + timedelta(days=days)
        db.session.add(FoodEvent(item=item, text=f"Scanned again · {round(conf)}% sure", status=it["status"]))
    else:
        item = FoodItem(user_id=g.user.id, food=it["food"], quantity=qty, status=it["status"], confidence=conf,
                        image=scan.image, expires_at=now() + timedelta(days=days))
        db.session.add(item)
        db.session.add(FoodEvent(item=item, text=f"First scan · {round(conf)}% sure", status=it["status"]))
        db.session.add(FoodEvent(item=item, text="Moved to My Food", status=it["status"], created_at=now() + timedelta(seconds=1)))
    it["outcome"] = "saved"
    return item


@bp.post("/scans/<int:sid>/save")
@login_required
def save_scan(sid):
    """Body: {item: index} saves one item; {all: true} saves every item that is still good to eat."""
    scan = _own(Scan, sid)
    body = request.get_json(silent=True) or {}
    qty = max(1, min(int(body.get("quantity") or 1), 99))
    if body.get("all"):
        items = [dict(it) for it in scan.item_list()]
        todo = [it for it in items if is_food(it.get("food")) and it["status"] != "spoiled" and not it.get("outcome")]
        if not todo:
            abort(400, "There is nothing left to save from this scan.")
        saved = [_save_item(scan, it, qty) for it in todo]
        _store_items(scan, items)
        db.session.commit()
        return jsonify(items=[i.to_dict() for i in saved], count=len(saved))
    items, it = _scan_item(scan, int(body.get("item") or 0))
    if it["status"] == "spoiled":
        abort(400, "Spoiled food is not saved. Mark it as composted instead.")
    item = _save_item(scan, it, qty)
    _store_items(scan, items)
    db.session.commit()
    return jsonify(item=item.to_dict())


@bp.post("/scans/<int:sid>/compost")
@login_required
def compost_scan(sid):
    """Body: {item: index}; {all: true} composts every spoiled item."""
    scan = _own(Scan, sid)
    body = request.get_json(silent=True) or {}
    items = [dict(it) for it in scan.item_list()]
    if body.get("all"):
        todo = [it for it in items if is_food(it.get("food")) and it["status"] == "spoiled" and not it.get("outcome")]
    else:
        items, it = _scan_item(scan, int(body.get("item") or 0))
        todo = [it]
    for it in todo:
        item = FoodItem(user_id=g.user.id, food=it["food"], status="spoiled", confidence=it.get("confidence") or 0,
                        image=scan.image, state="thrown", closed_at=now(), expires_at=now())
        db.session.add(item)
        db.session.add(FoodEvent(item=item, text="Composted", status="spoiled"))
        it["outcome"] = "composted"
    _store_items(scan, items)
    db.session.commit()
    return jsonify(ok=True, count=len(todo))


# ------------------------------------------------------------------ my food
def _active_items():
    """Use soonest first; spoiled items go last."""
    items = FoodItem.query.filter_by(user_id=g.user.id, state="active").all()
    return sorted(items, key=lambda i: (i.current_status() == "spoiled", i.days_left(), i.id))


@bp.get("/foods")
@login_required
def list_foods():
    status = request.args.get("status")
    q = (request.args.get("q") or "").strip().lower()
    items = _active_items()
    out = [i.to_dict() for i in items]
    total = len(out)
    if status in ("fresh", "soon", "spoiled"):
        out = [i for i in out if i["status"] == status]
    if q:
        out = [i for i in out if q in (i["name"] or "").lower() or q in i["food"]]
    return jsonify(items=out, total=total)


@bp.post("/foods")
@login_required
def add_food():
    data = request.get_json(silent=True) or {}
    # any food: one from the list or a name the user types ("Bread", "Paneer"); letters and spaces only
    key = " ".join(re.findall(r"[a-z]+", (data.get("food") or "").lower()))[:30]
    if not key:
        abort(400, "Type the name of the food.")
    days = food_info(key)["shelf"]["fresh"]
    item = FoodItem(user_id=g.user.id, food=key, quantity=max(1, int(data.get("quantity") or 1)), status="fresh",
                    expires_at=now() + timedelta(days=days))
    db.session.add(item)
    db.session.add(FoodEvent(item=item, text="Added by hand", status="fresh"))
    db.session.commit()
    return jsonify(item=item.to_dict()), 201


@bp.get("/foods/catalog")
@login_required
def catalog():
    return jsonify(foods=[{"key": k, "name": v["name"], "image": v["image"]} for k, v in FOODS.items()])


@bp.get("/foods/<int:fid>")
@login_required
def get_food(fid):
    return jsonify(item=_own(FoodItem, fid).to_dict(full=True))


def _close(item, state):
    if item.state != "active":
        abort(400, "This food is already done.")
    item.rescued = state == "eaten" and item.current_status() == "soon"
    item.state, item.closed_at = state, now()
    db.session.add(FoodEvent(item=item, text="Eaten" if state == "eaten" else "Thrown away",
                             status=item.current_status()))
    Reminder.query.filter_by(item_id=item.id, state="open").update({"state": "done"})


@bp.post("/foods/<int:fid>/<any(eaten,thrown):action>")
@login_required
def close_food(fid, action):
    item = _own(FoodItem, fid)
    _close(item, action)
    db.session.commit()
    return jsonify(item=item.to_dict())


# ------------------------------------------------------------------ reminders
def sync_reminders(user):
    """Expiry agent: make sure every food that needs attention has an open reminder for today."""
    today = now().replace(hour=0, minute=0, second=0, microsecond=0)
    items = FoodItem.query.filter_by(user_id=user.id, state="active").all()
    for it in items:
        st = it.current_status()
        if st == "fresh":
            continue
        existing = Reminder.query.filter(Reminder.item_id == it.id, Reminder.created_at >= today).first()
        snoozed = Reminder.query.filter(Reminder.item_id == it.id, Reminder.snooze_until > now()).first()
        if existing or snoozed:
            continue
        f = food_info(it.food)
        if st == "spoiled":
            text, kind = f"{f['plural'] if it.quantity > 1 or it.food == 'grapes' else f['name']} look spoiled. Compost them.", "spoiled"
        elif it.days_left() == 0:
            name = f["plural"].lower() if it.quantity > 1 else f["name"].lower()
            text, kind = f"Your {it.quantity if it.quantity > 1 else ''} {name} should be used today".replace("  ", " "), "soon"
        else:
            text, kind = f"{f['name']}: use within {it.days_left()} days", "soon"
        db.session.add(Reminder(user_id=user.id, item_id=it.id, kind=kind, text=text))
    db.session.commit()


@bp.get("/reminders")
@login_required
def reminders():
    sync_reminders(g.user)
    today = now().replace(hour=0, minute=0, second=0, microsecond=0)
    rs = Reminder.query.filter_by(user_id=g.user.id).order_by(Reminder.created_at.desc()).limit(40).all()
    open_today = [r for r in rs if r.state == "open" and r.created_at >= today]
    earlier = [r for r in rs if r not in open_today][:6]
    return jsonify(today=[r.to_dict() for r in open_today], earlier=[r.to_dict() for r in earlier])


@bp.post("/reminders/<int:rid>/<any(eaten,thrown,snooze,dismiss):action>")
@login_required
def reminder_action(rid, action):
    r = _own(Reminder, rid)
    if action in ("eaten", "thrown") and r.item_id:
        item = db.session.get(FoodItem, r.item_id)
        if item and item.state == "active":
            _close(item, action)
        r.state = "done"
    elif action == "snooze":
        r.state, r.snooze_until = "snoozed", now() + timedelta(days=1)
    else:
        r.state = "dismissed"
    db.session.commit()
    return jsonify(reminder=r.to_dict())


# ------------------------------------------------------------------ home + reports
def _month_start():
    """'This month' = the last 4 weeks, the same window as the monthly report."""
    return (now() - timedelta(days=27)).replace(hour=0, minute=0, second=0, microsecond=0)


def saved_amount(user_id, since):
    items = FoodItem.query.filter(FoodItem.user_id == user_id, FoodItem.state == "eaten",
                                  FoodItem.rescued.is_(True), FoodItem.closed_at >= since).all()
    return sum(food_info(i.food)["price"] * i.quantity for i in items)


@bp.get("/home")
@login_required
def home():
    sync_reminders(g.user)
    items = _active_items()
    fresh = sum(i.quantity for i in items if i.current_status() == "fresh")
    soon_items = [i for i in items if i.current_status() == "soon"]
    scans = Scan.query.filter(Scan.user_id == g.user.id, Scan.food.isnot(None)).order_by(Scan.created_at.desc()).limit(4)
    today = now().replace(hour=0, minute=0, second=0, microsecond=0)
    alerts = Reminder.query.filter(Reminder.user_id == g.user.id, Reminder.state == "open", Reminder.created_at >= today).count()
    return jsonify(
        stats={"fresh": fresh, "soon": len(soon_items), "saved": saved_amount(g.user.id, _month_start())},
        eat_soon=[i.to_dict() for i in soon_items[:3]],
        recent_scans=[s.to_dict() for s in scans],
        medicines=Medicine.query.filter_by(user_id=g.user.id).count(),
        alerts=alerts,
    )


@bp.get("/reports")
@login_required
def reports():
    period = request.args.get("period", "month")
    end = now()
    if period == "week":
        start = (end - timedelta(days=6)).replace(hour=0, minute=0, second=0, microsecond=0)
        buckets = [(start + timedelta(days=d), start + timedelta(days=d + 1), (start + timedelta(days=d)).strftime("%a"))
                   for d in range(7)]
    else:
        start = (end - timedelta(days=27)).replace(hour=0, minute=0, second=0, microsecond=0)
        buckets = [(start + timedelta(days=7 * w), start + timedelta(days=7 * (w + 1)), f"Week {w + 1}") for w in range(4)]
    closed = FoodItem.query.filter(FoodItem.user_id == g.user.id, FoodItem.state.in_(["eaten", "thrown"]),
                                   FoodItem.closed_at >= start).all()
    bars = []
    for b0, b1, label in buckets:
        inb = [i for i in closed if b0 <= i.closed_at < b1]
        bars.append({"label": label, "saved": sum(i.quantity for i in inb if i.state == "eaten"),
                     "wasted": sum(i.quantity for i in inb if i.state == "thrown")})
    eaten = sum(b["saved"] for b in bars)
    thrown = sum(b["wasted"] for b in bars)

    # best streak: most days in a row in this period with nothing thrown away
    since = start.date()
    thrown_days = {i.closed_at.date() for i in closed if i.state == "thrown"}
    best = cur = 0
    for d in range((end.date() - since).days + 1):
        day = since + timedelta(days=d)
        cur = 0 if day in thrown_days else cur + 1
        best = max(best, cur)
    saved = saved_amount(g.user.id, start)
    return jsonify(period=period, saved=saved, kg=round(eaten * 0.15, 1), bars=bars,
                   eaten=eaten, thrown=thrown, best_streak=best)
