import os
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")


class Config:
    SECRET_KEY = os.getenv("SECRET_KEY", "dev-only-change-me")
    SQLALCHEMY_DATABASE_URI = os.getenv("DATABASE_URL", f"sqlite:///{BASE_DIR / 'instance' / 'fruvanta.db'}")
    SQLALCHEMY_ENGINE_OPTIONS = {"pool_pre_ping": True}
    UPLOAD_DIR = Path(os.getenv("UPLOAD_DIR", BASE_DIR / "uploads"))
    MAX_CONTENT_LENGTH = 15 * 1024 * 1024  # 15 MB per request

    SESSION_COOKIE_HTTPONLY = True
    SESSION_COOKIE_SAMESITE = "Lax"
    SESSION_COOKIE_SECURE = os.getenv("COOKIE_SECURE", "false").lower() == "true"

    # AI providers (all optional; the app falls back to a labelled demo mode)
    MODEL_PATH = os.getenv("MODEL_PATH", "")          # local Keras model (.keras / .h5)
    MODEL_LABELS = os.getenv("MODEL_LABELS", "")      # comma-separated class names, e.g. banana_fresh,banana_spoiled
    HF_TOKEN = os.getenv("HF_TOKEN", "")
    HF_MODEL_ID = os.getenv("HF_MODEL_ID", "")
    GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "")
    GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-2.5-flash")

    SEED_DEMO = os.getenv("SEED_DEMO", "true").lower() == "true"
