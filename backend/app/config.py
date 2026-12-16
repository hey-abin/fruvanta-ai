import os
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")


def database_url(url: str) -> str:
    """Accept the URLs hosting dashboards hand out (postgres://, mysql://) and pick our drivers."""
    for prefix, driver in (("postgres://", "postgresql+psycopg://"), ("postgresql://", "postgresql+psycopg://"),
                           ("mysql://", "mysql+pymysql://")):
        if url.startswith(prefix):
            return driver + url[len(prefix):]
    return url


def env(name, default=""):
    """Like os.getenv, but an empty value (e.g. `DATABASE_URL=` in .env) means "use the default"."""
    return os.getenv(name) or default


class Config:
    SECRET_KEY = env("SECRET_KEY", "dev-only-change-me")
    SQLALCHEMY_DATABASE_URI = database_url(env("DATABASE_URL", f"sqlite:///{BASE_DIR / 'instance' / 'fruvanta.db'}"))
    SQLALCHEMY_ENGINE_OPTIONS = {"pool_pre_ping": True}
    UPLOAD_DIR = Path(env("UPLOAD_DIR", BASE_DIR / "uploads"))
    MAX_CONTENT_LENGTH = 15 * 1024 * 1024  # 15 MB per request

    SESSION_COOKIE_HTTPONLY = True
    SESSION_COOKIE_SAMESITE = "Lax"
    SESSION_COOKIE_SECURE = env("COOKIE_SECURE", "false").lower() == "true"

    # AI providers (all optional; the app falls back to a labelled demo mode)
    MODEL_PATH = env("MODEL_PATH", "")          # local Keras model (.keras / .h5)
    MODEL_LABELS = env("MODEL_LABELS", "")      # comma-separated class names, e.g. banana_fresh,banana_spoiled
    ONNX_MODEL_PATH = env("ONNX_MODEL_PATH", "")  # default: backend/models/freshness.onnx
    DETECTOR_MODEL_PATH = env("DETECTOR_MODEL_PATH", "")  # default: backend/models/detector.onnx
    HF_TOKEN = env("HF_TOKEN", "")
    HF_MODEL_ID = env("HF_MODEL_ID", "")
    GEMINI_API_KEY = env("GEMINI_API_KEY", "")
    GEMINI_MODEL = env("GEMINI_MODEL", "gemini-3.5-flash-lite")
    GEMINI_FALLBACK_MODELS = env("GEMINI_FALLBACK_MODELS", "gemini-3.1-flash-lite,gemini-3.5-flash")
    # always tried after the list above, so an older GEMINI_FALLBACK_MODELS on the server still gets them
    GEMINI_EXTRA_MODELS = env("GEMINI_EXTRA_MODELS", "gemini-3.1-flash-lite,gemini-flash-lite-latest,gemini-flash-latest")
    GEMINI_DEADLINE_S = env("GEMINI_DEADLINE_S", "38")
    # secondary AI when Gemini is out of credits or down: any OpenAI-compatible chat API with vision
    VISION_FALLBACK_URL = env("VISION_FALLBACK_URL", "https://router.huggingface.co/v1/chat/completions")
    VISION_FALLBACK_KEY = env("VISION_FALLBACK_KEY", "")   # default: HF_TOKEN
    VISION_FALLBACK_MODEL = env("VISION_FALLBACK_MODEL", "Qwen/Qwen3-VL-8B-Instruct")
    OPENFDA_API_KEY = env("OPENFDA_API_KEY", "")  # optional: raises openFDA's daily limit
    GOOGLE_CLIENT_ID = env("GOOGLE_CLIENT_ID", "")

    SEED_DEMO = env("SEED_DEMO", "true").lower() == "true"
