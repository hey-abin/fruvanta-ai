import io
from pathlib import Path

import pytest
from PIL import Image

from app import create_app

IMAGES = Path(__file__).resolve().parents[2] / "web" / "public" / "images"


@pytest.fixture()
def client(tmp_path):
    app = create_app({"SQLALCHEMY_DATABASE_URI": f"sqlite:///{tmp_path/'t.db'}", "UPLOAD_DIR": tmp_path / "up",
                      "TESTING": True, "HF_TOKEN": "", "MODEL_PATH": "", "GEMINI_API_KEY": "",
                      "ONNX_MODEL_PATH": "off", "VISION_FALLBACK_KEY": ""})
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


def test_common_brands(client, monkeypatch):
    """Dolo 650, Crocin, Zee Cold... are suggested and checked like what is inside them."""
    sug = lambda q: client.get(f"/api/medicines/suggest?q={q}").json["suggestions"]
    assert "Dolo 650" in sug("dolo") and "Crocin" in sug("croc") and "Zee Cold" in sug("zee")
    chk = lambda f, m: client.post("/api/interactions/check", json={"food": f, "medicine": m}).json["result"]
    assert chk("banana", "Dolo 650")["state"] == "none"
    assert chk("banana", "Dolo-650 tablet")["state"] == "none"
    assert chk("banana", "Combiflam")["state"] == "none"
    assert chk("orange", "Allegra 120")["state"] == "interaction"  # fexofenadine rule, via the brand
    assert chk("banana", "Telma 40")["state"] == "interaction"
    assert chk("papaya", "Crocin")["state"] == "none"  # any scanned food, not only our 9

    # a brand we do not list goes to the AI reader (with the official label)
    from app.services import medinfo
    client.application.config["GEMINI_API_KEY"] = "test"
    info = {"generic": "Montelukast + Levocetirizine", "explained_by_ai": True, "other_foods": [],
            "foods": {"banana": {"verdict": "limit", "why": "Example reason.", "source": "ai"}}}
    monkeypatch.setattr(medinfo, "analyse", lambda cfg, img=None, text="": info)
    r = chk("banana", "Montair LC")
    assert r["state"] == "interaction" and r["effect"] == "Example reason."
    monkeypatch.setattr(medinfo, "analyse", lambda cfg, img=None, text="": (_ for _ in ()).throw(ValueError("not_found")))
    assert chk("banana", "Xyzomed")["state"] == "unknown"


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


def test_google_sign_in(tmp_path, monkeypatch):
    from app.routes import auth

    app = create_app({"SQLALCHEMY_DATABASE_URI": f"sqlite:///{tmp_path/'g.db'}", "UPLOAD_DIR": tmp_path / "up",
                      "TESTING": True, "SEED_DEMO": False, "GOOGLE_CLIENT_ID": "cid.apps.googleusercontent.com"})
    c = app.test_client()
    assert c.get("/api/health").get_json()["google_client_id"] == "cid.apps.googleusercontent.com"

    class Resp:
        def __init__(self, code, body):
            self.status_code, self._b = code, body

        def json(self):
            return self._b

    claims = {"aud": "cid.apps.googleusercontent.com", "iss": "https://accounts.google.com",
              "email": "Ravi@Example.com", "email_verified": "true", "name": "Ravi K"}
    monkeypatch.setattr(auth.requests, "get", lambda *a, **k: Resp(200, claims))
    r = c.post("/api/auth/google", json={"credential": "tok"})
    assert r.status_code == 201 and r.get_json()["user"]["email"] == "ravi@example.com"
    assert c.get("/api/auth/me").status_code == 200
    assert c.post("/api/auth/google", json={"credential": "tok"}).status_code == 200  # same user logs in again

    monkeypatch.setattr(auth.requests, "get", lambda *a, **k: Resp(200, {**claims, "aud": "someone-else"}))
    assert c.post("/api/auth/google", json={"credential": "tok"}).status_code == 401
    monkeypatch.setattr(auth.requests, "get", lambda *a, **k: Resp(400, {"error": "invalid_token"}))
    assert c.post("/api/auth/google", json={"credential": "bad"}).status_code == 401


def test_google_hidden_when_not_configured(tmp_path):
    app = create_app({"SQLALCHEMY_DATABASE_URI": f"sqlite:///{tmp_path/'h.db'}", "SEED_DEMO": False, "GOOGLE_CLIENT_ID": ""})
    c = app.test_client()
    assert c.get("/api/health").get_json()["google_client_id"] is None
    assert c.post("/api/auth/google", json={"credential": "x"}).status_code == 501


def test_multi_item_scan(client, monkeypatch):
    from app.services import gemini

    found = {"is_food": True, "source": "gemini", "items": [
        {"food": "banana", "label": "banana", "status": "fresh", "confidence": 92, "box": (0.05, 0.1, 0.3, 0.6)},
        {"food": "apple", "label": "apple", "status": "spoiled", "confidence": 88, "box": (0.4, 0.1, 0.6, 0.5)},
        {"food": None, "label": "potato", "status": "fresh", "confidence": 80, "box": (0.7, 0.1, 0.95, 0.5)},
        {"food": "orange", "label": "orange", "status": "soon", "confidence": 75, "box": (0.4, 0.6, 0.6, 0.9)},
    ]}
    monkeypatch.setattr(gemini, "detect_foods", lambda *a, **k: found)
    r = upload(client, "basket.jpg")
    assert r.status_code == 201
    scan = r.get_json()["scan"]
    assert scan["name"] == "4 items" and scan["status"] == "spoiled" and scan["provider"] == "gemini"
    names = [(it["name"], it["status"], it["tracked"]) for it in scan["items"]]
    assert ("potato", "fresh", False) in names and len(names) == 4
    assert scan["heatmap"]
    sid = scan["id"]
    spoiled = next(it["index"] for it in scan["items"] if it["status"] == "spoiled")
    potato = next(it["index"] for it in scan["items"] if not it["tracked"])
    assert client.post(f"/api/scans/{sid}/save", json={"item": spoiled}).status_code == 400
    assert client.post(f"/api/scans/{sid}/save", json={"item": potato}).status_code == 400
    r = client.post(f"/api/scans/{sid}/save", json={"all": True})
    assert r.status_code == 200 and r.get_json()["count"] == 2
    assert client.post(f"/api/scans/{sid}/compost", json={"all": True}).get_json()["count"] == 1
    scan = client.get(f"/api/scans/{sid}").get_json()["scan"]
    assert scan["outcome"] == "saved" and all(it["outcome"] for it in scan["items"] if it["tracked"])



def test_any_produce_can_be_scanned_and_saved(client, monkeypatch):
    """Produce outside our 9 foods (an onion) must not end in "not recognised": it is shown, saved and reminded."""
    from app.services import gemini

    found = {"is_food": True, "source": "gemini", "items": [
        {"food": "onion", "label": "Red onion", "status": "fresh", "confidence": 95, "box": (0.1, 0.1, 0.9, 0.9),
         "days_left": 2, "storage": {"place": "room", "tip": "Keep in a dry, airy basket away from potatoes."}}]}
    monkeypatch.setattr(gemini, "detect_foods", lambda *a, **k: found)
    r = upload(client, "apple.jpg")
    assert r.status_code == 201
    scan = r.get_json()["scan"]
    item = scan["items"][0]
    assert scan["name"] == "Onion" and item["tracked"] and item["name"] == "Onion"
    assert item["advice"][0]["text"].startswith("Keep in a dry")  # the AI's own storage tip
    assert client.post(f"/api/scans/{scan['id']}/save", json={"item": 0}).status_code == 200
    foods = client.get("/api/foods").get_json()
    onion = next(f for f in foods["items"] if f["food"] == "onion")
    assert onion["name"] == "Onion" and onion["days_left"] == 2 and onion["status"] == "soon"
    assert client.get(f"/api/foods/{onion['id']}").status_code == 200
    assert any("Onion" in r["text"] for r in client.get("/api/reminders").get_json()["today"])
    r = client.post("/api/foods", json={"food": "Paneer", "quantity": 1})  # any food can be added by hand
    assert r.status_code == 201 and r.get_json()["item"]["name"] == "Paneer"
    assert client.get("/api/reports").status_code == 200 and client.get("/api/home").status_code == 200

def test_not_food_from_ai(client, monkeypatch):
    from app.services import gemini

    monkeypatch.setattr(gemini, "detect_foods", lambda *a, **k: {"is_food": False, "items": [], "source": "gemini"})
    assert upload(client, "med-paracetamol.jpg").status_code == 422


def test_ai_fallback_chain(monkeypatch):
    """Gemini models are tried in order, then the secondary model; failing providers are paused."""
    from app.services import gemini

    gemini._down.clear()
    calls = []

    class Resp:
        def __init__(self, code, body):
            self.status_code, self._b = code, body

        def json(self):
            return self._b

    def fake_post(url, **kw):
        calls.append(url)
        if "generativelanguage" in url:
            return Resp(429 if "lite" in url else 503, {})
        return Resp(200, {"choices": [{"message": {"content": "```json\n{\"ok\": true}\n```"}}]})

    monkeypatch.setattr(gemini.requests, "post", fake_post)
    cfg = {"GEMINI_API_KEY": "k", "GEMINI_MODEL": "gemini-3.5-flash-lite", "GEMINI_FALLBACK_MODELS": "gemini-3.5-flash",
           "HF_TOKEN": "hf"}
    assert gemini._call(cfg, [{"text": "hi"}], with_source=True) == ({"ok": True}, "secondary")
    assert len(calls) == 4  # lite: no quota; flash: busy, asked once more; then the secondary model
    calls.clear()
    assert gemini._call(cfg, [{"text": "hi"}]) == {"ok": True}
    # the model without quota is paused; the busy one is not (overload comes and goes), so it is asked again
    assert sum("lite" in c for c in calls) == 0 and sum("3.5-flash:" in c for c in calls) == 2
    gemini._down.clear()


def test_gemini_race_skips_busy_model(monkeypatch):
    """One Gemini model overloaded (503) must not send the scan to the built-in check: another model answers."""
    from app.services import gemini

    gemini._down.clear()

    class Resp:
        def __init__(self, code, body):
            self.status_code, self._b = code, body

        def json(self):
            return self._b

    ok = {"candidates": [{"content": {"parts": [{"text": '{"items": []}'}]}}]}
    monkeypatch.setattr(gemini.requests, "post", lambda url, **kw: Resp(503, {}) if "3.5-flash-lite" in url else Resp(200, ok))
    cfg = {"GEMINI_API_KEY": "k", "GEMINI_MODEL": "gemini-3.5-flash-lite", "GEMINI_FALLBACK_MODELS": "gemini-3.1-flash-lite"}
    data, source = gemini._call(cfg, [{"text": "hi"}], with_source=True)
    assert data == {"items": []} and source == "gemini"
    assert not gemini._down  # nothing paused


def test_model_only_when_ai_down(tmp_path, monkeypatch):
    from app.services import freshness, gemini

    if not freshness.onnx_available({}):
        pytest.skip("models/freshness.onnx not present")
    monkeypatch.setattr(gemini, "detect_foods", lambda *a, **k: None)
    with open(IMAGES / "apple.jpg", "rb") as f:
        img = Image.open(f).convert("RGB")
    r = freshness.predict(img, {"GEMINI_API_KEY": "x", "DETECTOR_MODEL_PATH": "off"})
    assert r["provider"] == "model" and r["items"][0]["food"] == "apple" and r["note"]


def test_offline_multi_item_when_all_ai_down(monkeypatch):
    """No Gemini, no secondary: the Hugging Face detector + freshness model still find several items."""
    from app.services import detector, freshness, gemini

    if not (freshness.onnx_available({}) and detector.available({})):
        pytest.skip("models/*.onnx not present")
    monkeypatch.setattr(gemini, "detect_foods", lambda *a, **k: None)
    img = Image.open(IMAGES / "basket.jpg").convert("RGB")
    r = freshness.predict(img, {"GEMINI_API_KEY": "x"})
    assert r["provider"] == "detector+model" and r["note"]
    assert len(r["items"]) >= 3 and any(it["food"] == "apple" for it in r["items"])
    assert all(it["box"] for it in r["items"])



def test_built_in_check_does_not_call_tomatoes_apples(monkeypatch):
    """The detector has no tomato class and says "apple"; the freshness model's cross-check must catch it."""
    from app.services import detector, freshness, gemini

    if not (freshness.onnx_available({}) and detector.available({})):
        pytest.skip("models/*.onnx not present")
    monkeypatch.setattr(gemini, "detect_foods", lambda *a, **k: None)
    for name, want, wrong in (("tomato.jpg", "tomato", "apple"), ("apple.jpg", "apple", "tomato")):
        img = Image.open(IMAGES / name).convert("RGB")
        foods = [it["food"] for it in freshness.predict(img, {"GEMINI_API_KEY": "x"})["items"]]
        assert want in foods and wrong not in foods, (name, foods)
    with pytest.raises(freshness.NotRecognised):  # a carrot is not shown as "orange"
        freshness.predict(Image.open(IMAGES / "carrot.jpg").convert("RGB"), {"GEMINI_API_KEY": "x"})


FAKE_INFO = None


def _fake_analyse(cfg, img=None, text=""):
    from app.services import medinfo

    if "zzz" in (text or ""):
        raise ValueError("not_found")
    ex = {"what_for": "Lowers swelling.", "common_side_effects": ["Dizziness"], "serious_side_effects": ["Fainting"],
          "foods": {"banana": {"verdict": "ok", "why": ""}, "apple": {"verdict": "ok", "why": ""}},
          "other_foods": [{"name": "salt substitutes", "verdict": "avoid", "why": "Extra potassium."}], "tips": []}
    info = medinfo.build_info("Spironolactone", None, ex)
    info.update(brand="Aldactone", strength="25 mg", form="tablet", clues=["ALDACTONE 25"], confidence=95)
    return info


def test_medicine_analyse_and_scan_warnings(client, monkeypatch):
    from app.services import gemini, medinfo

    monkeypatch.setattr(medinfo, "analyse", _fake_analyse)
    r = client.post("/api/medicines/analyse", json={"name": "Aldactone"})
    assert r.status_code == 200
    a = r.get_json()["analysis"]
    # the hand-checked potassium rule overrides the AI's "ok" for banana
    assert a["foods"]["banana"]["verdict"] == "limit" and "potassium" in a["foods"]["banana"]["why"]
    assert a["foods"]["apple"]["verdict"] == "ok" and a["generic"] == "Spironolactone"
    assert client.post("/api/medicines/analyse", json={"name": "zzz"}).status_code == 422

    r = client.post("/api/medicines", json={"name": "Spironolactone", "dose": "25 mg", "info": a})
    mid = r.get_json()["medicine"]["id"]
    assert client.get(f"/api/medicines/{mid}/info").get_json()["medicine"]["info"]["what_for"] == "Lowers swelling."

    found = {"is_food": True, "source": "gemini", "items": [
        {"food": "banana", "label": "banana", "status": "fresh", "confidence": 92, "box": (0.05, 0.1, 0.3, 0.6)},
        {"food": "apple", "label": "apple", "status": "fresh", "confidence": 90, "box": (0.5, 0.1, 0.8, 0.6)}]}
    monkeypatch.setattr(gemini, "detect_foods", lambda *a, **k: found)
    scan = upload(client, "basket.jpg").get_json()["scan"]
    notes = {it["food"]: it["medicine_notes"] for it in scan["items"]}
    banana = [n for n in notes["banana"] if n["medicine"] == "Spironolactone"]
    apple = [n for n in notes["apple"] if n["medicine"] == "Spironolactone"]
    assert banana and banana[0]["verdict"] == "limit"
    assert apple and apple[0]["verdict"] == "ok"

    chk = client.post("/api/interactions/check", json={"food": "banana", "medicine": "Spironolactone"}).get_json()
    assert chk["result"]["state"] == "interaction"


def test_fda_label_prefers_single_ingredient(monkeypatch):
    from app.services import medinfo

    combo = {"openfda": {"generic_name": ["SITAGLIPTIN AND METFORMIN"], "brand_name": ["X"]}, "set_id": "a",
             "adverse_reactions": ["lots"], "warnings": ["w"], "drug_interactions": ["d"]}
    single = {"openfda": {"generic_name": ["METFORMIN HYDROCHLORIDE"], "brand_name": ["Glucophage"]}, "set_id": "b",
              "adverse_reactions": ["Diarrhea, nausea."]}
    monkeypatch.setattr(medinfo, "_fda_search", lambda cfg, field, name: [combo, single])
    lab = medinfo.fda_label({}, ["metformin"])
    assert lab["set_id"] == "b" and "dailymed" in lab["url"]


def test_ai_expiry_and_storage_from_scan(client, monkeypatch):
    """Expiry and Storage agents use Gemini's per-item answer; the shelf table is only the fallback."""
    from app.services import gemini

    assert gemini._days_left("6", "fresh") == 6 and gemini._days_left(9, "soon") == 2
    assert gemini._days_left(4, "spoiled") == 0 and gemini._days_left("?", "fresh") is None
    assert gemini._storage({"place": "fridge", "tip": "Keep it dry."}) == {"place": "fridge", "tip": "Keep it dry."}
    assert gemini._storage({"place": "cupboard", "tip": "x"}) is None

    found = {"is_food": True, "source": "gemini", "items": [
        {"food": "banana", "label": "banana", "status": "fresh", "confidence": 90, "box": None,
         "days_left": 1, "storage": {"place": "room", "tip": "Hang the bunch away from other fruit."}},
        {"food": "apple", "label": "apple", "status": "fresh", "confidence": 90, "box": (0.5, 0.1, 0.9, 0.5),
         "days_left": None, "storage": None},
    ]}
    monkeypatch.setattr(gemini, "detect_foods", lambda *a, **k: found)
    scan = upload(client, "basket.jpg").get_json()["scan"]
    banana = next(it for it in scan["items"] if it["food"] == "banana")
    apple = next(it for it in scan["items"] if it["food"] == "apple")
    store = next(a for a in banana["advice"] if a["kind"] == "storage")
    assert store["text"] == "Hang the bunch away from other fruit." and store["title"] == "Keep at room temperature"
    assert next(a for a in banana["advice"] if a["kind"] == "expiry")["title"] == "Use within 1 day"
    assert next(a for a in apple["advice"] if a["kind"] == "expiry")["title"] == "Use within 6 days"  # table fallback
    client.post(f"/api/scans/{scan['id']}/save", json={"all": True})
    left = {it["food"]: it["days_left"] for it in client.get("/api/foods").json["items"]}
    assert left["banana"] == 1 and left["apple"] == 6


def test_people_animals_and_objects_are_not_food(client, monkeypatch, tmp_path):
    """A photo of a person, pet, flower or object must never come back as a fruit."""
    from app import create_app
    from app.services import freshness, gemini

    # 1. Gemini: items in a non-food photo are dropped unless the AI is really sure (a banana held in a hand)
    answer = {"photo": "animal", "items": [{"label": "banana", "food": "banana", "status": "fresh", "confidence": 55}]}
    monkeypatch.setattr(gemini, "_call", lambda *a, **k: (answer, "gemini"))
    assert gemini.detect_foods({}, Image.new("RGB", (40, 40)), ["banana"])["is_food"] is False
    answer = {"photo": "person", "items": [{"label": "banana", "food": "banana", "status": "fresh", "confidence": 92}]}
    assert gemini.detect_foods({}, Image.new("RGB", (40, 40)), ["banana"])["items"][0]["food"] == "banana"

    # 2. no AI at all: an unknown photo is not guessed from its colours
    with pytest.raises(freshness.NotRecognised):
        freshness.demo_predict(Image.effect_noise((200, 200), 90).convert("RGB"))

    # 3. Gemini down: the built-in models must both agree, so random colours / shapes are rejected
    monkeypatch.setattr(gemini, "detect_foods", lambda *a, **k: None)
    app = create_app({"SQLALCHEMY_DATABASE_URI": "sqlite://", "UPLOAD_DIR": tmp_path / "u", "SEED_DEMO": False})
    if not freshness.onnx_available(app.config):
        pytest.skip("built-in models not present")
    rng = __import__("numpy").random.default_rng(1)
    for _ in range(5):
        img = Image.fromarray(rng.integers(0, 255, (240, 240, 3), dtype="uint8")).resize((480, 480))
        with pytest.raises(freshness.NotRecognised):
            freshness.predict(img, app.config)
    r = freshness.predict(Image.open(IMAGES / "apple.jpg").convert("RGB"), app.config)  # real fruit still works
    assert r["items"][0]["food"] == "apple"
