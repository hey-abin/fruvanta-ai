/**
 * Content of the public /doc page (not linked from the app).
 * Written for students: input -> algorithm (steps -> sub-steps -> sub-sub-steps) -> output,
 * and only at the end, which tool or service runs that algorithm.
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
  { name: "Rules and data", where: "hand-checked", text: "Shelf life, recipes, USDA nutrition values and food–medicine rules from FDA / MedlinePlus." },
  { name: "openFDA", where: "US FDA, free API", text: "Official drug labels, used as the source for side effects." },
];

// Shared explanation of a vision-language transformer, reused by the scan and medicine modules.
const VLM_STEPS: Node[] = [
  {
    t: "Image encoding (vision transformer)",
    sub: [
      { t: "Cut the image into small square patches (a grid of tiles)." },
      { t: "Turn each patch into a list of numbers (a vector) with a learned linear layer." },
      { t: "Add a position code to each vector, so the model knows where the patch was." },
      {
        t: "Self-attention layers, repeated many times:",
        sub: [
          { t: "Each patch makes three vectors: a query, a key and a value." },
          { t: "Score = query of this patch · key of every other patch (dot product)." },
          { t: "Softmax turns the scores into weights that add up to 1." },
          { t: "New patch vector = weighted sum of all value vectors, then a small feed-forward network." },
        ],
      },
      { t: "Result: image tokens that describe colours, shapes and objects." },
    ],
  },
  {
    t: "Text encoding",
    sub: [
      { t: "Our instructions are split into tokens (word pieces)." },
      { t: "Each token becomes a vector from a lookup table (embedding)." },
    ],
  },
  {
    t: "Decoding the answer, one token at a time (autoregressive)",
    sub: [
      { t: "The transformer reads image tokens + text tokens together." },
      { t: "It gives a score for every possible next token (logits)." },
      { t: "Softmax with temperature 0.4 makes probabilities; one token is picked." },
      { t: "The token is added to the answer and the loop repeats until the JSON is closed." },
    ],
  },
];

export const MODULES: Module[] = [
  // ---------------------------------------------------------------- 1
  {
    id: "account",
    icon: "UserRound",
    title: "Sign up and log in",
    short: "Makes your account and keeps you logged in without ever saving your real password.",
    input: ["Name, email, password", "Or a Google sign-in token (JWT)", "Optional: medicines you take"],
    stages: [
      {
        algo: "Input validation (regular expression)",
        kind: "step",
        idea: "Reject bad data before it reaches the database.",
        steps: [
          { t: "Trim spaces and make the email lower-case." },
          { t: "Match the email against a pattern like something@something.something." },
          { t: "Check the password has at least 6 characters." },
          { t: "Look up the email in the user table; if it exists, stop with 'already has an account'." },
        ],
        by: "Python re module in the Flask route",
      },
      {
        algo: "scrypt password hashing",
        kind: "step",
        idea: "A one-way, memory-hard function: easy to check a password, very hard to reverse or guess.",
        steps: [
          { t: "Make a random salt (16 characters), different for every user." },
          {
            t: "Run scrypt(password, salt) with N = 32768, r = 8, p = 1:",
            sub: [
              { t: "PBKDF2-HMAC-SHA256 stretches password + salt into a long block of bytes." },
              {
                t: "ROMix (the memory-hard part):",
                sub: [
                  { t: "Fill memory with 32,768 blocks, each made by mixing the last one (Salsa20/8 BlockMix)." },
                  { t: "Then jump around 32,768 times, reading blocks at positions decided by the data itself, mixing again." },
                  { t: "This needs about 32 MB of memory per guess, which makes mass guessing slow and costly." },
                ],
              },
              { t: "PBKDF2 again squeezes the result into the final hash." },
            ],
          },
          { t: "Save 'scrypt:32768:8:1$salt$hash' in password_hash. The real password is thrown away." },
          { t: "At log-in: hash what you typed with the saved salt and compare in constant time." },
        ],
        by: "Werkzeug security (generate_password_hash / check_password_hash)",
      },
      {
        algo: "Google ID-token check (JWT verification)",
        kind: "step",
        idea: "Prove the Google token is real and was made for our app.",
        steps: [
          { t: "The browser gets a signed token (JWT: header.payload.signature) from Google." },
          { t: "We send it to Google's tokeninfo service, which checks the RS256 signature and expiry." },
          { t: "We check aud = our client id, iss = accounts.google.com, email_verified = true." },
          { t: "Find the user by email, or create one with a random password." },
        ],
        by: "Google Identity Services + Google tokeninfo",
      },
      {
        algo: "Signed session cookie (HMAC)",
        kind: "step",
        idea: "Keep you logged in; nobody can change the user id inside the cookie.",
        steps: [
          { t: "Put {uid: your id} into the session." },
          {
            t: "Sign it:",
            sub: [
              { t: "Turn it into JSON, then base64 text, and add a timestamp." },
              { t: "Make a signature with HMAC using the server's secret key." },
              { t: "Cookie = data.timestamp.signature (HttpOnly, SameSite=Lax)." },
            ],
          },
          { t: "On every request: recompute the signature; if it does not match, you are logged out." },
        ],
        by: "Flask sessions (itsdangerous)",
      },
    ],
    output: ["A new row in the user table", "A signed session cookie", "Medicines queued for the medicine check (module 8)"],
    tools: ["Werkzeug scrypt for passwords", "Flask signed cookies for sessions", "Google tokeninfo for Google sign-in"],
    files: ["backend/app/routes/auth.py", "backend/app/models.py"],
    tables: ["user", "medicine"],
  },

  // ---------------------------------------------------------------- 2
  {
    id: "scan",
    icon: "ScanLine",
    title: "Food scan: find every fruit and vegetable",
    short: "One photo in; every item with fresh / use soon / spoiled, how sure we are, and where it is.",
    input: ["A photo (JPG, PNG, WEBP, HEIC) of one item or a whole basket"],
    stages: [
      {
        algo: "Image preprocessing",
        kind: "step",
        idea: "Make every photo the same shape and size before any AI sees it.",
        steps: [
          { t: "Read the EXIF orientation tag and rotate the pixels so the photo is upright." },
          { t: "Convert to RGB (3 colour channels, no transparency)." },
          { t: "Shrink so the longest side is 1024 px (keeps the aspect ratio)." },
          {
            t: "JPEG-encode at quality 85, then base64 text so it can travel in JSON:",
            sub: [
              { t: "Split into 8 × 8 pixel blocks." },
              { t: "Discrete cosine transform (DCT) turns each block into frequencies." },
              { t: "Quantisation drops tiny details the eye does not see; the rest is compressed." },
            ],
          },
        ],
        by: "Pillow (Python imaging library)",
      },
      {
        algo: "Open-vocabulary object detection with a vision-language transformer",
        kind: "ai",
        idea: "A model that sees the photo and writes, in JSON, each item's name, freshness and box.",
        steps: [
          ...VLM_STEPS,
          {
            t: "Reading the JSON answer",
            sub: [
              { t: "Remove ``` code fences and parse the JSON." },
              { t: "box_2d = [ymin, xmin, ymax, xmax] on a 0–1000 scale → divide by 1000 → fractions of the photo." },
              { t: "food must be one of our 9 keys; anything else becomes 'not tracked' (still shown)." },
              { t: "status must be fresh / soon / spoiled; confidence is kept between 0 and 100." },
            ],
          },
        ],
        by: "Google Gemini (gemini-3.5-flash-lite), with backup models: see module 5",
      },
      {
        algo: "Second opinion: crop + CNN classification",
        kind: "ai",
        idea: "Cut each box out and let our own freshness model rate it again.",
        steps: [
          { t: "Crop the photo to each item's box." },
          { t: "Run the ConvNeXt freshness classifier on the crop (all its steps are in module 3)." },
          { t: "Get the food it sees, its rot score and confidence." },
        ],
        by: "Our ConvNeXt-Tiny model in ONNX Runtime",
      },
      {
        algo: "Ensemble agreement rule",
        kind: "step",
        idea: "Two different models agreeing is stronger evidence; disagreeing means less sure.",
        steps: [
          { t: "Use the second opinion only if it saw the same food with top probability ≥ 0.3." },
          { t: "They agree if the status is the same, or one says fresh and the other use soon." },
          {
            t: "Adjust confidence:",
            sub: [
              { t: "Agree → max(AI confidence, average of both + 5), at most 99." },
              { t: "Disagree → at most 72, so the app never sounds too sure." },
            ],
          },
        ],
        by: "Plain Python (merge_item)",
      },
      {
        algo: "Reading-order sort",
        kind: "step",
        idea: "Number the items like you read a page.",
        steps: [
          { t: "Put each item in one of 4 rows by the height of its centre." },
          { t: "Inside a row, sort by the left edge. Item 1 is top-left." },
          { t: "The scan's main item (for Home) is the most urgent one: spoiled, then use soon, then fresh." },
        ],
        by: "Plain Python (_order)",
      },
      {
        algo: "Box-weighted saliency heat map",
        kind: "step",
        idea: "Show 'where the AI looked' as warm colours over the photo.",
        steps: [
          { t: "Start with a weight of 1 inside every box and 0 outside." },
          {
            t: "Make it sharper:",
            sub: [
              { t: "Foreground mask: take the median colour of the border; pixels far from it are the object." },
              { t: "weight × (0.5 + 0.5 × foreground + 0.3 × colour saturation)." },
            ],
          },
          { t: "Gaussian blur so it looks smooth, then scale it to 0–1." },
          { t: "Jet colour map: low = blue, middle = green, high = red; blend 25–60 % over the photo." },
          { t: "Draw a box and a numbered circle on each item, coloured by status." },
        ],
        by: "NumPy + Pillow (annotate)",
      },
    ],
    output: [
      "Items: number, name, status, confidence %, box",
      "The heat-map photo",
      "Per item: storage tip, use-by days, a recipe, a nutrient",
      "Warnings for your medicines (module 9)",
    ],
    tools: [
      "Google Gemini 3.5 Flash-Lite (a vision-language LLM) finds and rates the items.",
      "Our own ConvNeXt model (from Hugging Face) gives the second opinion.",
      "Pillow and NumPy prepare the photo and draw the heat map.",
    ],
    files: ["backend/app/services/freshness.py", "backend/app/services/gemini.py", "backend/app/routes/foods.py"],
    tables: ["scan"],
  },

  // ---------------------------------------------------------------- 3
  {
    id: "freshness",
    icon: "Apple",
    title: "Freshness classifier (our own model)",
    short: "A convolutional neural network that says which fruit it is and how rotten it looks.",
    input: ["One photo, or one crop of a fruit from the scan"],
    stages: [
      {
        algo: "Image normalisation",
        kind: "step",
        idea: "Give the network pictures exactly like the ones it learned from.",
        steps: [
          { t: "Resize so the short side is 256 px (bicubic: each new pixel blends a 4 × 4 neighbourhood)." },
          { t: "Cut out the centre 224 × 224 square." },
          { t: "Divide every value by 255 → numbers from 0 to 1." },
          { t: "For each colour: (value − mean) ÷ spread, using ImageNet numbers (R 0.485/0.229, G 0.456/0.224, B 0.406/0.225)." },
          { t: "Re-order to channels × height × width: a 1 × 3 × 224 × 224 array." },
        ],
        by: "NumPy + Pillow",
      },
      {
        algo: "ConvNeXt-Tiny convolutional neural network",
        kind: "ai",
        idea: "Stacked filters learn edges, then textures (spots, mould), then whole fruits.",
        steps: [
          { t: "Stem: a 4 × 4 convolution with stride 4 makes a 56 × 56 grid of 96 numbers each." },
          {
            t: "4 stages with 3, 3, 9 and 3 blocks (96 → 192 → 384 → 768 channels). Each block:",
            sub: [
              { t: "7 × 7 depthwise convolution: each channel looks at its neighbours (texture and shape)." },
              { t: "Layer normalisation keeps numbers in a steady range." },
              { t: "1 × 1 convolution expands to 4× channels → GELU activation → 1 × 1 convolution back." },
              { t: "Layer scale + residual: add the block's input back, so learning stays stable." },
            ],
          },
          { t: "Between stages: normalise + 2 × 2 convolution with stride 2 halves the grid (56 → 28 → 14 → 7)." },
          { t: "Head: average the 7 × 7 grid (global average pool) → normalise → linear layer 768 → 16 scores." },
          { t: "Softmax: e^score ÷ sum of all e^score → 16 probabilities that add to 1." },
        ],
        by: "ONNX Runtime on the server's CPU",
      },
      {
        algo: "Int8 dynamic quantisation",
        kind: "step",
        idea: "Make the model 4× smaller and faster with almost the same answers.",
        steps: [
          { t: "Each weight (a 32-bit decimal) is stored as an 8-bit integer + a scale and zero point." },
          { t: "At run time, activations are converted to 8 bits on the fly for fast integer maths." },
          { t: "Result: a 28 MB file that runs in well under a second on a small server." },
        ],
        by: "ONNX Runtime quantize_dynamic (done once, scripts/export_onnx.py)",
      },
      {
        algo: "Decision rule: rot score → status",
        kind: "step",
        idea: "Turn 16 probabilities into one food and one status.",
        steps: [
          { t: "Classes are fresh_x and rotten_x for apple, banana, grape, guava, jujube, orange, pomegranate, strawberry." },
          { t: "For each fruit: mass = p(fresh) + p(rotten). The fruit with the biggest mass wins." },
          { t: "Rot score = p(rotten) ÷ mass." },
          {
            t: "Status:",
            sub: [{ t: "Rot score ≥ 0.60 → spoiled" }, { t: "≥ 0.25 → use soon" }, { t: "else → fresh" }],
          },
          { t: "Confidence = mass × (1 − rot) if fresh, × rot if spoiled, × 0.75 if use soon." },
        ],
        by: "Plain Python (onnx_predict)",
      },
      {
        algo: "Occlusion sensitivity map",
        kind: "step",
        idea: "Hide one part of the photo at a time; if the answer drops a lot, that part mattered.",
        steps: [
          { t: "Split the 224 × 224 input into a 5 × 5 grid (25 cells)." },
          { t: "Make 25 copies; in copy k, set cell k to 0 (the average colour)." },
          { t: "Run all copies through the network in batches of 16." },
          { t: "Drop = original probability − probability with that cell hidden." },
          { t: "Scale up to the photo size, blur, colour with the jet map. (Used when only this model runs.)" },
        ],
        by: "NumPy + ONNX Runtime (occlusion_heatmap)",
      },
    ],
    output: ["Food name", "Status (fresh / use soon / spoiled)", "Confidence %", "Rot score", "Heat map"],
    tools: [
      "Model: hafeezaismail/fruit-freshness-convnext on Hugging Face (Apache-2.0), converted to ONNX.",
      "ONNX Runtime runs it inside our API server; no internet needed.",
    ],
    files: ["backend/app/services/freshness.py", "backend/models/freshness.onnx", "backend/scripts/export_onnx.py"],
  },

  // ---------------------------------------------------------------- 4
  {
    id: "detector",
    icon: "Boxes",
    title: "Built-in object detector",
    short: "Runs on our own server and finds several fruits in one photo when no online AI service answers; no outside API needed.",
    input: ["The scan photo, only when Gemini and the backup AI both fail"],
    stages: [
      {
        algo: "Letterbox resize",
        kind: "step",
        idea: "Fit any photo into a 512 × 512 square without stretching it.",
        steps: [
          { t: "Scale = 512 ÷ longest side; resize with bilinear blending." },
          { t: "Paste in the centre of a grey (114, 114, 114) square; remember the padding." },
          { t: "Divide by 255 and re-order to 1 × 3 × 512 × 512." },
        ],
        by: "Pillow + NumPy",
      },
      {
        algo: "YOLO one-stage object detector",
        kind: "ai",
        idea: "'You Only Look Once': one pass predicts boxes and classes for the whole image.",
        steps: [
          {
            t: "Backbone: convolution blocks find features",
            sub: [
              { t: "Each block: convolution → batch normalisation → SiLU activation." },
              { t: "Stride-2 steps shrink the image to 64 × 64, 32 × 32 and 16 × 16 feature maps." },
            ],
          },
          { t: "Neck (feature pyramid): mixes the small-detail maps with the big-picture maps, so small and large fruits are both found." },
          {
            t: "Head: every cell of the 3 maps makes one guess",
            sub: [
              { t: "64² + 32² + 16² = 5,376 guesses." },
              { t: "Each guess = 4 box numbers (centre x, centre y, width, height) + 22 class scores." },
            ],
          },
        ],
        by: "ONNX Runtime on the server's CPU",
      },
      {
        algo: "Confidence filter + non-maximum suppression (NMS)",
        kind: "step",
        idea: "Keep only confident boxes, and only one box per fruit.",
        steps: [
          { t: "For each guess take the best class and its score; drop scores below 0.40." },
          { t: "Turn centre/width/height into corners (x0, y0, x1, y1)." },
          {
            t: "NMS loop:",
            sub: [
              { t: "Sort boxes by score, highest first." },
              { t: "Take the top box and keep it." },
              {
                t: "Remove every other box that overlaps it too much:",
                sub: [{ t: "IoU = overlap area ÷ combined area." }, { t: "IoU ≥ 0.5 → same fruit → removed." }],
              },
              { t: "Repeat until no boxes are left or 12 are kept." },
            ],
          },
          { t: "Remove the grey padding and divide by size → fractions of the original photo." },
          { t: "Map labels: apple, banana, orange, grape → our food keys." },
        ],
        by: "NumPy (detector.detect)",
      },
      {
        algo: "Per-box freshness + label correction",
        kind: "ai",
        idea: "Each box goes through the freshness classifier (module 3).",
        steps: [
          { t: "If the detector was unsure (< 0.6) or the label is not ours, and the classifier is ≥ 50 % sure of a food we track, use the classifier's food." },
          { t: "Status from the rot score (0.60 / 0.25)." },
          { t: "Certainty = |rot − 0.5| × 2; confidence = detector score × (0.6 + 0.4 × certainty)." },
        ],
        by: "ConvNeXt freshness model",
      },
    ],
    output: ["Up to 12 items with boxes and status", "Note: 'quick check on our own server'"],
    tools: [
      "Model: kenantabak/yolo26s-retail-produce-detection-22class-tr (Hugging Face, made with Ultralytics YOLO).",
      "ONNX Runtime runs it on our own server.",
    ],
    files: ["backend/app/services/detector.py", "backend/models/detector.onnx"],
  },

  // ---------------------------------------------------------------- 5
  {
    id: "fallback",
    icon: "ShieldCheck",
    title: "AI backup chain",
    short: "If one AI fails or runs out of credit, the next one takes over automatically.",
    input: ["A prompt (and maybe a photo) from the scan, medicine or recipe module"],
    stages: [
      {
        algo: "Ordered fallback chain",
        kind: "step",
        idea: "Try helpers in a fixed order; stop at the first good answer.",
        steps: [
          { t: "1st: main Gemini model (gemini-3.5-flash-lite)." },
          { t: "2nd: other Gemini models (gemini-3.5-flash, gemini-flash-latest)." },
          { t: "3rd: backup vision model through an OpenAI-style API (Qwen3-VL-8B by default)." },
          { t: "4th (scans only): our built-in detector + freshness model, run on our own server (modules 3 and 4)." },
        ],
        by: "Plain Python (gemini._call)",
      },
      {
        algo: "Circuit breaker with cool-down",
        kind: "step",
        idea: "Do not keep knocking on a door that is closed: it makes the app slow.",
        steps: [
          { t: "Send the request with a time limit (30–45 s)." },
          {
            t: "If it fails, note the time it may be tried again:",
            sub: [
              { t: "401 / 403 (bad key), 402 (no credit), 429 (too many requests) → skip for 10 minutes." },
              { t: "Other errors (e.g. 503 busy, time-out) → skip for 1 minute." },
            ],
          },
          { t: "Before each call, skip helpers that are still cooling down." },
        ],
        by: "Plain Python (_down dictionary)",
      },
      {
        algo: "Robust JSON parsing",
        kind: "step",
        idea: "AI text can be messy; get the data out safely.",
        steps: [
          { t: "Ask for JSON (responseMimeType = application/json)." },
          { t: "If wrapped in ``` fences, take what is inside." },
          { t: "If parsing fails, find the first {…} or […] block and try again; else treat as a failure." },
        ],
        by: "Python json + re",
      },
    ],
    output: ["The answer", "Who answered (gemini, secondary, detector+model, model)"],
    tools: ["Google Gemini API", "Any OpenAI-compatible vision API (Hugging Face router by default)", "Our ONNX models"],
    files: ["backend/app/services/gemini.py", "backend/app/services/freshness.py (predict)"],
  },

  // ---------------------------------------------------------------- 6
  {
    id: "myfood",
    icon: "Refrigerator",
    title: "My Food and expiry",
    short: "Saves good items and works out how many days each one has left.",
    input: ["A scanned item you save", "Or a food you add by hand"],
    stages: [
      {
        algo: "Shelf-life lookup table",
        kind: "step",
        idea: "A hand-made table: days left per food and status.",
        steps: [
          { t: "Example banana: fresh 3 days, use soon 2, spoiled 0. Carrot: fresh 8. Orange: fresh 10." },
          { t: "expires_at = now + days." },
          { t: "If you already have that food, update it ('Scanned again'); else add a new row ('First scan', 'Moved to My Food')." },
        ],
        by: "knowledge.py FOODS table",
      },
      {
        algo: "Daily status recalculation (date arithmetic)",
        kind: "step",
        idea: "Status changes by itself as days pass.",
        steps: [
          { t: "days_left = expiry date − today, never below 0." },
          {
            t: "Status:",
            sub: [
              { t: "Saved as spoiled, or more than 1 day past expiry → spoiled." },
              { t: "days_left ≤ 2 → use soon." },
              { t: "Otherwise → fresh." },
            ],
          },
        ],
        by: "FoodItem.current_status() in models.py",
      },
      {
        algo: "Closing an item",
        kind: "store",
        idea: "Record what happened to the food, for reports.",
        steps: [
          { t: "state = eaten or thrown, closed_at = now." },
          { t: "Eaten while 'use soon' → rescued = true (counts as money saved)." },
          { t: "A history line goes into food_event." },
        ],
        by: "SQLAlchemy → PostgreSQL",
      },
    ],
    output: ["Your food list with 'Use within N days'", "Storage tip (fridge or counter)", "History of each item"],
    tools: ["No AI here: a rule table and date maths in Python, stored in PostgreSQL."],
    files: ["backend/app/routes/foods.py", "backend/app/knowledge.py", "backend/app/models.py"],
    tables: ["food_item", "food_event"],
  },

  // ---------------------------------------------------------------- 7
  {
    id: "reminders",
    icon: "Bell",
    title: "Reminders",
    short: "Tells you what to eat today before it goes bad.",
    input: ["All your active foods"],
    stages: [
      {
        algo: "Idempotent daily sync",
        kind: "step",
        idea: "Running it many times a day gives the same result: one reminder per food per day.",
        steps: [
          { t: "Runs when you open Home or Reminders." },
          {
            t: "For each active food:",
            sub: [
              { t: "Work out today's status (module 6). Fresh → skip." },
              { t: "Already has a reminder today, or snoozed → skip." },
              {
                t: "Else write a message:",
                sub: [
                  { t: "spoiled → 'look spoiled. Compost them.'" },
                  { t: "0 days → 'should be used today'" },
                  { t: "else → 'use within N days'" },
                ],
              },
            ],
          },
          { t: "Save the new reminders." },
        ],
        by: "sync_reminders() in Python",
      },
      {
        algo: "Reminder state machine",
        kind: "step",
        idea: "Each reminder moves between fixed states.",
        steps: [
          { t: "open → done (eaten / thrown, also closes the food)" },
          { t: "open → snoozed (hidden for 24 hours)" },
          { t: "open → dismissed" },
        ],
        by: "Flask route + PostgreSQL",
      },
    ],
    output: ["Today's reminders", "Earlier reminders", "Alert count on Home"],
    tools: ["No AI: plain rules in Python, stored in PostgreSQL."],
    files: ["backend/app/routes/foods.py (sync_reminders)"],
    tables: ["reminder"],
  },

  // ---------------------------------------------------------------- 8
  {
    id: "medicine",
    icon: "Pill",
    title: "Medicine check: side effects and food guide",
    short: "Finds out the medicine from any clue, then explains it simply and checks every food.",
    input: ["A photo of a box, strip, bottle or prescription", "Or a typed name, e.g. 'Dolo 650'"],
    stages: [
      {
        algo: "Visual text reading + entity recognition (vision-language transformer)",
        kind: "ai",
        idea: "Read the text on the pack and work out the active ingredient.",
        steps: [
          { t: "Image encoding, text encoding and decoding: the same transformer steps as in module 2." },
          {
            t: "What the model reads inside the image:",
            sub: [
              { t: "Printed words: brand, 'Each tablet contains…', strength, maker." },
              { t: "Shape, colour and imprint on the tablet; handwriting on a prescription." },
            ],
          },
          {
            t: "Entity recognition and mapping (from what it learned in training):",
            sub: [
              { t: "Brand → active ingredient (Dolo 650 → Paracetamol)." },
              { t: "International name → US name (Paracetamol → acetaminophen)." },
            ],
          },
          { t: "Answer JSON: brand, generic[], generic_us[], strength, form, clues[], confidence. found = false if unsure." },
        ],
        by: "Google Gemini 3.5 Flash-Lite (typed name works even if the AI is down)",
      },
      {
        algo: "Information retrieval + ranking",
        kind: "step",
        idea: "Find the official drug label that best matches the ingredient.",
        steps: [
          { t: "Field search: openfda.generic_name:\"acetaminophen\" (then brand_name if nothing found), 10 results." },
          {
            t: "Score every label, best first:",
            sub: [
              { t: "1. Single ingredient beats combinations." },
              { t: "2. More useful sections (adverse reactions, warnings, interactions, patient info)." },
              { t: "3. Shorter generic name." },
            ],
          },
          { t: "Keep 12 sections, clean the spaces, at most 2,500 characters each; make a DailyMed link." },
        ],
        by: "openFDA drug label API (US FDA)",
      },
      {
        algo: "Retrieval-augmented generation (grounded summarisation)",
        kind: "ai",
        idea: "Give the AI the real label and ask it to explain only from that text.",
        steps: [
          { t: "Prompt = rules ('simple English, no doses') + label text (≤ 9,000 characters) + the list of our 9 foods." },
          { t: "The model writes JSON: what it is for, ≤ 6 common side effects, ≤ 5 serious signs, a verdict for every food, ≤ 5 other foods/drinks, ≤ 4 tips." },
          { t: "No label found → only well-known facts, and the page says 'no official label found'." },
          { t: "Clean the answer: allowed verdicts only (avoid / limit / ok), lengths cut, empty items removed." },
        ],
        by: "Google Gemini 3.5 Flash-Lite",
      },
      {
        algo: "Expert-rule override",
        kind: "step",
        idea: "Hand-checked rules are more trusted than the AI, so they always win.",
        steps: [
          { t: "For every food, look for a rule that matches the medicine name (e.g. spironolactone + banana)." },
          {
            t: "If found, replace the AI's verdict:",
            sub: [{ t: "Rule caution starts with 'Avoid' → avoid." }, { t: "Any other rule → limit." }],
          },
          { t: "The source becomes the rule's source (FDA or MedlinePlus)." },
        ],
        by: "knowledge.py INTERACTIONS (6 rules)",
      },
      {
        algo: "TTL cache",
        kind: "store",
        idea: "Don't redo the same work.",
        steps: [
          { t: "Key = ingredient name; keep complete answers for 7 days in memory." },
          { t: "Saved medicines also store the answer in medicine.info." },
          { t: "If the AI is down, show the label's first sentences instead of a summary." },
        ],
        by: "Python dict + PostgreSQL JSON column",
      },
    ],
    output: [
      "Ingredient, strength, form, the clues used",
      "Common side effects and 'see a doctor right away if…'",
      "Food guide: avoid / limit / OK per food, with the reason",
      "Other foods and drinks, tips, link to the official label",
    ],
    tools: [
      "Google Gemini 3.5 Flash-Lite reads the pack and writes the simple explanation.",
      "openFDA (US FDA) gives the official label.",
      "Our hand-checked rules have the final word on food clashes.",
    ],
    files: ["backend/app/services/medinfo.py", "backend/app/routes/medicines.py"],
    tables: ["medicine"],
  },

  // ---------------------------------------------------------------- 9
  {
    id: "foodmed",
    icon: "HeartPulse",
    title: "Food + medicine warning",
    short: "After every scan, says if each food is fine with the medicines you take.",
    input: ["The food key of each scanned item", "Every medicine saved on your profile"],
    stages: [
      {
        algo: "Rule matching (string matching)",
        kind: "step",
        idea: "Check our trusted rules first.",
        steps: [
          {
            t: "A rule matches the medicine name if:",
            sub: [
              { t: "the rule's drug name appears inside what you typed, e.g. 'atorvastatin 10 mg'." },
            ],
          },
          { t: "If the rule lists this food → note with avoid or limit + the rule's reason." },
        ],
        by: "find_interaction() in knowledge.py",
      },
      {
        algo: "Saved food-guide lookup",
        kind: "step",
        idea: "No rule? Use the medicine's saved guide from module 8.",
        steps: [
          { t: "Read medicine.info.foods[food]." },
          { t: "avoid / limit / ok → a note with the reason." },
          { t: "No guide yet → start module 8 in the background; the page says 'we are still reading your medicines'." },
        ],
        by: "food_notes() in medinfo.py",
      },
      {
        algo: "Priority sort",
        kind: "step",
        idea: "The most important warning first.",
        steps: [{ t: "avoid = 0, limit = 1, ok = 2; sort by that number." }],
        by: "Python sorted()",
      },
    ],
    output: ["Notes like 'Limit banana with Spironolactone: too much potassium'"],
    tools: ["Rules + the saved Gemini/openFDA guide; no new AI call during the scan."],
    files: ["backend/app/services/medinfo.py (food_notes)", "backend/app/knowledge.py"],
  },

  // ---------------------------------------------------------------- 10
  {
    id: "recipes",
    icon: "ChefHat",
    title: "Recipes",
    short: "Cook first what will go bad first.",
    input: ["Your active foods that are not spoiled", "A filter: expiring, quick, kids, no-cook"],
    stages: [
      {
        algo: "Set matching",
        kind: "step",
        idea: "Which of the recipe's foods do you have?",
        steps: [
          { t: "have = recipe.uses ∩ your foods." },
          { t: "Filters keep only recipes with that tag (quick, kids, nocook)." },
        ],
        by: "Python, 8 built-in recipes",
      },
      {
        algo: "Urgency ranking",
        kind: "step",
        idea: "Sort by the food closest to going bad.",
        steps: [
          { t: "urgency = smallest days_left among the foods you have for it (99 if none)." },
          { t: "Sort by urgency, then by how many of your foods it uses (more first)." },
          { t: "Badge: 'Uses 2 items expiring today' or 'Uses banana (2 days left)'." },
        ],
        by: "Python sort",
      },
      {
        algo: "Generative recipe ideas (large language model)",
        kind: "ai",
        idea: "Ask an LLM for new recipes from your most urgent foods.",
        steps: [
          { t: "Take the 4 foods that expire first." },
          { t: "Prompt: 'simple home recipes for Indian families, plain words, JSON with title, minutes, level, needs, steps'." },
          { t: "Text-only transformer decoding, token by token (as in module 2)." },
          { t: "Keep 3 valid recipes; if the AI is down, show the built-in list." },
        ],
        by: "Google Gemini 3.5 Flash-Lite",
      },
    ],
    output: ["A ranked recipe list with badges", "Up to 3 AI recipe ideas"],
    tools: ["Python ranking for the list", "Google Gemini for new ideas"],
    files: ["backend/app/routes/content.py", "backend/app/knowledge.py (RECIPES)"],
  },

  // ---------------------------------------------------------------- 11
  {
    id: "nutrition",
    icon: "Salad",
    title: "Nutrition",
    short: "Which foods give the most iron, vitamin C, calcium, fibre, potassium or protein.",
    input: ["A nutrient", "Your foods (to mark what you have)"],
    stages: [
      {
        algo: "Sort, normalise and threshold",
        kind: "step",
        idea: "Compare foods on one scale.",
        steps: [
          { t: "Read the value per 100 g for each food (USDA FoodData Central)." },
          { t: "Sort high → low." },
          { t: "percent = value ÷ top value × 100 (the top food is 100 %)." },
          { t: "Level from 3 fixed limits per nutrient: very high / high / good / a little." },
          { t: "Mark foods you have; return the top 6." },
        ],
        by: "Python + knowledge.py NUTRIENTS",
      },
    ],
    output: ["Bar list of the top 6 foods with level and 'you have it'"],
    tools: ["No AI: USDA numbers and a simple sort."],
    files: ["backend/app/routes/content.py"],
  },

  // ---------------------------------------------------------------- 12
  {
    id: "reports",
    icon: "ChartColumn",
    title: "Reports and home stats",
    short: "How much you saved and wasted.",
    input: ["Your eaten and thrown foods in the last 7 or 28 days"],
    stages: [
      {
        algo: "Time bucketing (histogram)",
        kind: "step",
        idea: "Put each closed item into a day or a week, then count.",
        steps: [
          { t: "Week: 7 daily buckets. Month: 4 weekly buckets (last 28 days)." },
          { t: "For each bucket: saved = eaten items, wasted = thrown items (× quantity)." },
        ],
        by: "Python",
      },
      {
        algo: "Savings estimate",
        kind: "step",
        idea: "Turn rescued food into money and weight.",
        steps: [
          { t: "₹ saved = sum of (price × quantity) for rescued items." },
          { t: "kg saved ≈ eaten items × 0.15 kg." },
        ],
        by: "Python",
      },
      {
        algo: "Longest streak (run-length scan)",
        kind: "step",
        idea: "The most days in a row with nothing thrown away.",
        steps: [
          { t: "Make the set of days with a thrown item." },
          {
            t: "Walk day by day:",
            sub: [{ t: "Thrown that day → current = 0." }, { t: "Else current + 1; best = max(best, current)." }],
          },
        ],
        by: "Python",
      },
    ],
    output: ["Saved / wasted bar chart", "₹ saved, kg saved, best streak"],
    tools: ["No AI: counting and adding in Python from PostgreSQL rows."],
    files: ["backend/app/routes/foods.py (reports, home)"],
  },

  // ---------------------------------------------------------------- 13
  {
    id: "offline",
    icon: "WifiOff",
    title: "Offline copy",
    short: "The app still shows your last data with no internet.",
    input: ["Any read-only screen (Home, My Food, Reminders…)"],
    stages: [
      {
        algo: "Last-known-good cache",
        kind: "store",
        idea: "Keep the latest answer per address, use it when the network fails.",
        steps: [
          { t: "Every good answer is copied to the browser's localStorage under its address." },
          { t: "If you are offline, the screen shows that copy and an 'offline' message." },
          { t: "Logging out deletes every copy." },
        ],
        by: "Browser localStorage (web/lib/api/client.ts)",
      },
    ],
    output: ["The screen, even with no internet"],
    tools: ["The browser's own storage; no server needed."],
    files: ["web/lib/api/client.ts", "web/lib/use-api.ts"],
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
      { name: "items", type: "JSON", text: "Every item: food, label, status, confidence, box, outcome" },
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
      { name: "expires_at", type: "date-time", text: "Use-by date from the shelf-life table" },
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
  { word: "Convolution", text: "A small filter slid over an image to find a pattern, like an edge or a spot." },
  { word: "Transformer", text: "A network where every piece looks at every other piece (attention)." },
  { word: "Softmax", text: "Turns scores into probabilities that add up to 1." },
  { word: "Token", text: "A small piece of text or image the model works with." },
  { word: "Confidence", text: "How sure the system is, from 0 to 100 %." },
  { word: "IoU", text: "Overlap of two boxes: shared area ÷ total area." },
  { word: "Hash", text: "A one-way scramble: you can check a password with it but not get it back." },
  { word: "ONNX", text: "A file format that runs a trained model fast, without the training tools." },
  { word: "LLM", text: "Large language model: a big transformer trained on lots of text (and images)." },
  { word: "Cache", text: "A saved copy, so the same work is not done twice." },
];
