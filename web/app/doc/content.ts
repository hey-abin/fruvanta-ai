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
        algo: "Check the details",
        kind: "step",
        idea: "Stop bad data before it reaches the database.",
        steps: [
          { t: "The email must look like name@site.com, and the password needs at least 6 characters." },
          { t: "If the email already has an account, say so." },
        ],
        by: "Flask route in Python",
      },
      {
        algo: "Password hashing (scrypt)",
        kind: "step",
        idea: "Save a one-way scramble of the password, never the password itself.",
        steps: [
          { t: "Mix the password with a random salt and scramble it with scrypt." },
          { t: "At log-in, scramble the typed password the same way and compare." },
        ],
        by: "Werkzeug (Python)",
      },
      {
        algo: "Signed session cookie",
        kind: "store",
        idea: "Remember who you are between pages.",
        steps: [
          { t: "After log-in the browser gets a cookie with your user id, signed with a secret key." },
          { t: "Every request checks the signature, so nobody can fake another user." },
        ],
        by: "Flask session",
      },
    ],
    output: ["You are logged in", "A new row in the user table"],
    tools: ["Werkzeug scrypt for passwords", "Flask signed cookies for sessions"],
    files: ["backend/app/routes/auth.py"],
    tables: ["user", "medicine"],
  },
  // ---------------------------------------------------------------- 2
  {
    id: "scan",
    icon: "ScanLine",
    title: "Food scan (the main AI agent)",
    short: "One photo → every fruit and vegetable, how fresh it is, how many days it has left and how to store it.",
    input: ["A photo from the camera or gallery"],
    stages: [
      {
        algo: "Prepare the photo",
        kind: "step",
        idea: "Make the photo small and upright so the AI reads it fast.",
        steps: [
          { t: "Turn it the right way up and shrink it to at most 1024 px." },
          { t: "Save it as JPEG and attach it to the AI request." },
        ],
        by: "Pillow (Python)",
      },
      {
        algo: "Gemini vision: one call, all the answers",
        kind: "ai",
        idea: "A vision-language AI looks at the photo and answers in JSON.",
        steps: [
          {
            t: "For every item it gives:",
            sub: [
              { t: "the name and a box around it" },
              { t: "freshness: fresh, eat soon or spoiled, with how sure it is" },
              { t: "days left before it goes bad, judged from how it looks" },
              { t: "where to keep it (room, fridge or freezer) and one storage tip" },
            ],
          },
          { t: "We check the answer: spoiled means 0 days, eat soon means at most 2 days." },
          { t: "If Gemini is busy, a backup model runs instead (module 3)." },
        ],
        by: "Google Gemini (Flash-Lite), backup models in module 3",
      },
      {
        algo: "Second opinion: ConvNeXt-Tiny",
        kind: "ai",
        idea: "Our own freshness model checks each item again.",
        steps: [
          { t: "Cut out each item using its box and ask the ConvNeXt-Tiny model: fresh or rotten?" },
          { t: "If both agree, confidence goes up. If they disagree, confidence goes down." },
        ],
        by: "ConvNeXt-Tiny (ONNX Runtime, on our server)",
      },
      {
        algo: "Result picture",
        kind: "step",
        idea: "Show the user what was found.",
        steps: [{ t: "Draw a coloured box on each item: green fresh, orange eat soon, red spoiled." }],
        by: "Pillow (Python)",
      },
    ],
    output: ["Each item with freshness, confidence, days left and a storage tip", "The photo with coloured boxes"],
    tools: ["Google Gemini finds and judges every item in one call.", "ConvNeXt-Tiny gives a second opinion on freshness."],
    files: ["backend/app/services/gemini.py (detect_foods)", "backend/app/services/freshness.py (predict)"],
    tables: ["scan"],
  },
  // ---------------------------------------------------------------- 3
  {
    id: "backup",
    icon: "ShieldCheck",
    title: "Backup when the online AI is busy",
    short: "The scan keeps working even when Gemini is down or out of credits.",
    input: ["The same photo"],
    stages: [
      {
        algo: "Try the next helper",
        kind: "step",
        idea: "Ask each helper in order and use the first one that answers.",
        steps: [
          { t: "First Gemini: the main model, then a second Gemini model." },
          { t: "Then another online vision AI (Hugging Face)." },
          { t: "Last, our own models on our server (next stage)." },
          { t: "A helper that fails is skipped for a few minutes." },
        ],
        by: "Python (gemini.py)",
      },
      {
        algo: "Our own models: YOLO + ConvNeXt-Tiny",
        kind: "ai",
        idea: "Two small models that need no internet service or key.",
        steps: [
          { t: "The YOLO detector finds each fruit in the photo and draws a box." },
          { t: "ConvNeXt-Tiny rates each box: fresh, eat soon or spoiled." },
          { t: "Days left and storage come from our shelf-life table, because these models don't give them." },
          { t: "The result says: 'quick check on our own server, it knows fewer foods'." },
        ],
        by: "ONNX Runtime on our server",
      },
    ],
    output: ["A scan result, even when the online AI is down"],
    tools: ["YOLO object detector (Hugging Face, ONNX)", "ConvNeXt-Tiny freshness model (Hugging Face, ONNX)"],
    files: ["backend/app/services/gemini.py", "backend/app/services/detector.py", "backend/app/services/freshness.py"],
  },
  // ---------------------------------------------------------------- 4
  {
    id: "myfood",
    icon: "Refrigerator",
    title: "My Food and expiry",
    short: "Saves the good items and counts down the days each one has left.",
    input: ["A scanned item you save", "Or a food you add by hand"],
    stages: [
      {
        algo: "Use-by date from the AI",
        kind: "ai",
        idea: "The scan already said how many days this item has left.",
        steps: [
          { t: "Use-by date = today + the days left from the scan." },
          { t: "Added by hand, or no AI answer: use the shelf-life table (e.g. banana 3 days)." },
        ],
        by: "Gemini answer from module 2; knowledge.py as backup",
      },
      {
        algo: "Daily countdown",
        kind: "step",
        idea: "The status changes by itself as days pass.",
        steps: [
          { t: "Days left = use-by date − today." },
          { t: "2 days or less → eat soon. Past the date → spoiled." },
        ],
        by: "FoodItem in models.py",
      },
    ],
    output: ["Your food list with 'Use within N days'", "History of each item"],
    tools: ["Gemini's days-left estimate", "Python date maths, saved in PostgreSQL"],
    files: ["backend/app/routes/foods.py", "backend/app/models.py"],
    tables: ["food_item", "food_event"],
  },
  // ---------------------------------------------------------------- 5
  {
    id: "reminders",
    icon: "Bell",
    title: "Reminders",
    short: "Tells you what to eat today before it goes bad.",
    input: ["All your saved foods"],
    stages: [
      {
        algo: "Daily reminder check",
        kind: "step",
        idea: "One reminder per food per day, only for foods that need it.",
        steps: [
          { t: "Fresh foods are skipped." },
          { t: "Eat soon → 'use within N days'. Spoiled → 'compost it'." },
          { t: "You can mark it done, snooze it for a day or dismiss it." },
        ],
        by: "Python + PostgreSQL",
      },
    ],
    output: ["Today's reminders and the alert count on Home"],
    tools: ["Python, using the days left from module 4"],
    files: ["backend/app/routes/foods.py (sync_reminders)"],
    tables: ["reminder"],
  },
  // ---------------------------------------------------------------- 6
  {
    id: "medicine",
    icon: "Pill",
    title: "Medicine check",
    short: "Finds the medicine from a photo or a name, then explains side effects and which foods to avoid.",
    input: ["A photo of a box, strip or prescription", "Or a typed name, e.g. 'Dolo 650'"],
    stages: [
      {
        algo: "Gemini reads the medicine",
        kind: "ai",
        idea: "Read the pack and find the active ingredient.",
        steps: [{ t: "e.g. Dolo 650 → Paracetamol 650 mg tablet." }],
        by: "Google Gemini",
      },
      {
        algo: "Official label from openFDA",
        kind: "step",
        idea: "Get the real drug label so the answer is based on facts.",
        steps: [{ t: "Search the US FDA label database for the ingredient and keep the best match." }],
        by: "openFDA API",
      },
      {
        algo: "Gemini explains it simply",
        kind: "ai",
        idea: "Turn the label into plain words.",
        steps: [
          { t: "What it is for, common side effects, when to see a doctor." },
          { t: "For each of our foods: avoid, limit or OK, with the reason." },
        ],
        by: "Google Gemini",
      },
      {
        algo: "Safety check",
        kind: "step",
        idea: "Hand-checked rules always win over the AI.",
        steps: [{ t: "e.g. spironolactone + banana → limit (too much potassium), from FDA / MedlinePlus." }],
        by: "knowledge.py (6 rules)",
      },
    ],
    output: ["Ingredient and strength", "Side effects and warning signs", "Food guide: avoid / limit / OK"],
    tools: ["Google Gemini reads and explains", "openFDA gives the official label", "Hand-checked rules for safety"],
    files: ["backend/app/services/medinfo.py", "backend/app/routes/medicines.py"],
    tables: ["medicine"],
  },
  // ---------------------------------------------------------------- 7
  {
    id: "recipes",
    icon: "ChefHat",
    title: "Recipes",
    short: "Cook first what will go bad first.",
    input: ["Your saved foods that are not spoiled"],
    stages: [
      {
        algo: "Rank the recipes",
        kind: "step",
        idea: "Recipes that use your most urgent foods come first.",
        steps: [{ t: "Sort by the food with the fewest days left, then by how many of your foods it uses." }],
        by: "Python, 8 built-in recipes",
      },
      {
        algo: "New ideas from Gemini",
        kind: "ai",
        idea: "Ask the AI for new recipes from the foods that expire first.",
        steps: [{ t: "Gemini writes 3 simple home recipes. If it is down, the built-in list is shown." }],
        by: "Google Gemini",
      },
    ],
    output: ["A ranked recipe list", "Up to 3 AI recipe ideas"],
    tools: ["Python ranking", "Google Gemini for new ideas"],
    files: ["backend/app/routes/content.py"],
  },
  // ---------------------------------------------------------------- 8
  {
    id: "nutrition",
    icon: "Salad",
    title: "Nutrition",
    short: "Which foods give the most iron, vitamin C, calcium, fibre, potassium or protein.",
    input: ["A nutrient you choose"],
    stages: [
      {
        algo: "Sort by nutrient value",
        kind: "step",
        idea: "Real numbers from USDA, so no AI guessing.",
        steps: [
          { t: "Read each food's value per 100 g and sort from high to low." },
          { t: "Mark the foods you already have." },
        ],
        by: "Python + USDA FoodData Central values",
      },
    ],
    output: ["The top foods for that nutrient"],
    tools: ["USDA nutrient values (fixed facts, so a table is safer than AI)"],
    files: ["backend/app/routes/content.py"],
  },
  // ---------------------------------------------------------------- 9
  {
    id: "reports",
    icon: "ChartColumn",
    title: "Reports",
    short: "How much food you saved and wasted.",
    input: ["Foods you ate or threw away in the last 7 or 28 days"],
    stages: [
      {
        algo: "Count and add up",
        kind: "step",
        idea: "Simple counting per day or week.",
        steps: [
          { t: "Saved = eaten items, wasted = thrown items." },
          { t: "Money saved = price × quantity of food eaten in time." },
        ],
        by: "Python",
      },
    ],
    output: ["Saved / wasted chart", "Money saved and best streak"],
    tools: ["Python and PostgreSQL"],
    files: ["backend/app/routes/foods.py (reports)"],
  },
  // ---------------------------------------------------------------- 10
  {
    id: "offline",
    icon: "WifiOff",
    title: "Offline copy",
    short: "Shows your last data when there is no internet.",
    input: ["Any screen you opened before"],
    stages: [
      {
        algo: "Saved copy in the browser",
        kind: "store",
        idea: "Keep the last good answer for each screen.",
        steps: [{ t: "With no internet, the app shows that copy and the message 'No internet. Showing saved info.'" }],
        by: "Browser localStorage",
      },
    ],
    output: ["The screen, even with no internet (scanning still needs internet)"],
    tools: ["The browser's own storage"],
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
  { word: "Confidence", text: "How sure the system is, from 0 to 100 %." },
  { word: "Hash", text: "A one-way scramble: you can check a password with it but not get it back." },
  { word: "ONNX", text: "A file format that runs a trained model fast, without the training tools." },
  { word: "LLM", text: "Large language model: a big transformer trained on lots of text (and images)." },
  { word: "Cache", text: "A saved copy, so the same work is not done twice." },
];
