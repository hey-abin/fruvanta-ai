import uuid
from functools import wraps

from flask import abort, current_app, g, session
from PIL import Image, ImageOps, UnidentifiedImageError

from ..models import User, db

ALLOWED = {"image/jpeg", "image/png", "image/webp", "image/heic", "image/heif", "image/gif"}


def login_required(fn):
    @wraps(fn)
    def wrapper(*a, **kw):
        uid = session.get("uid")
        user = db.session.get(User, uid) if uid else None
        if not user:
            abort(401, "Please log in.")
        g.user = user
        return fn(*a, **kw)
    return wrapper


def open_image(file_storage) -> Image.Image:
    if not file_storage or not file_storage.filename:
        abort(400, "Please add a photo.")
    try:
        img = Image.open(file_storage.stream)
        img = ImageOps.exif_transpose(img)
        img.load()
    except (UnidentifiedImageError, OSError):
        abort(400, "This file is not a photo we can read. Try a JPG or PNG.")
    return img.convert("RGB")


def save_image(img: Image.Image, folder: str, max_side=1280, suffix="") -> str:
    """Save as JPEG under uploads/<folder>/ and return the relative path."""
    d = current_app.config["UPLOAD_DIR"] / folder
    d.mkdir(parents=True, exist_ok=True)
    name = f"{uuid.uuid4().hex}{suffix}.jpg"
    im = img.copy()
    im.thumbnail((max_side, max_side))
    im.save(d / name, "JPEG", quality=86)
    return f"{folder}/{name}"
