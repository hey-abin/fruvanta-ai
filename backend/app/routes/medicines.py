"""My medicines + Food–Medicine Interaction agent (rule-based, general information only)."""
from flask import Blueprint, abort, current_app, g, jsonify, request

from ..knowledge import FOODS, KNOWN_MEDICINES, find_interaction
from ..models import Medicine, Scan, db
from ..services import gemini
from .util import login_required, open_image, save_image

bp = Blueprint("medicines", __name__)
DISCLAIMER = "General information, not medical advice. Ask your doctor or pharmacist."


def _own(mid):
    m = db.session.get(Medicine, mid)
    if not m or m.user_id != g.user.id:
        abort(404, "Not found.")
    return m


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
        return jsonify(medicine=m.to_dict(), read_by_ai=bool(read), needs_name=(m.name == "Medicine photo")), 201
    data = request.get_json(silent=True) or {}
    name = (data.get("name") or "").strip()
    if not name:
        abort(400, "Please type the medicine name.")
    m = Medicine(user_id=g.user.id, name=name[:120], dose=(data.get("dose") or "")[:60],
                 schedule=(data.get("schedule") or "")[:60])
    db.session.add(m)
    db.session.commit()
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
            setattr(m, key, val[:120])
    db.session.commit()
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
    starts = [m for m in KNOWN_MEDICINES if m.lower().startswith(q)]
    contains = [m for m in KNOWN_MEDICINES if q in m.lower() and m not in starts]
    return jsonify(suggestions=(starts + contains)[:5])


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
    if food not in FOODS:
        abort(400, "Pick a food first.")
    if not medicine:
        abort(400, "Type a medicine name.")
    return jsonify(result=find_interaction(food, medicine), disclaimer=DISCLAIMER)
