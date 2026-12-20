"""My medicines, medicine analysis (side effects + food guide) and the food–medicine check.
General information only, never personal medical advice."""
from flask import Blueprint, abort, current_app, g, jsonify, request

from ..knowledge import BRANDS, FOODS, KNOWN_MEDICINES, find_interaction
from ..models import Medicine, Scan, db
import threading

from ..services import gemini, medinfo
from .util import login_required, open_image, save_image

bp = Blueprint("medicines", __name__)
DISCLAIMER = "General information, not medical advice. Ask your doctor or pharmacist."


def _own(mid):
    m = db.session.get(Medicine, mid)
    if not m or m.user_id != g.user.id:
        abort(404, "Not found.")
    return m


_in_flight: set[int] = set()


def analyse_later(medicine_ids):
    """Fill Medicine.info in the background so scans can warn about food clashes without waiting."""
    app = current_app._get_current_object()
    medicine_ids = [i for i in medicine_ids if i not in _in_flight]
    _in_flight.update(medicine_ids)

    def work():
        with app.app_context():
            for mid in medicine_ids:
                m = db.session.get(Medicine, mid)
                if not m or m.info or m.name == "Medicine photo":
                    continue
                try:
                    m.info = medinfo.analyse(app.config, text=m.name)
                    db.session.commit()
                except Exception as e:  # noqa: BLE001 - background job must never crash the worker
                    db.session.rollback()
                    app.logger.info("medicine analysis skipped for %s: %s", m.name, e)
                finally:
                    _in_flight.discard(mid)

    if medicine_ids and not current_app.config.get("TESTING"):
        threading.Thread(target=work, daemon=True).start()
    else:
        _in_flight.difference_update(medicine_ids)


@bp.post("/medicines/analyse")
@login_required
def analyse():
    """Photo of a box/strip/bottle/prescription (multipart 'photo') or JSON {name}. Nothing is saved."""
    img, text = None, ""
    if request.files.get("photo"):
        img = open_image(request.files.get("photo"))
        text = (request.form.get("name") or "").strip()
    else:
        text = ((request.get_json(silent=True) or {}).get("name") or "").strip()
        if len(text) < 2:
            abort(400, "Type the medicine name, or add a photo.")
    try:
        info = medinfo.analyse(current_app.config, img=img, text=text[:80])
    except ValueError as e:
        if str(e) == "ai_unavailable":
            return jsonify(error="ai_unavailable",
                           message="Our AI helper is busy, so we cannot read photos right now. Type the medicine name instead."), 503
        return jsonify(error="not_found",
                       message="We could not tell which medicine this is. Try a clearer photo of the name on the box or strip, or type the name."), 422
    return jsonify(analysis=info, disclaimer=DISCLAIMER)


@bp.get("/medicines/<int:mid>/info")
@login_required
def medicine_info(mid):
    m = _own(mid)
    if not m.info or request.args.get("refresh"):
        try:
            m.info = medinfo.analyse(current_app.config, text=m.name)
            db.session.commit()
        except ValueError:
            abort(422, "We could not find details for this medicine. Check the name is spelled right.")
    return jsonify(medicine=m.to_dict(full=True), disclaimer=DISCLAIMER)


@bp.get("/medicines")
@login_required
def list_medicines():
    meds = Medicine.query.filter_by(user_id=g.user.id).order_by(Medicine.created_at).all()
    return jsonify(medicines=[m.to_dict() for m in meds], disclaimer=DISCLAIMER)


@bp.post("/medicines")
@login_required
def add_medicine():
    """JSON {name, dose, schedule} or multipart with photo (+ optional name)."""
    if request.files:
        img = open_image(request.files.get("photo"))
        name = (request.form.get("name") or "").strip()
        dose = (request.form.get("dose") or "").strip()
        read = None
        if not name:
            read = gemini.read_medicine_name(current_app.config, img)
            name, dose = (read["name"], read["dose"] or dose) if read else ("Medicine photo", dose)
        m = Medicine(user_id=g.user.id, name=name[:120], dose=dose[:60],
                     schedule=(request.form.get("schedule") or "")[:60], photo=save_image(img, "medicines", 900))
        db.session.add(m)
        db.session.commit()
        analyse_later([m.id])
        return jsonify(medicine=m.to_dict(), read_by_ai=bool(read), needs_name=(m.name == "Medicine photo")), 201
    data = request.get_json(silent=True) or {}
    name = (data.get("name") or "").strip()
    if not name:
        abort(400, "Please type the medicine name.")
    info = data.get("info") if isinstance(data.get("info"), dict) else None
    if info and len(str(info)) > 20000:
        info = None
    m = Medicine(user_id=g.user.id, name=name[:120], dose=(data.get("dose") or "")[:60],
                 schedule=(data.get("schedule") or "")[:60], info=info)
    db.session.add(m)
    db.session.commit()
    if not info:
        analyse_later([m.id])
    return jsonify(medicine=m.to_dict()), 201


@bp.patch("/medicines/<int:mid>")
@login_required
def edit_medicine(mid):
    m = _own(mid)
    data = request.get_json(silent=True) or {}
    for key in ("name", "dose", "schedule"):
        if key in data:
            val = str(data[key] or "").strip()
            if key == "name" and not val:
                abort(400, "Please type the medicine name.")
            if key == "name" and val[:120] != m.name:
                m.info = None
            setattr(m, key, val[:120])
    db.session.commit()
    if m.info is None:
        analyse_later([m.id])
    return jsonify(medicine=m.to_dict())


@bp.delete("/medicines/<int:mid>")
@login_required
def delete_medicine(mid):
    db.session.delete(_own(mid))
    db.session.commit()
    return jsonify(ok=True)


@bp.get("/medicines/suggest")
@login_required
def suggest():
    q = (request.args.get("q") or "").strip().lower()
    if len(q) < 2:
        return jsonify(suggestions=[])
    names = KNOWN_MEDICINES + list(BRANDS)
    starts = [m for m in names if m.lower().startswith(q)]
    contains = [m for m in names if q in m.lower() and m not in starts]
    return jsonify(suggestions=(starts + contains)[:5])


class _Typed:
    """A typed (not saved) medicine with its AI analysis, shaped like Medicine for medinfo.food_notes."""
    def __init__(self, name, info):
        self.name, self.info = name, info


@bp.post("/interactions/check")
@login_required
def check():
    data = request.get_json(silent=True) or {}
    food = (data.get("food") or "").lower()
    if data.get("scan_id"):
        s = db.session.get(Scan, int(data["scan_id"]))
        if s and s.user_id == g.user.id and s.food:
            food = s.food
    medicine = (data.get("medicine") or "").strip()
    food = food.strip()[:40]
    if not food:
        abort(400, "Pick a food first.")
    if not medicine:
        abort(400, "Type a medicine name.")
    medicine = medicine[:80]
    result = find_interaction(food, medicine)
    if result["state"] != "interaction":
        saved = Medicine.query.filter(Medicine.user_id == g.user.id, db.func.lower(Medicine.name) == medicine.lower()).first()
        if not (saved and saved.info) and current_app.config.get("GEMINI_API_KEY"):
            # not one of our checked rules: let the AI read it (any brand or generic) with the official label
            try:
                info = medinfo.analyse(current_app.config, text=medicine)
                saved = _Typed(medicine, info) if info.get("explained_by_ai") else None
            except ValueError:
                saved = None  # AI busy or not a medicine: keep the checked-rules answer
        note = next(iter(medinfo.food_notes(food, [saved])), None) if saved and saved.info else None
        if note and note["verdict"] in ("avoid", "limit"):
            result = {"state": "interaction", "food": result["food"], "medicine": saved.name, "effect": note["why"],
                      "caution": "Avoid it while taking this medicine." if note["verdict"] == "avoid" else "Keep the amount small and steady.",
                      "source": "Official drug label, explained by AI" if note["source"] == "ai" else note["source"]}
        elif note:
            result = {"state": "none", "food": result["food"], "medicine": saved.name}
        elif saved and saved.info and result["state"] == "unknown":
            result = {"state": "none", "food": result["food"], "medicine": saved.name}
    return jsonify(result=result, disclaimer=DISCLAIMER)
