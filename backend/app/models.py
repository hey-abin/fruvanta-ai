from datetime import datetime, timedelta, timezone

from flask_sqlalchemy import SQLAlchemy
from werkzeug.security import check_password_hash, generate_password_hash

from .knowledge import FOODS, food_info, is_food

db = SQLAlchemy()


def now():
    return datetime.now(timezone.utc).replace(tzinfo=None)


DEFAULT_SETTINGS = {
    "brand": "garden", "theme": "light", "text_size": "normal", "language": "English",
    "notifications": True, "daily_reminder": True, "daily_time": "08:00",
    "warn_before": True, "medicine_alerts": True, "warn_after_scan": True,
}


class User(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(120), nullable=False)
    email = db.Column(db.String(190), unique=True, nullable=False, index=True)
    password_hash = db.Column(db.String(255), nullable=False)
    plan = db.Column(db.String(40), default="Family plan")
    settings = db.Column(db.JSON, default=dict)
    created_at = db.Column(db.DateTime, default=now)

    def set_password(self, pw):
        self.password_hash = generate_password_hash(pw)

    def check_password(self, pw):
        return check_password_hash(self.password_hash, pw)

    def to_dict(self):
        return {"id": self.id, "name": self.name, "email": self.email, "plan": self.plan,
                "settings": {**DEFAULT_SETTINGS, **(self.settings or {})}}


class Medicine(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("user.id"), nullable=False, index=True)
    name = db.Column(db.String(120), nullable=False)
    dose = db.Column(db.String(60), default="")
    schedule = db.Column(db.String(60), default="")
    photo = db.Column(db.String(255), default="")  # file name in uploads/ or /images/... path
    info = db.Column(db.JSON)                     # side effects + food guide (services/medinfo.py), cached
    created_at = db.Column(db.DateTime, default=now)

    def to_dict(self, full=False):
        photo = self.photo
        if photo and not photo.startswith("/"):
            photo = f"/api/uploads/{photo}"
        out = {"id": self.id, "name": self.name, "dose": self.dose, "schedule": self.schedule, "photo": photo or None,
               "generic": (self.info or {}).get("generic"), "has_info": bool(self.info)}
        if full:
            out["info"] = self.info
        return out


class Scan(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("user.id"), nullable=False, index=True)
    food = db.Column(db.String(40))          # food key, None if not recognised
    status = db.Column(db.String(20))        # fresh | soon | spoiled | unknown
    confidence = db.Column(db.Float, default=0)
    image = db.Column(db.String(255))        # upload file name or /images/...
    heatmap = db.Column(db.String(255))
    provider = db.Column(db.String(40))      # gemini+model | secondary+model | model | local | huggingface | demo
    outcome = db.Column(db.String(20), default="")  # saved | composted (single-item scans; items carry their own)
    items = db.Column(db.JSON)               # every fruit/vegetable found: [{food,label,status,confidence,box,outcome}]
    note = db.Column(db.String(200))
    created_at = db.Column(db.DateTime, default=now)

    def item_list(self):
        if self.items:
            return self.items
        if not self.food:
            return []
        return [{"food": self.food, "label": food_info(self.food)["name"], "status": self.status,
                 "confidence": self.confidence or 0, "box": None, "model_agrees": None, "outcome": self.outcome or ""}]

    def to_dict(self):
        def url(p):
            if not p:
                return None
            return p if p.startswith("/") else f"/api/uploads/{p}"
        f = food_info(self.food) if self.food else {}
        items = [{**it, "index": i, "name": food_info(it["food"])["name"] if is_food(it.get("food")) else it.get("label"),
                  "tracked": is_food(it.get("food")), "confidence": round(it.get("confidence") or 0),
                  "image": food_info(it["food"])["image"] if is_food(it.get("food")) else None}
                 for i, it in enumerate(self.item_list())]
        name = f.get("name")
        if len(items) > 1:
            name = f"{len(items)} items"
        return {"id": self.id, "food": self.food, "name": name, "status": self.status,
                "confidence": round(self.confidence or 0), "image": url(self.image), "heatmap": url(self.heatmap),
                "provider": self.provider, "outcome": self.outcome, "created_at": iso(self.created_at),
                "items": items, "note": self.note}


class FoodItem(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("user.id"), nullable=False, index=True)
    food = db.Column(db.String(40), nullable=False)
    quantity = db.Column(db.Integer, default=1)
    status = db.Column(db.String(20), default="fresh")
    confidence = db.Column(db.Float, default=0)
    image = db.Column(db.String(255))
    added_at = db.Column(db.DateTime, default=now)
    expires_at = db.Column(db.DateTime)
    state = db.Column(db.String(20), default="active")   # active | eaten | thrown
    closed_at = db.Column(db.DateTime)
    rescued = db.Column(db.Boolean, default=False)   # eaten while it was "use soon" -> counts as money saved
    events = db.relationship("FoodEvent", backref="item", cascade="all, delete-orphan",
                             order_by="FoodEvent.created_at.desc()")

    def days_left(self):
        if self.status == "spoiled" or not self.expires_at:
            return 0
        return max(0, (self.expires_at.date() - now().date()).days)

    def current_status(self):
        if self.status == "spoiled":
            return "spoiled"
        d = self.days_left()
        if self.expires_at and self.expires_at < now() - timedelta(days=1):
            return "spoiled"
        return "soon" if d <= 2 else "fresh"

    def to_dict(self, full=False):
        f = food_info(self.food)
        status = self.current_status()
        d = self.days_left()
        if status == "spoiled":
            use = "Throw away"
        elif d == 0:
            use = "Use today"
        else:
            use = f"Use within {d} day{'s' if d != 1 else ''}"
        image = self.image if (self.image or "").startswith("/") else (f"/api/uploads/{self.image}" if self.image else f.get("image"))
        out = {"id": self.id, "food": self.food, "name": f.get("plural") if self.quantity > 1 else f.get("name"),
               "quantity": self.quantity, "status": status, "days_left": d, "use_by": use,
               "image": image, "confidence": round(self.confidence or 0), "added_at": iso(self.added_at),
               "state": self.state}
        if full:
            out["place"] = f.get("place")
            out["storage"] = {"title": f.get("storage", ("", ""))[0], "text": f.get("storage", ("", ""))[1]}
            out["history"] = [e.to_dict() for e in self.events]
        return out


class FoodEvent(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    item_id = db.Column(db.Integer, db.ForeignKey("food_item.id"), nullable=False, index=True)
    text = db.Column(db.String(160))
    status = db.Column(db.String(20))
    created_at = db.Column(db.DateTime, default=now)

    def to_dict(self):
        return {"id": self.id, "text": self.text, "status": self.status, "date": iso(self.created_at)}


class Reminder(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("user.id"), nullable=False, index=True)
    item_id = db.Column(db.Integer, db.ForeignKey("food_item.id"), nullable=True)
    kind = db.Column(db.String(20))      # soon | spoiled | info
    text = db.Column(db.String(200))
    state = db.Column(db.String(20), default="open")   # open | done | snoozed | dismissed
    snooze_until = db.Column(db.DateTime)
    created_at = db.Column(db.DateTime, default=now)

    def to_dict(self):
        return {"id": self.id, "item_id": self.item_id, "kind": self.kind, "text": self.text,
                "state": self.state, "created_at": iso(self.created_at)}


def iso(dt):
    return dt.replace(tzinfo=timezone.utc).isoformat() if dt else None
