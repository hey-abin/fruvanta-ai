import re
import secrets

import requests
from flask import Blueprint, abort, current_app, g, jsonify, request, send_from_directory, session

from ..models import DEFAULT_SETTINGS, Medicine, User, db
from ..services import gemini
from ..services.freshness import provider_status
from .util import login_required, open_image, save_image

bp = Blueprint("auth", __name__)
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


@bp.get("/health")
def health():
    cfg = current_app.config
    # the Google client ID is public by design (it is shown to every visitor's browser)
    return jsonify(ok=True, providers=provider_status(cfg), google_client_id=cfg.get("GOOGLE_CLIENT_ID") or None)


@bp.post("/auth/signup")
def signup():
    data = request.form if request.files or request.form else (request.get_json(silent=True) or {})
    name = (data.get("name") or "").strip()
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""
    if not name:
        abort(400, "Please type your name.")
    if not EMAIL_RE.match(email):
        abort(400, "Please type a valid email.")
    if len(password) < 6:
        abort(400, "Password needs at least 6 characters.")
    if User.query.filter_by(email=email).first():
        abort(409, "This email already has an account. Try logging in.")

    user = User(name=name, email=email, settings=dict(DEFAULT_SETTINGS))
    user.set_password(password)
    db.session.add(user)
    db.session.flush()

    # medicines: typed names (medicine_names[]) and photos (medicine_photos[] + medicine_photo_names[])
    if str(data.get("takes_medicines", "")).lower() in ("1", "true", "yes", "on"):
        names = request.form.getlist("medicine_names") if request.form else (data.get("medicine_names") or [])
        for n in names:
            if n.strip():
                db.session.add(Medicine(user_id=user.id, name=n.strip()[:120]))
        photo_names = request.form.getlist("medicine_photo_names")
        for i, f in enumerate(request.files.getlist("medicine_photos")):
            img = open_image(f)
            label = photo_names[i].strip() if i < len(photo_names) and photo_names[i].strip() else ""
            dose = ""
            if not label:
                read = gemini.read_medicine_name(current_app.config, img)
                label, dose = (read["name"], read["dose"]) if read else ("Medicine photo", "")
            db.session.add(Medicine(user_id=user.id, name=label, dose=dose, photo=save_image(img, "medicines", 900)))
    db.session.commit()
    from .medicines import analyse_later
    analyse_later([m.id for m in Medicine.query.filter_by(user_id=user.id)])
    session.clear()
    session["uid"] = user.id
    session.permanent = True
    return jsonify(user=user.to_dict()), 201


@bp.post("/auth/login")
def login():
    data = request.get_json(silent=True) or {}
    user = User.query.filter_by(email=(data.get("email") or "").strip().lower()).first()
    if not user or not user.check_password(data.get("password") or ""):
        abort(401, "Email or password is not right.")
    session.clear()
    session["uid"] = user.id
    session.permanent = True
    return jsonify(user=user.to_dict())


GOOGLE_ISSUERS = {"accounts.google.com", "https://accounts.google.com"}


def verify_google_credential(credential: str, client_id: str) -> dict:
    """Check a Google Identity Services ID token with Google and return its claims."""
    try:
        r = requests.get("https://oauth2.googleapis.com/tokeninfo", params={"id_token": credential}, timeout=10)
    except requests.RequestException:
        abort(502, "Could not reach Google. Please try again.")
    if r.status_code != 200:
        abort(401, "Google sign-in failed. Please try again.")
    info = r.json()
    if info.get("aud") != client_id or info.get("iss") not in GOOGLE_ISSUERS:
        abort(401, "Google sign-in failed. Please try again.")
    if str(info.get("email_verified")).lower() != "true" or not info.get("email"):
        abort(401, "Your Google email is not verified.")
    return info


@bp.post("/auth/google")
def google():
    client_id = current_app.config.get("GOOGLE_CLIENT_ID")
    if not client_id:
        abort(501, "Google sign-in is not set up yet. Please use email and password.")
    credential = (request.get_json(silent=True) or {}).get("credential") or ""
    if not credential:
        abort(400, "Missing Google sign-in details.")
    info = verify_google_credential(credential, client_id)
    email = info["email"].strip().lower()
    user = User.query.filter_by(email=email).first()
    created = False
    if not user:
        name = (info.get("name") or email.split("@")[0]).strip()[:120]
        user = User(name=name, email=email, settings=dict(DEFAULT_SETTINGS))
        user.set_password(secrets.token_urlsafe(32))  # unusable password: this account signs in with Google
        db.session.add(user)
        db.session.commit()
        created = True
    session.clear()
    session["uid"] = user.id
    session.permanent = True
    return jsonify(user=user.to_dict(), created=created), 201 if created else 200


@bp.post("/auth/logout")
def logout():
    session.clear()
    return jsonify(ok=True)


@bp.get("/auth/me")
@login_required
def me():
    return jsonify(user=g.user.to_dict())


@bp.patch("/profile")
@login_required
def update_profile():
    data = request.get_json(silent=True) or {}
    if "name" in data and str(data["name"]).strip():
        g.user.name = str(data["name"]).strip()[:120]
    if isinstance(data.get("settings"), dict):
        allowed = {k: v for k, v in data["settings"].items() if k in DEFAULT_SETTINGS}
        if allowed.get("brand") not in (None, "garden", "berry", "ocean"):
            abort(400, "Unknown colour theme.")
        if allowed.get("theme") not in (None, "light", "dark"):
            abort(400, "Unknown theme.")
        if allowed.get("text_size") not in (None, "normal", "large"):
            abort(400, "Unknown text size.")
        g.user.settings = {**DEFAULT_SETTINGS, **(g.user.settings or {}), **allowed}
    db.session.commit()
    return jsonify(user=g.user.to_dict())


@bp.get("/uploads/<path:name>")
@login_required
def uploads(name):
    return send_from_directory(current_app.config["UPLOAD_DIR"], name, max_age=3600)
