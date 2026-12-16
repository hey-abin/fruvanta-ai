/**
 * Content of the public /doc page (not linked from the app).
 * Written for students: input -> a few simple stages -> output, and which tool runs each stage.
 * The SETUP list at the end explains how to run the project on your own computer.
 * Keep it in step with backend/app: every number here comes from the code.
 */

export type Kind = "in" | "step" | "ai" | "store" | "out";
export type Step = { label: string; sub?: string; kind: Kind };

/** A step; `sub` holds the steps inside it (and those can have their own). */
export type Node = { t: string; sub?: Node[] };

export type Stage = {
  algo: string; // algorithm name
  kind: Kind; // "ai" = a learned model, "step" = plain code, "store" = database
  idea: string; // the idea in one line
  steps: Node[];
  by: string; // what actually runs it in Fruvanta
};

export type Module = {
  id: string;
  icon: string; // lucide icon name, mapped in page.tsx
  title: string;
  short: string;
  input: string[];
  stages: Stage[];
  output: string[];
  tools: string[]; // "we use … to do this"
  files: string[];
  tables?: string[];
};

export const OVERVIEW: Step[] = [
  { label: "You", sub: "phone or laptop", kind: "in" },
  { label: "Web app", sub: "Next.js on Vercel", kind: "step" },
  { label: "API server", sub: "Flask on Render", kind: "step" },
  { label: "Algorithms", sub: "AI models + rules", kind: "ai" },
  { label: "Database", sub: "PostgreSQL on Neon", kind: "store" },
];

export const PARTS = [
  { name: "Web app", where: "Next.js + React, on Vercel", text: "Draws the screens. Every /api/… request is passed on to the API server." },
  { name: "API server", where: "Python + Flask, on Render", text: "Checks who you are, runs the algorithms, reads and writes the database." },
  { name: "Database", where: "PostgreSQL, on Neon", text: "Six tables: users, medicines, scans, foods, food history, reminders." },
  { name: "Learned models", where: "AI", text: "A vision-language transformer (Gemini), a ConvNeXt image classifier and a YOLO object detector." },
  { name: "Checked data", where: "backup and facts", text: "USDA nutrition values, food–medicine safety rules, built-in recipes and a shelf-life table used when the AI is down." },
  { name: "openFDA", where: "US FDA, free API", text: "Official drug labels, used as the source for side effects." },
];

export const MODULES: Module[] = [
  // ---------------------------------------------------------------- 1
  {
    id: "account",
    icon: "UserRound",
    title: "Sign up and log in",
    short: "Makes your account and keeps you logged in, without ever saving your real password.",
    input: ["Name, email, password", "Optional: medicines you take"],
    stages: [
      {
        algo: "Input validation (regular expression)",
        kind: "step",
        idea: "Stop bad data before it reaches the database.",
        steps: [
          { t: "Trim spaces and make the email lower-case." },
          { t: "Match it against a pattern like name@site.com; password needs 6+ characters." },
          { t: "If the email already has an account, stop." },
        ],
        by: "Python re module in the Flask route",
      },
      {
        algo: "scrypt password hashing",
        kind: "step",
        idea: "A one-way scramble: easy to check, practically impossible to reverse.",
        steps: [
          { t: "Make a random salt, different for every user." },
          { t: "scrypt(password + salt) → a long hash. Only the hash is saved." },
          { t: "Log-in: hash the typed password the same way and compare." },
        ],
        by: "Werkzeug (Python)",
      },
      {
        algo: "Signed session cookie (HMAC)",
        kind: "store",
        idea: "Remember who you are between pages.",
        steps: [
          { t: "The cookie holds your user id plus an HMAC signature made with our secret key." },
          { t: "Each request re-checks the signature, so a changed cookie is rejected." },
        ],
        by: "Flask session",
      },
    ],
    output: ["You are logged in", "A new row in the user table"],
    tools: ["Werkzeug scrypt", "Flask signed cookies"],
    files: ["backend/app/routes/auth.py"],
    tables: ["user", "medicine"],
  },
  // ---------------------------------------------------------------- 2
  {
    id: "scan",
    icon: "ScanLine",
    title: "Food scan (the main AI agent)",
    short: "One photo → every food in it, how fresh it is, days left and how to store it.",
    input: ["A photo (JPG, PNG, WEBP, HEIC) of one item or a whole basket"],
    stages: [
      {
        algo: "Image preprocessing",
        kind: "step",
        idea: "Make every photo the same shape before the AI sees it.",
        steps: [
          { t: "Read the EXIF tag and rotate the photo upright." },
          { t: "Convert to RGB: every pixel = 3 numbers (red, green, blue), 0–255." },
          { t: "Scale down so the longest side is 1024 px." },
          { t: "Compress to JPEG, then to base64 text so it fits in a JSON request." },
        ],
        by: "Pillow (Python imaging library)",
      },
      {
        algo: "Vision-language transformer (multimodal LLM)",
        kind: "ai",
        idea: "A model that reads the image and our question together and writes the answer.",
        steps: [
          {
            t: "Image → tokens:",
            sub: [
              { t: "Cut the image into small square patches." },
              { t: "Turn each patch into a vector (a list of numbers) and add its position." },
            ],
          },
          { t: "Our instructions are split into text tokens the same way." },
          { t: "Self-attention layers: every patch and word looks at every other one to understand the scene." },
          { t: "The model writes the answer one token at a time, as JSON." },
          {
            t: "For each item the answer has:",
            sub: [
              { t: "name and a box (where it is)" },
              { t: "fresh / eat soon / spoiled, with confidence" },
              { t: "days left, judged from ripeness and spots" },
              { t: "where to store it (room, fridge, freezer) and a tip" },
            ],
          },
        ],
        by: "Google Gemini (Flash-Lite); backups in module 5",
      },
      {
        algo: "Answer validation",
        kind: "step",
        idea: "Never trust the AI blindly.",
        steps: [
          { t: "Box numbers 0–1000 → fractions of the photo." },
          { t: "Every food is kept with its own name (onion, bread, paneer…), so any food can be saved and reminded." },
          { t: "Days left kept consistent: spoiled = 0, eat soon ≤ 2, never above 30." },
        ],
        by: "Python (gemini.py)",
      },
      {
        algo: "Ensemble: second opinion from a CNN",
        kind: "ai",
        idea: "Two different models agreeing is stronger evidence.",
        steps: [
          { t: "Crop each box and run our ConvNeXt CNN on it (module 3)." },
          { t: "Agree → confidence goes up. Disagree → capped at 72 %." },
        ],
        by: "ConvNeXt-Tiny in ONNX Runtime",
      },
      {
        algo: "Annotated result image",
        kind: "step",
        idea: "Show the user what was found.",
        steps: [{ t: "Draw a numbered box on each item: green fresh, orange eat soon, red spoiled." }],
        by: "Pillow + NumPy",
      },
    ],
    output: ["Each item: name, status, confidence, days left, storage tip", "The photo with coloured boxes"],
    tools: ["Google Gemini (vision-language transformer)", "ConvNeXt-Tiny CNN as second opinion", "Pillow and NumPy"],
    files: ["backend/app/services/gemini.py", "backend/app/services/freshness.py"],
    tables: ["scan"],
  },
  // ---------------------------------------------------------------- 3
  {
    id: "freshness",
    icon: "Apple",
    title: "Freshness classifier: ConvNeXt-Tiny (CNN)",
    short: "Our own convolutional neural network: which fruit it is and how rotten it looks.",
    input: ["One photo, or one crop of a fruit from the scan"],
    stages: [
      {
        algo: "Image normalisation",
        kind: "step",
        idea: "Give the network pictures exactly like the ones it was trained on.",
        steps: [
          { t: "Resize the short side to 256 px, then cut out the centre 224 × 224 square." },
          { t: "Divide every pixel by 255 → numbers from 0 to 1." },
          { t: "Subtract the ImageNet average colour and divide by its spread." },
          { t: "Result: an array of 3 × 224 × 224 numbers." },
        ],
        by: "NumPy + Pillow",
      },
      {
        algo: "ConvNeXt-Tiny convolutional neural network",
        kind: "ai",
        idea: "Stacked filters learn edges → textures like spots and mould → whole fruits.",
        steps: [
          { t: "Patchify stem: split the image into 4 × 4 patches → a 56 × 56 grid." },
          { t: "Convolution blocks: a 7 × 7 filter slides over the grid to find patterns." },
          { t: "Every few blocks the grid halves (56 → 28 → 14 → 7) and the features get richer." },
          { t: "Global average pooling: average the final grid into one vector." },
          { t: "Softmax: 16 probabilities (fresh / rotten × 8 fruits) that add up to 1." },
        ],
        by: "ONNX Runtime on the server CPU (model shrunk to 8-bit, about 27 MB)",
      },
      {
        algo: "Rot score → status",
        kind: "step",
        idea: "Turn 16 probabilities into one food and one status.",
        steps: [
          { t: "The fruit with the highest fresh + rotten probability wins." },
          { t: "Rot score = rotten ÷ (fresh + rotten)." },
          { t: "≥ 0.60 spoiled, ≥ 0.25 eat soon, else fresh." },
        ],
        by: "Python",
      },
      {
        algo: "Occlusion heat map",
        kind: "step",
        idea: "Hide one part at a time; if the answer drops, that part mattered.",
        steps: [
          { t: "Split the image into a grid and grey out one cell per copy." },
          { t: "Run every copy and measure how much the answer drops." },
          { t: "Big drop = red, no drop = blue; blend over the photo." },
        ],
        by: "NumPy + ONNX Runtime",
      },
    ],
    output: ["Food, status, confidence", "'Where the AI looked' heat map"],
    tools: ["ConvNeXt-Tiny from Hugging Face (hafeezaismail/fruit-freshness-convnext), converted to ONNX"],
    files: ["backend/app/services/freshness.py", "backend/models/freshness.onnx"],
  },
  // ---------------------------------------------------------------- 4
  {
    id: "detector",
    icon: "Boxes",
    title: "Built-in object detector: YOLO",
    short: "Finds several fruits in one photo on our own server, when no online AI answers.",
    input: ["The scan photo, only when every online AI fails"],
    stages: [
      {
        algo: "Letterbox resize",
        kind: "step",
        idea: "Fit any photo into a 512 × 512 square without stretching it.",
        steps: [
          { t: "Scale the longest side to 512 px and pad the rest with grey." },
          { t: "Divide by 255 → numbers 0 to 1." },
        ],
        by: "Pillow + NumPy",
      },
      {
        algo: "YOLO one-stage detector (CNN)",
        kind: "ai",
        idea: "'You Only Look Once': one pass finds every box and class.",
        steps: [
          { t: "Backbone: convolution layers turn the image into feature maps at 3 sizes." },
          { t: "Neck: mixes small-detail and big-picture maps, so small and big fruits are found." },
          { t: "Head: every grid cell guesses a box + scores for 22 produce classes." },
        ],
        by: "ONNX Runtime",
      },
      {
        algo: "Non-maximum suppression (NMS)",
        kind: "step",
        idea: "Keep one box per fruit.",
        steps: [
          { t: "Drop guesses below 40 % confidence." },
          { t: "Keep the best box; remove boxes that overlap it a lot (IoU ≥ 0.5)." },
          { t: "Repeat; at most 12 items." },
        ],
        by: "NumPy",
      },
      {
        algo: "Freshness per box",
        kind: "ai",
        idea: "Each box goes through the ConvNeXt classifier (module 3).",
        steps: [
          { t: "Cross-check: the detector never learned tomatoes or carrots. If it says apple or orange but the CNN is under 30 % sure, the name is not shown." },
          { t: "Glossy, deep, even red → tomato (low confidence); anything else → 'Not sure'." },
          { t: "Days left and storage come from the shelf-life table here (these models don't give them)." },
        ],
        by: "ConvNeXt-Tiny",
      },
    ],
    output: ["Up to 12 items with boxes and status", "Note: 'quick check on our own server'"],
    tools: ["YOLO from Hugging Face (kenantabak/yolo26s-retail-produce-detection-22class-tr), ONNX"],
    files: ["backend/app/services/detector.py", "backend/models/detector.onnx"],
  },
  // ---------------------------------------------------------------- 5
  {
    id: "fallback",
    icon: "ShieldCheck",
    title: "AI backup chain",
    short: "The scan keeps working when an AI service is down or out of credits.",
    input: ["Any AI request"],
    stages: [
      {
        algo: "Ordered fallback chain",
        kind: "step",
        idea: "Try each helper in order; use the first good answer.",
        steps: [
          { t: "Gemini models in a staggered race: the next one starts after a few seconds (or at once if one fails); the first good answer wins." },
          { t: "→ another online vision AI (Hugging Face)." },
          { t: "→ our own YOLO + ConvNeXt on the server (module 4)." },
        ],
        by: "Python (gemini.py)",
      },
      {
        algo: "Circuit breaker",
        kind: "step",
        idea: "Don't keep calling a service that is failing.",
        steps: [
          { t: "'Out of credits' or 'rate limited' → skip that service for a few minutes." },
          { t: "'Overloaded' → ask once more, then move on (never paused: overload comes and goes)." },
        ],
        by: "Python",
      },
    ],
    output: ["An answer from the best service that works"],
    tools: ["Google Gemini", "Hugging Face router", "Our ONNX models"],
    files: ["backend/app/services/gemini.py", "backend/app/services/freshness.py (predict)"],
  },
  // ---------------------------------------------------------------- 6
  {
    id: "myfood",
    icon: "Refrigerator",
    title: "My Food and expiry",
    short: "Saves the good items and counts down the days each one has left.",
    input: ["A scanned item you save", "Or a food you add by hand"],
    stages: [
      {
        algo: "AI shelf-life estimate",
        kind: "ai",
        idea: "Days left come from the same Gemini answer as the scan (module 2).",
        steps: [
          { t: "Use-by date = today + days left." },
          { t: "Added by hand or no AI answer → shelf-life table (e.g. banana 3 days)." },
        ],
        by: "Gemini answer; knowledge.py table as fallback",
      },
      {
        algo: "Date arithmetic (daily status)",
        kind: "step",
        idea: "The status updates itself as days pass.",
        steps: [
          { t: "Days left = use-by date − today." },
          { t: "≤ 2 days → eat soon; past the date → spoiled." },
        ],
        by: "FoodItem in models.py",
      },
    ],
    output: ["Your food list with 'Use within N days'", "History of each item"],
    tools: ["Gemini estimate", "Python dates, saved in PostgreSQL"],
    files: ["backend/app/routes/foods.py", "backend/app/models.py"],
    tables: ["food_item", "food_event"],
  },
  // ---------------------------------------------------------------- 7
  {
    id: "reminders",
    icon: "Bell",
    title: "Reminders",
    short: "Tells you what to eat today before it goes bad.",
    input: ["All your saved foods"],
    stages: [
      {
        algo: "Idempotent daily sync",
        kind: "step",
        idea: "Running it many times a day still makes only one reminder per food.",
        steps: [
          { t: "Fresh → skip. Already reminded today or snoozed → skip." },
          { t: "Eat soon → 'use within N days'. Spoiled → 'compost it'." },
        ],
        by: "Python (sync_reminders)",
      },
      {
        algo: "State machine",
        kind: "store",
        idea: "Each reminder moves between fixed states.",
        steps: [{ t: "open → done, snoozed (24 h) or dismissed." }],
        by: "PostgreSQL",
      },
    ],
    output: ["Today's reminders", "Alert count on Home"],
    tools: ["Python + PostgreSQL"],
    files: ["backend/app/routes/foods.py"],
    tables: ["reminder"],
  },
  // ---------------------------------------------------------------- 8
  {
    id: "medicine",
    icon: "Pill",
    title: "Medicine check",
    short: "Finds the medicine from any clue, then explains side effects and which foods to avoid.",
    input: ["A photo of a box, strip or prescription", "Or a typed name, e.g. 'Dolo 650'"],
    stages: [
      {
        algo: "OCR + entity recognition (vision-language transformer)",
        kind: "ai",
        idea: "Read the text on the pack and find the active ingredient.",
        steps: [
          { t: "Reads brand, strength and maker from the image (same transformer as module 2)." },
          { t: "Maps brand → ingredient: Dolo 650 → Paracetamol → US name acetaminophen." },
        ],
        by: "Google Gemini",
      },
      {
        algo: "Information retrieval + ranking (openFDA)",
        kind: "step",
        idea: "Find the official drug label for that ingredient.",
        steps: [
          { t: "Search the US FDA label database by generic name, then brand." },
          { t: "Rank: single-ingredient labels with the most useful sections first." },
        ],
        by: "openFDA drug label API (US FDA)",
      },
      {
        algo: "Retrieval-augmented generation (RAG)",
        kind: "ai",
        idea: "The AI explains only from the real label text, not from memory.",
        steps: [
          { t: "Prompt = simple-English rules + label text + common household foods." },
          { t: "Answer: uses, side effects, danger signs, avoid / limit / OK per food." },
        ],
        by: "Google Gemini",
      },
      {
        algo: "Expert-rule override",
        kind: "step",
        idea: "Hand-checked safety rules always win over the AI.",
        steps: [{ t: "e.g. spironolactone + banana → limit (potassium). Source: FDA / MedlinePlus." }],
        by: "knowledge.py (6 rules)",
      },
      {
        algo: "Cache",
        kind: "store",
        idea: "Don't redo the same work.",
        steps: [{ t: "Answers kept 7 days per ingredient; saved medicines keep theirs in the database." }],
        by: "Python + PostgreSQL",
      },
    ],
    output: ["Ingredient and strength", "Side effects and warning signs", "Food guide: avoid / limit / OK"],
    tools: ["Google Gemini", "openFDA (US FDA)", "Hand-checked rules"],
    files: ["backend/app/services/medinfo.py", "backend/app/routes/medicines.py"],
    tables: ["medicine"],
  },
  // ---------------------------------------------------------------- 9
  {
    id: "foodmed",
    icon: "HeartPulse",
    title: "Food + medicine warning",
    short: "After every scan, says if each food is fine with your medicines.",
    input: ["Each scanned food", "Your saved medicines"],
    stages: [
      {
        algo: "Rule matching, then saved guide",
        kind: "step",
        idea: "Trusted rules first, then the medicine's saved guide from module 8.",
        steps: [
          { t: "If a rule's drug name is in your medicine name and lists this food → warning." },
          { t: "Else read the saved avoid / limit / OK for this food." },
        ],
        by: "Python (medinfo.food_notes)",
      },
      {
        algo: "Priority sort",
        kind: "step",
        idea: "The most important warning first.",
        steps: [{ t: "avoid → limit → OK." }],
        by: "Python sorted()",
      },
    ],
    output: ["e.g. 'Limit banana with Spironolactone: too much potassium'"],
    tools: ["Rules + saved Gemini / openFDA guide (no new AI call)"],
    files: ["backend/app/services/medinfo.py"],
  },
  // ---------------------------------------------------------------- 10
  {
    id: "recipes",
    icon: "ChefHat",
    title: "Recipes",
    short: "Cook first what will go bad first.",
    input: ["Your saved foods that are not spoiled"],
    stages: [
      {
        algo: "Set matching + urgency ranking",
        kind: "step",
        idea: "Recipes using your most urgent foods come first.",
        steps: [
          { t: "Have = recipe foods ∩ your foods." },
          { t: "Sort by fewest days left, then by how many of your foods it uses." },
        ],
        by: "Python, 8 built-in recipes",
      },
      {
        algo: "Generative AI (large language model)",
        kind: "ai",
        idea: "New recipe ideas from the 4 foods that expire first.",
        steps: [{ t: "Gemini writes 3 simple home recipes as JSON; if it is down, the built-in list is shown." }],
        by: "Google Gemini",
      },
    ],
    output: ["Ranked recipe list", "Up to 3 AI ideas"],
    tools: ["Python ranking", "Google Gemini"],
    files: ["backend/app/routes/content.py"],
  },
  // ---------------------------------------------------------------- 11
  {
    id: "nutrition",
    icon: "Salad",
    title: "Nutrition",
    short: "Which foods give the most iron, vitamin C, calcium, fibre, potassium or protein.",
    input: ["A nutrient you choose"],
    stages: [
      {
        algo: "Sort, normalise and threshold",
        kind: "step",
        idea: "Real USDA numbers, so no AI guessing.",
        steps: [
          { t: "Value per 100 g, sorted high → low." },
          { t: "Percent = value ÷ top value × 100." },
          { t: "Level from fixed limits: very high / high / good / a little." },
        ],
        by: "Python + USDA FoodData Central values",
      },
    ],
    output: ["Top 6 foods with level and 'you have it'"],
    tools: ["USDA nutrient values"],
    files: ["backend/app/routes/content.py"],
  },
  // ---------------------------------------------------------------- 12
  {
    id: "reports",
    icon: "ChartColumn",
    title: "Reports",
    short: "How much food you saved and wasted.",
    input: ["Foods eaten or thrown in the last 7 or 28 days"],
    stages: [
      {
        algo: "Time bucketing (histogram) + streak",
        kind: "step",
        idea: "Count per day or week.",
        steps: [
          { t: "Saved = eaten, wasted = thrown, per day or week." },
          { t: "₹ saved = price × quantity of food eaten in time." },
          { t: "Best streak = most days in a row with nothing thrown." },
        ],
        by: "Python",
      },
    ],
    output: ["Saved / wasted chart, ₹ saved, best streak"],
    tools: ["Python + PostgreSQL"],
    files: ["backend/app/routes/foods.py"],
  },
  // ---------------------------------------------------------------- 13
  {
    id: "offline",
    icon: "WifiOff",
    title: "Offline copy",
    short: "Shows your last data when there is no internet.",
    input: ["Any screen you opened before"],
    stages: [
      {
        algo: "Last-known-good cache",
        kind: "store",
        idea: "Keep the latest answer for each screen.",
        steps: [{ t: "No internet → show the saved copy with 'No internet. Showing saved info.'" }],
        by: "Browser localStorage",
      },
    ],
    output: ["The screen, even offline (scanning still needs internet)"],
    tools: ["Browser storage"],
    files: ["web/lib/api/client.ts"],
  },
];

/** Bottom of the page: set up and run Fruvanta on your own computer. */
export type SetupStep = { title: string; text: string; win?: string[]; mac?: string[]; all?: string[]; link?: { label: string; href: string } };

export const SETUP: SetupStep[] = [
  {
    title: "Install Python 3.12",
    text: "On Windows, tick “Add python.exe to PATH” in the installer. Check it in a new terminal.",
    link: { label: "python.org/downloads", href: "https://www.python.org/downloads/" },
    win: ["py -3.12 --version"],
    mac: ["python3.12 --version"],
  },
  {
    title: "Install Node.js (LTS, version 20 or newer)",
    text: "This also installs npm. Check both in a new terminal.",
    link: { label: "nodejs.org", href: "https://nodejs.org/" },
    all: ["node -v", "npm -v"],
  },
  {
    title: "Install Git",
    text: "Use the default options in the installer.",
    link: { label: "git-scm.com/downloads", href: "https://git-scm.com/downloads" },
    all: ["git --version"],
  },
  {
    title: "Install VS Code",
    text: "Then add the “Python” extension from the Extensions tab (Ctrl+Shift+X).",
    link: { label: "code.visualstudio.com", href: "https://code.visualstudio.com/" },
  },
  {
    title: "Clone the project",
    text: "The repository is private: the owner must first add your GitHub account as a collaborator (repo Settings → Collaborators), and Git will ask you to sign in. Then open a terminal in the folder where you keep projects and download the code.",
    all: ["git clone https://github.com/hey-abin/fruvanta-ai.git", "cd fruvanta-ai"],
  },
  {
    title: "Open it in VS Code",
    text: "Or use File → Open Folder and pick fruvanta-ai. Open a terminal inside VS Code with Ctrl+` (backtick).",
    all: ["code ."],
  },
  {
    title: "Set up the API server (Python)",
    text: "Make a virtual environment, install the packages and copy the settings file. Adding a GEMINI_API_KEY in backend/.env is optional; without it the app uses its backup models.",
    win: [
      "cd backend",
      "py -3.12 -m venv .venv",
      ".venv\\Scripts\\pip install -r requirements-dev.txt",
      "copy .env.example .env",
    ],
    mac: ["cd backend", "python3.12 -m venv .venv", ".venv/bin/pip install -r requirements-dev.txt", "cp .env.example .env"],
  },
  {
    title: "Run the API server",
    text: "Leave this terminal open. Check it at http://127.0.0.1:5001/api/health. With no database set, it uses a local SQLite file with demo data.",
    win: [".venv\\Scripts\\python wsgi.py"],
    mac: [".venv/bin/python wsgi.py"],
  },
  {
    title: "Set up and run the web app (Node.js)",
    text: "Open a second terminal (the + button in the VS Code terminal), then:",
    all: ["cd web", "npm install", "npm run dev"],
  },
  {
    title: "Open the app",
    text: "Go to http://localhost:3000 and log in with the demo account: diya@mail.com / fruvanta123. To stop, press Ctrl+C in each terminal.",
    link: { label: "localhost:3000", href: "http://localhost:3000" },
  },
];

export type Column = { name: string; type: string; text: string };
export type Table = { name: string; text: string; links?: string; columns: Column[] };

export const TABLES: Table[] = [
  {
    name: "user",
    text: "One row per person with an account.",
    columns: [
      { name: "id", type: "number", text: "Unique id (primary key)" },
      { name: "name", type: "text", text: "Your name" },
      { name: "email", type: "text, unique", text: "Log-in email, lower-case" },
      { name: "password_hash", type: "text", text: "scrypt hash + salt. Never the real password" },
      { name: "plan", type: "text", text: "Plan name, e.g. 'Family plan'" },
      { name: "settings", type: "JSON", text: "Theme, colour, text size, reminder time, alert switches" },
      { name: "created_at", type: "date-time", text: "When the account was made" },
    ],
  },
  {
    name: "medicine",
    text: "Medicines a user takes.",
    links: "user_id → user.id",
    columns: [
      { name: "id", type: "number", text: "Unique id" },
      { name: "user_id", type: "number", text: "Whose medicine it is" },
      { name: "name", type: "text", text: "Name as typed or read from the photo" },
      { name: "dose", type: "text", text: "e.g. 500 mg" },
      { name: "schedule", type: "text", text: "e.g. Morning" },
      { name: "photo", type: "text", text: "File name of the pack photo" },
      { name: "info", type: "JSON", text: "Saved analysis: side effects, food guide, tips, source" },
      { name: "created_at", type: "date-time", text: "When it was added" },
    ],
  },
  {
    name: "scan",
    text: "Every photo you scan and what the algorithms found.",
    links: "user_id → user.id",
    columns: [
      { name: "id", type: "number", text: "Unique id" },
      { name: "user_id", type: "number", text: "Who scanned it" },
      { name: "food", type: "text", text: "Main food key (most urgent item), empty if none" },
      { name: "status", type: "text", text: "fresh / soon / spoiled / unknown" },
      { name: "confidence", type: "number", text: "How sure, 0–100" },
      { name: "image", type: "text", text: "The photo file" },
      { name: "heatmap", type: "text", text: "The 'where the AI looked' picture" },
      { name: "provider", type: "text", text: "Who answered: gemini+model, secondary+model, detector+model, model…" },
      { name: "outcome", type: "text", text: "saved or composted (one-item scans)" },
      { name: "items", type: "JSON", text: "Every item: food, label, status, confidence, box, days left, storage tip, outcome" },
      { name: "note", type: "text", text: "A message, e.g. 'quick check on our own server'" },
      { name: "created_at", type: "date-time", text: "When it was scanned" },
    ],
  },
  {
    name: "food_item",
    text: "Foods in 'My Food'.",
    links: "user_id → user.id",
    columns: [
      { name: "id", type: "number", text: "Unique id" },
      { name: "user_id", type: "number", text: "Whose food it is" },
      { name: "food", type: "text", text: "Food key, e.g. banana" },
      { name: "quantity", type: "number", text: "How many" },
      { name: "status", type: "text", text: "Status at the time of the scan" },
      { name: "confidence", type: "number", text: "Confidence at the scan" },
      { name: "image", type: "text", text: "Photo or stock picture" },
      { name: "added_at", type: "date-time", text: "When it was saved" },
      { name: "expires_at", type: "date-time", text: "Use-by date: the AI's days-left estimate from the scan, or the shelf-life table" },
      { name: "state", type: "text", text: "active / eaten / thrown" },
      { name: "closed_at", type: "date-time", text: "When it was eaten or thrown" },
      { name: "rescued", type: "yes / no", text: "Eaten while 'use soon' → counts as money saved" },
    ],
  },
  {
    name: "food_event",
    text: "History lines for a food item.",
    links: "item_id → food_item.id",
    columns: [
      { name: "id", type: "number", text: "Unique id" },
      { name: "item_id", type: "number", text: "Which food item" },
      { name: "text", type: "text", text: "e.g. 'First scan · 94% sure', 'Composted'" },
      { name: "status", type: "text", text: "Status at that moment" },
      { name: "created_at", type: "date-time", text: "When it happened" },
    ],
  },
  {
    name: "reminder",
    text: "Daily nudges about food.",
    links: "user_id → user.id, item_id → food_item.id",
    columns: [
      { name: "id", type: "number", text: "Unique id" },
      { name: "user_id", type: "number", text: "Who gets it" },
      { name: "item_id", type: "number", text: "Which food (can be empty)" },
      { name: "kind", type: "text", text: "soon / spoiled / info" },
      { name: "text", type: "text", text: "The message" },
      { name: "state", type: "text", text: "open / done / snoozed / dismissed" },
      { name: "snooze_until", type: "date-time", text: "Hidden until this time" },
      { name: "created_at", type: "date-time", text: "When it was made" },
    ],
  },
];

export const NOT_IN_DB = [
  { name: "Photos", text: "JPG files in the server's uploads folder. The tables keep only the file name." },
  { name: "Foods, recipes, nutrition, medicine rules", text: "Fixed lists in backend/app/knowledge.py, checked by hand." },
  { name: "AI models", text: "ONNX files in backend/models: freshness (28 MB) and the detector." },
  { name: "Medicine answers", text: "Also kept in server memory for 7 days per ingredient." },
];

export const GLOSSARY = [
  { word: "Algorithm", text: "A fixed list of steps that turns an input into an output." },
  { word: "Neural network", text: "Layers of simple maths whose numbers (weights) were learned from examples." },
  { word: "CNN", text: "Convolutional neural network: small filters slide over an image to find edges, spots and shapes." },
  { word: "Transformer", text: "A network where every piece (patch or word) looks at every other piece (attention)." },
  { word: "Patch / token", text: "A small square of the image, or a piece of a word, that the model works with." },
  { word: "Softmax", text: "Turns scores into probabilities that add up to 1." },
  { word: "IoU", text: "How much two boxes overlap: shared area ÷ total area." },
  { word: "RAG", text: "Retrieval-augmented generation: give the AI real documents and let it answer only from them." },
  { word: "Confidence", text: "How sure the system is, from 0 to 100 %." },
  { word: "Hash", text: "A one-way scramble: you can check a password with it but not get it back." },
  { word: "ONNX", text: "A file format that runs a trained model fast, without the training tools." },
  { word: "LLM", text: "Large language model: a big transformer trained on lots of text (and images)." },
  { word: "Cache", text: "A saved copy, so the same work is not done twice." },
];
