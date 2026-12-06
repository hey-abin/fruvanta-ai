"""Demo family (Diya) so every screen has real data on first run.
Log in with  diya@mail.com / fruvanta123  (set SEED_DEMO=false to skip)."""
from datetime import timedelta

from .models import DEFAULT_SETTINGS, FoodEvent, FoodItem, Medicine, Reminder, Scan, User, db, now

DEMO_EMAIL = "diya@mail.com"
DEMO_PASSWORD = "fruvanta123"


def seed_demo():
    if User.query.filter_by(email=DEMO_EMAIL).first():
        return
    t = now()
    day0 = t.replace(hour=0, minute=0, second=0, microsecond=0)
    ist = lambda d, h, m=0: day0 - timedelta(days=d) + timedelta(hours=h - 5.5, minutes=m)  # local (IST) clock time

    u = User(name="Diya Sharma", email=DEMO_EMAIL, plan="Family plan", settings=dict(DEFAULT_SETTINGS))
    u.set_password(DEMO_PASSWORD)
    db.session.add(u)
    db.session.flush()

    for name, dose, sched, photo in [("Metformin", "500 mg", "Twice a day", "/images/med-metformin.jpg"),
                                     ("Paracetamol", "650 mg", "When needed", "/images/med-paracetamol.jpg"),
                                     ("Amlodipine", "5 mg", "Once a day", "/images/med-amlodipine.jpg")]:
        db.session.add(Medicine(user_id=u.id, name=name, dose=dose, schedule=sched, photo=photo))

    # active basket: (food, qty, status, days_left, added_days_ago, confidence, image)
    basket = [("tomato", 2, "soon", 0, 4, 88, "/images/tomato.jpg"),
              ("banana", 6, "soon", 2, 2, 89, "/images/banana-ripe.jpg"),
              ("spinach", 1, "soon", 2, 3, 90, "/images/spinach.jpg"),
              ("apple", 3, "fresh", 6, 1, 93, "/images/apple.jpg"),
              ("carrot", 4, "fresh", 8, 2, 92, "/images/carrot.jpg"),
              ("orange", 4, "fresh", 10, 2, 95, "/images/orange.jpg"),
              ("mango", 1, "fresh", 4, 1, 91, "/images/mango.jpg"),
              ("grapes", 1, "spoiled", 0, 6, 87, "/images/grapes.jpg")]
    items = {}
    for food, qty, status, left, ago, conf, img in basket:
        it = FoodItem(user_id=u.id, food=food, quantity=qty, status=status, confidence=conf, image=img,
                      added_at=ist(ago, 9), expires_at=day0 + timedelta(days=left, hours=12))
        db.session.add(it)
        items[food] = it
        if food == "tomato":
            db.session.add(FoodEvent(item=it, text="First scan · 96% sure", status="fresh", created_at=ist(4, 9)))
            db.session.add(FoodEvent(item=it, text="Moved to My Food", status="fresh", created_at=ist(2, 10)))
            db.session.add(FoodEvent(item=it, text="Scanned again · 88% sure", status="soon", created_at=ist(0, 8, 5)))
        else:
            db.session.add(FoodEvent(item=it, text=f"First scan · {conf}% sure", status=status, created_at=ist(ago, 9)))
            db.session.add(FoodEvent(item=it, text="Moved to My Food", status=status, created_at=ist(ago, 9, 1)))

    for food, status, conf, img, when in [("orange", "fresh", 95, "/images/orange.jpg", ist(2, 18)),
                                          ("grapes", "spoiled", 87, "/images/grapes.jpg", ist(1, 19)),
                                          ("apple", "fresh", 93, "/images/apple.jpg", ist(1, 20)),
                                          ("banana", "fresh", 94, "/images/banana.jpg", ist(0, 9, 10))]:
        db.session.add(Scan(user_id=u.id, food=food, status=status, confidence=conf, image=img, heatmap=None,
                            provider="demo", outcome="saved", created_at=when))

    # history for reports: last 28 days, weeks of 8/3, 10/2, 12/2, 14/1 (eaten / thrown)
    rescued = ["banana", "banana", "banana", "mango", "mango", "tomato", "tomato",
               "orange", "orange", "guava", "guava", "spinach", "spinach"]          # ₹450 rescued
    plain = ["apple", "carrot", "orange", "banana", "grapes", "guava", "mango", "tomato", "spinach", "apple"]
    eaten_per_week = [8, 10, 12, 14]
    thrown_days_ago = [27, 25, 22, 20, 14, 13, 12, 2]   # longest run without waste: 9 days
    start = day0 - timedelta(days=27)
    n = 0
    for w, count in enumerate(eaten_per_week):
        for k in range(count):
            when = start + timedelta(days=7 * w + (k % 7), hours=7 + (k % 5))
            if when > t:
                when = t - timedelta(minutes=30 + k)
            is_rescued = n % 3 == 0 and bool(rescued)
            food = rescued.pop() if is_rescued else plain[n % len(plain)]
            db.session.add(FoodItem(user_id=u.id, food=food, quantity=1, status="soon" if is_rescued else "fresh",
                                    confidence=90, added_at=when - timedelta(days=3), expires_at=when,
                                    state="eaten", closed_at=when, rescued=bool(is_rescued)))
            n += 1
    for i, ago in enumerate(thrown_days_ago):
        when = day0 - timedelta(days=ago) + timedelta(hours=13)
        food = ["grapes", "tomato", "banana", "spinach", "mango", "orange", "apple", "carrot"][i]
        db.session.add(FoodItem(user_id=u.id, food=food, quantity=1, status="spoiled", confidence=88,
                                added_at=when - timedelta(days=5), expires_at=when, state="thrown", closed_at=when))
    db.session.flush()

    for food, text, kind, h, m in [("tomato", "Your 2 tomatoes should be used today", "soon", 8, 0),
                                   ("banana", "Banana: use within 2 days", "soon", 8, 0),
                                   ("spinach", "Spinach: use within 2 days", "soon", 8, 0),
                                   ("grapes", "Grapes look spoiled. Compost them.", "spoiled", 7, 30)]:
        db.session.add(Reminder(user_id=u.id, item_id=items[food].id, kind=kind, text=text, created_at=max(ist(0, h, m), day0)))
    db.session.add(Reminder(user_id=u.id, item_id=None, kind="info", text="Spinach is still fresh. Keep it in the fridge.",
                            state="done", created_at=ist(1, 8)))
    db.session.commit()
