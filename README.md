# Fruvanta AI: AI-Based Food Management System

Scan a fruit or vegetable, and Fruvanta AI tells you whether it is **fresh, use soon or spoiled**. It then:

- tells you how to store it
- reminds you before it goes bad
- suggests recipes that use it up
- shows which foods are rich in a given nutrient
- warns about food–medicine mix-ups

| Folder | What it is |
|---|---|
| `web/` | Next.js 16 (App Router) + TypeScript + Tailwind 4, lucide-react, Motion. Responsive UI from the Figma file. |
| `backend/` | Flask 3 + SQLAlchemy REST API. Uses PostgreSQL (Neon in production) through `DATABASE_URL`, or a SQLite file when it is not set. |
| `render.yaml` | Render Blueprint for the API. |
| `docker-compose.yml` | Runs the whole system (PostgreSQL + API + web) on one machine. |

## Run locally

```bash
# 1) API (Python 3.12)
cd backend
python3.12 -m venv .venv && .venv/bin/pip install -r requirements-dev.txt
cp .env.example .env              # optional: add keys
.venv/bin/python wsgi.py          # http://127.0.0.1:5001/api/health

# 2) Web (Node 20+)
cd web
npm install
npm run dev                       # http://localhost:3000
```

Demo login: **diya@mail.com / fruvanta123**. The demo family has 8 foods, 3 medicines, reminders and 4 weeks of history. To skip it, set `SEED_DEMO=false`.

Checks:

```bash
cd web && npm run lint && npx tsc --noEmit && npm run build
cd backend && .venv/bin/python -m pytest -q
```

## AI providers and keys

A scan finds **every** fruit and vegetable in the photo and rates each one fresh / eat soon / spoiled.
Each AI step has a fallback, so scanning keeps working when a service is down or out of credits:

| Order | What | Env vars (backend) |
|---|---|---|
| 1 | **Gemini vision** finds each item (with a box) and rates it. Tries `GEMINI_MODEL`, then each of `GEMINI_FALLBACK_MODELS`. | `GEMINI_API_KEY` |
| 2 | **Secondary vision model** if every Gemini model fails: any OpenAI-compatible chat API. Default is Hugging Face Inference Providers with `HF_TOKEN` (this needs HF credits). | `VISION_FALLBACK_URL`, `VISION_FALLBACK_KEY`, `VISION_FALLBACK_MODEL` |
| + | **Hugging Face freshness model** ([hafeezaismail/fruit-freshness-convnext](https://huggingface.co/hafeezaismail/fruit-freshness-convnext), converted to ONNX in `backend/models/`). It gives a second opinion on each item and needs no key or credits. | `ONNX_MODEL_PATH` (`off` disables it) |
| 3 | **No online AI answers:** a Hugging Face detector ([kenantabak/yolo26s-retail-produce-detection-22class-tr](https://huggingface.co/kenantabak/yolo26s-retail-produce-detection-22class-tr), `backend/models/detector.onnx`) runs on our own server, finds every item, and the freshness model rates each one. It needs no key, but it knows fewer foods (no tomato, mango, carrot, spinach or guava). | `DETECTOR_MODEL_PATH` (`off` disables it) |
| 3b | If the detector finds nothing it knows, the freshness model checks the whole photo as one item. | — |
| 4 | Demo mode recognises only the bundled sample photos. | — |

A service that answers "out of credits", "rate limited" or "overloaded" is skipped for a few minutes.

Other keys:

| Env var | Used for |
|---|---|
| `GEMINI_API_KEY` | Also used for "New ideas from AI" recipes and reading medicine names from photos. Both use the same fallback chain. |
| `GOOGLE_CLIENT_ID` | "Continue with Google". The button stays hidden until this is set. |
| `MODEL_PATH`, `MODEL_LABELS` | Your own trained Keras model with Grad-CAM. If set, it takes priority. |
| `SECRET_KEY` | Session cookies. **Set this in production.** |
| `DATABASE_URL` | e.g. `postgresql://user:pass@host/fruvanta?sslmode=require` (the Neon connection string). Without it, data goes to a SQLite file. |

The food–medicine check is a **rule-based** table, summarised from MedlinePlus and FDA pages. Examples:

- grapefruit with statins, felodipine or nifedipine
- spinach with warfarin
- potassium-rich foods with spironolactone or ACE inhibitors
- fruit juice with fexofenadine

It is general information, not medical advice.

## Deploy

**API on Render:**

1. Push this repo to GitHub.
2. In Render, choose **New → Blueprint** and pick the repo. Render reads `render.yaml`.
3. Fill in `HF_TOKEN`, `HF_MODEL_ID` and `GEMINI_API_KEY` when Render asks.

The free plan has no persistent disk. The SQLite data and uploads reset on every deploy; the demo data comes back automatically. For lasting data, set `DATABASE_URL` to a PostgreSQL database; the live app uses Neon.

**Web on Vercel:**

1. Choose **Add New → Project** and import the repo.
2. Set **Root Directory** to `web`.
3. Set the env var `BACKEND_URL=https://<your-render-service>.onrender.com`.

The browser only talks to `/api/*` on the Vercel domain, and Next.js forwards those calls to Render. Because of that, the session cookie stays first-party and no CORS is needed.

**Everything with Docker:**

```bash
cp backend/.env.example backend/.env
docker compose up --build
```

## Design and credits

The UI follows the Figma file *Fruvanta AI*: 24 mobile and 24 desktop frames, with design tokens as CSS variables.

- Brands: Garden, Berry and Ocean. Change them in Profile → Colour theme.
- Themes: light and dark.
- Text size: Normal and Large.

Photos come from Wikimedia Commons. See `web/public/images/CREDITS.md`.
