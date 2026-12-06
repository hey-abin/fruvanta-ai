import io
from pathlib import Path

import pytest
from PIL import Image

from app import create_app

IMAGES = Path(__file__).resolve().parents[2] / "web" / "public" / "images"


@pytest.fixture()
def client(tmp_path):
    app = create_app({"SQLALCHEMY_DATABASE_URI": f"sqlite:///{tmp_path/'t.db'}", "UPLOAD_DIR": tmp_path / "up",
                      "TESTING": True, "HF_TOKEN": "", "MODEL_PATH": "", "GEMINI_API_KEY": ""})
    c = app.test_client()
    assert c.post("/api/auth/login", json={"email": "diya@mail.com", "password": "fruvanta123"}).status_code == 200
    return c


def upload(c, name):
    with open(IMAGES / name, "rb") as f:
        return c.post("/api/scans", data={"photo": (f, name)}, content_type="multipart/form-data")


def test_auth_required():
    app = create_app({"SQLALCHEMY_DATABASE_URI": "sqlite://", "SEED_DEMO": False})
    assert app.test_client().get("/api/home").status_code == 401


def test_signup_with_medicines(client):
    client.post("/api/auth/logout")
    buf = io.BytesIO()
    Image.new("RGB", (60, 60), "white").save(buf, "JPEG")
    buf.seek(0)
    r = client.post("/api/auth/signup", data={"name": "Asha", "email": "asha@example.com", "password": "secret1",
                                              "takes_medicines": "true", "medicine_names": ["Warfarin"],
                                              "medicine_photos": [(buf, "m.jpg")], "medicine_photo_names": ["Metformin"]},
                    content_type="multipart/form-data")
    assert r.status_code == 201
    meds = client.get("/api/medicines").json["medicines"]
    assert {m["name"] for m in meds} == {"Warfarin", "Metformin"}
    assert client.post("/api/auth/signup", json={"name": "A", "email": "asha@example.com", "password": "secret1"}).status_code == 409


def test_home_matches_design(client):
    h = client.get("/api/home").json
    assert h["stats"] == {"fresh": 12, "soon": 3, "saved": 450}
    assert h["medicines"] == 3


def test_scan_fresh_save_flow(client):
    r = upload(client, "banana.jpg")
    assert r.status_code == 201
    s = r.json["scan"]
    assert (s["food"], s["status"], s["confidence"]) == ("banana", "fresh", 94)
    assert len(s["advice"]) == 4 and s["heatmap"]
    assert client.get(s["heatmap"]).status_code == 200
    item = client.post(f"/api/scans/{s['id']}/save").json["item"]
    assert item["food"] == "banana"


def test_scan_spoiled_and_unrecognised(client):
    s = upload(client, "banana-spoiled.jpg").json["scan"]
    assert s["status"] == "spoiled"
    assert client.post(f"/api/scans/{s['id']}/save").status_code == 400
    assert client.post(f"/api/scans/{s['id']}/compost").status_code == 200
    assert upload(client, "med-paracetamol.jpg").status_code == 422


def test_interactions(client):
    chk = lambda m: client.post("/api/interactions/check", json={"food": "banana", "medicine": m}).json["result"]["state"]
    assert chk("Spironolactone") == "interaction"
    assert chk("Paracetamol") == "none"
    assert chk("Xyzomed") == "unknown"
    assert client.post("/api/interactions/check", json={"food": "spinach", "medicine": "warfarin"}).json["result"]["state"] == "interaction"


def test_food_lifecycle_and_reports(client):
    items = client.get("/api/foods").json["items"]
    tomato = next(i for i in items if i["food"] == "tomato")
    assert client.get(f"/api/foods/{tomato['id']}").json["item"]["history"]
    client.post(f"/api/foods/{tomato['id']}/eaten")
    assert client.get("/api/home").json["stats"]["saved"] == 450 + 60
    rep = client.get("/api/reports?period=month").json
    assert rep["best_streak"] == 9 and len(rep["bars"]) == 4
    assert len(client.get("/api/reports?period=week").json["bars"]) == 7


def test_medicines_crud_and_settings(client):
    m = client.post("/api/medicines", json={"name": "Warfarin", "dose": "5 mg"}).json["medicine"]
    assert client.patch(f"/api/medicines/{m['id']}", json={"schedule": "Once a day"}).json["medicine"]["schedule"] == "Once a day"
    assert client.delete(f"/api/medicines/{m['id']}").status_code == 200
    u = client.patch("/api/profile", json={"settings": {"theme": "dark", "brand": "berry", "text_size": "large"}}).json["user"]
    assert u["settings"]["theme"] == "dark" and u["settings"]["brand"] == "berry"
    assert client.patch("/api/profile", json={"settings": {"brand": "neon"}}).status_code == 400


def test_reminder_actions(client):
    today = client.get("/api/reminders").json["today"]
    assert len(today) >= 3
    r = today[0]
    assert client.post(f"/api/reminders/{r['id']}/snooze").status_code == 200
    assert all(x["id"] != r["id"] for x in client.get("/api/reminders").json["today"])
