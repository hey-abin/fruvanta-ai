"""Static knowledge used by the agents: foods, nutrition, recipes, medicines and
food–medicine interactions.

Nutrition values are approximate, per 100 g, from USDA FoodData Central.
Interaction rules are summarised from MedlinePlus / FDA consumer pages. This is
general information, not medical advice.
"""

# ---------------------------------------------------------------- foods
# shelf: days left after a scan, per status. price: rough INR per item (for "saved" stats)
FOODS = {
    "banana": {
        "name": "Banana", "plural": "Bananas", "image": "/images/banana.jpg",
        "shelf": {"fresh": 3, "soon": 2, "spoiled": 0}, "price": 40,
        "place": "Counter",
        "storage": ("Keep at room temperature", "Away from apples so it ripens slower."),
        "spoiled_tip": ("Past its best", "Brown, soft or mouldy fruit is not safe to eat."),
        "nutrients": {"potassium": 358, "vitamin_c": 8.7, "fibre": 2.6, "iron": 0.26, "calcium": 5, "protein": 1.1},
        "highlight": "potassium",
    },
    "tomato": {
        "name": "Tomato", "plural": "Tomatoes", "image": "/images/tomato.jpg",
        "shelf": {"fresh": 5, "soon": 1, "spoiled": 0}, "price": 30,
        "place": "Fridge",
        "storage": ("Move them to the fridge", "Cold slows down ripening. Take out 1 hour before eating for best taste."),
        "spoiled_tip": ("Past its best", "Mouldy or leaking tomatoes are not safe to eat."),
        "nutrients": {"vitamin_c": 13.7, "potassium": 237, "fibre": 1.2, "iron": 0.27, "calcium": 10, "protein": 0.9},
        "highlight": "vitamin_c",
    },
    "spinach": {
        "name": "Spinach", "plural": "Spinach", "image": "/images/spinach.jpg",
        "shelf": {"fresh": 4, "soon": 2, "spoiled": 0}, "price": 30,
        "place": "Fridge",
        "storage": ("Keep it dry in the fridge", "Wrap in a cloth inside a box. Wash just before cooking."),
        "spoiled_tip": ("Past its best", "Slimy or smelly leaves are not safe to eat."),
        "nutrients": {"iron": 2.71, "potassium": 558, "calcium": 99, "vitamin_c": 28.1, "fibre": 2.2, "protein": 2.9},
        "highlight": "iron",
    },
    "apple": {
        "name": "Apple", "plural": "Apples", "image": "/images/apple.jpg",
        "shelf": {"fresh": 6, "soon": 2, "spoiled": 0}, "price": 35,
        "place": "Fridge",
        "storage": ("Keep in the fridge", "Apples stay crisp for weeks in the cold."),
        "spoiled_tip": ("Past its best", "Soft, brown or mouldy apples are not safe to eat."),
        "nutrients": {"vitamin_c": 4.6, "fibre": 2.4, "potassium": 107, "iron": 0.12, "calcium": 6, "protein": 0.3},
        "highlight": "fibre",
    },
    "carrot": {
        "name": "Carrot", "plural": "Carrots", "image": "/images/carrot.jpg",
        "shelf": {"fresh": 8, "soon": 2, "spoiled": 0}, "price": 20,
        "place": "Fridge",
        "storage": ("Keep in the fridge", "Cut off the green tops so they stay crunchy."),
        "spoiled_tip": ("Past its best", "Slimy or mouldy carrots are not safe to eat."),
        "nutrients": {"fibre": 2.8, "potassium": 320, "vitamin_c": 5.9, "calcium": 33, "iron": 0.3, "protein": 0.9},
        "highlight": "fibre",
    },
    "orange": {
        "name": "Orange", "plural": "Oranges", "image": "/images/orange.jpg",
        "shelf": {"fresh": 10, "soon": 2, "spoiled": 0}, "price": 25,
        "place": "Counter",
        "storage": ("Keep in a cool place", "A fruit bowl is fine for a week, the fridge for longer."),
        "spoiled_tip": ("Past its best", "Mouldy oranges are not safe to eat."),
        "nutrients": {"vitamin_c": 53.2, "potassium": 181, "fibre": 2.4, "calcium": 40, "iron": 0.1, "protein": 0.9},
        "highlight": "vitamin_c",
    },
    "grapes": {
        "name": "Grapes", "plural": "Grapes", "image": "/images/grapes.jpg",
        "shelf": {"fresh": 5, "soon": 2, "spoiled": 0}, "price": 60,
        "place": "Fridge",
        "storage": ("Keep in the fridge", "Do not wash until you eat them."),
        "spoiled_tip": ("Past its best", "Mouldy or leaking grapes are not safe to eat."),
        "nutrients": {"potassium": 191, "vitamin_c": 3.2, "fibre": 0.9, "iron": 0.36, "calcium": 10, "protein": 0.7},
        "highlight": "potassium",
    },
    "mango": {
        "name": "Mango", "plural": "Mangoes", "image": "/images/mango.jpg",
        "shelf": {"fresh": 4, "soon": 1, "spoiled": 0}, "price": 50,
        "place": "Counter",
        "storage": ("Ripen on the counter", "Once soft, move it to the fridge."),
        "spoiled_tip": ("Past its best", "Mouldy or sour-smelling mango is not safe to eat."),
        "nutrients": {"vitamin_c": 36.4, "potassium": 168, "fibre": 1.6, "calcium": 11, "iron": 0.16, "protein": 0.8},
        "highlight": "vitamin_c",
    },
    "guava": {
        "name": "Guava", "plural": "Guavas", "image": "/images/guava.jpg",
        "shelf": {"fresh": 4, "soon": 1, "spoiled": 0}, "price": 30,
        "place": "Counter",
        "storage": ("Keep on the counter", "Move to the fridge once it smells sweet."),
        "spoiled_tip": ("Past its best", "Mouldy or very soft guava is not safe to eat."),
        "nutrients": {"vitamin_c": 228.3, "potassium": 417, "fibre": 5.4, "calcium": 18, "iron": 0.26, "protein": 2.6},
        "highlight": "vitamin_c",
    },
}

def _plural(name: str) -> str:
    low = name.lower()
    if low.endswith(("s", "ce")) or low in ("spinach", "okra", "lettuce", "cabbage"):
        return name
    if low.endswith(("o", "ch", "sh", "x")):
        return name + "es"
    if low.endswith("y") and low[-2:-1] not in "aeiou":
        return name[:-1] + "ies"
    return name + "s"


def food_info(key: str) -> dict:
    """Details for a food key. The 9 foods above have extra checked data (USDA values, safety rules, recipes);
    any other food the AI recognises (onion, bread, paneer...) gets a plain profile. Its days left and storage tip come from the
    AI answer of the scan; the values here are only the fallback."""
    if key in FOODS:
        return FOODS[key]
    name = " ".join(str(key or "food").replace("_", " ").split()).capitalize()
    return {"name": name, "plural": _plural(name), "image": None, "generic": True,
            "shelf": {"fresh": 5, "soon": 2, "spoiled": 0}, "price": 30, "place": "Cool place",
            "storage": ("Keep it cool and covered", "Check it every day and use it soon."),
            "spoiled_tip": ("Past its best", "Mouldy, slimy or bad-smelling food is not safe to eat."),
            "nutrients": {}, "highlight": None}


def is_food(key) -> bool:
    """A scanned item that can be saved: one of our 9 foods or any other produce the AI named."""
    return isinstance(key, str) and bool(key.strip())


STATUS_WORD = {"fresh": "Fresh", "soon": "Use soon", "spoiled": "Spoiled"}

# ---------------------------------------------------------------- nutrition
NUTRIENTS = {
    "iron": {"label": "Iron", "unit": "mg", "why": "Helps carry oxygen and fights tiredness.", "levels": [2.0, 1.0, 0.3]},
    "vitamin_c": {"label": "Vitamin C", "unit": "mg", "why": "Helps you fight colds and heal cuts.", "levels": [100, 30, 10]},
    "calcium": {"label": "Calcium", "unit": "mg", "why": "Keeps bones and teeth strong.", "levels": [80, 30, 10]},
    "fibre": {"label": "Fibre", "unit": "g", "why": "Helps digestion and keeps you full.", "levels": [4, 2.4, 1.5]},
    "potassium": {"label": "Potassium", "unit": "mg", "why": "Helps your muscles and heart.", "levels": [400, 300, 150]},
    "protein": {"label": "Protein", "unit": "g", "why": "Builds and repairs muscles.", "levels": [2.5, 1.5, 0.8]},
}


def nutrient_level(nutrient, value):
    hi, high, good = NUTRIENTS[nutrient]["levels"]
    if value >= hi:
        return "Very high"
    if value >= high:
        return "High"
    if value >= good:
        return "Good"
    return "A little"


# ---------------------------------------------------------------- recipes
RECIPES = [
    {"id": "tomato-soup", "title": "Tomato soup", "image": "/images/soup.jpg", "minutes": 20, "level": "Easy",
     "uses": ["tomato", "spinach"], "needs": ["Tomatoes", "Spinach", "Onion"], "tags": ["quick"],
     "steps": ["Chop tomatoes and onion.", "Cook in a little oil for 5 minutes.", "Add water and spinach, simmer 10 minutes.", "Blend and season with salt and pepper."]},
    {"id": "banana-pancakes", "title": "Banana pancakes", "image": "/images/pancakes.jpg", "minutes": 15, "level": "Easy",
     "uses": ["banana"], "needs": ["Banana", "Milk", "Eggs"], "tags": ["quick", "kids"],
     "steps": ["Mash 2 ripe bananas.", "Mix with 2 eggs and a splash of milk.", "Cook small pancakes on a hot pan, 1–2 minutes each side."]},
    {"id": "banana-smoothie", "title": "Banana smoothie", "image": "/images/smoothie.jpg", "minutes": 5, "level": "Very easy",
     "uses": ["banana"], "needs": ["Banana", "Milk", "Honey"], "tags": ["quick", "kids", "nocook"],
     "steps": ["Put a banana, a glass of milk and a spoon of honey in a blender.", "Blend for 30 seconds and drink."]},
    {"id": "fruit-salad", "title": "Fruit salad", "image": "/images/salad.jpg", "minutes": 10, "level": "Very easy",
     "uses": ["apple", "orange", "grapes", "banana"], "needs": ["Apple", "Orange", "Grapes", "Banana"], "tags": ["quick", "kids", "nocook"],
     "steps": ["Cut all the fruit into small pieces.", "Mix in a bowl with a squeeze of lemon.", "Eat right away or keep in the fridge for a day."]},
    {"id": "spinach-dal", "title": "Spinach dal", "image": "/images/spinach.jpg", "minutes": 30, "level": "Medium",
     "uses": ["spinach"], "needs": ["Spinach", "Dal", "Garlic"], "tags": [],
     "steps": ["Boil dal until soft.", "Fry garlic, add chopped spinach.", "Mix in the dal, add salt and simmer 5 minutes."]},
    {"id": "mango-lassi", "title": "Mango lassi", "image": "/images/mango.jpg", "minutes": 5, "level": "Very easy",
     "uses": ["mango"], "needs": ["Mango", "Curd"], "tags": ["quick", "kids", "nocook"],
     "steps": ["Blend mango pieces with curd and a little sugar.", "Serve cold."]},
    {"id": "carrot-halwa", "title": "Carrot halwa", "image": "/images/carrot.jpg", "minutes": 40, "level": "Medium",
     "uses": ["carrot"], "needs": ["Carrots", "Milk", "Sugar"], "tags": ["kids"],
     "steps": ["Grate carrots.", "Cook in milk until thick.", "Add sugar and a little ghee, stir 5 minutes."]},
    {"id": "guava-chaat", "title": "Guava chaat", "image": "/images/guava.jpg", "minutes": 5, "level": "Very easy",
     "uses": ["guava"], "needs": ["Guava", "Chaat masala"], "tags": ["quick", "nocook"],
     "steps": ["Cut guava into pieces.", "Sprinkle chaat masala and a little lemon."]},
]

# ---------------------------------------------------------------- medicines
KNOWN_MEDICINES = [
    "Amlodipine", "Atorvastatin", "Simvastatin", "Lovastatin", "Felodipine", "Nifedipine",
    "Warfarin", "Spironolactone", "Spironolactone + Furosemide", "Furosemide", "Lisinopril",
    "Enalapril", "Ramipril", "Losartan", "Fexofenadine", "Metformin", "Paracetamol",
    "Ibuprofen", "Aspirin", "Omeprazole", "Levothyroxine", "Cetirizine", "Amoxicillin",
    "Spiriva (Tiotropium)", "Ciprofloxacin", "Telmisartan", "Glimepiride", "Pantoprazole",
]

# Common brand names (mostly sold in India) -> what is inside. Used for typing suggestions and so the
# checked food rules below also catch a brand ("Allegra" is fexofenadine). Any other name goes to the AI reader.
BRANDS = {
    "Dolo 650": "Paracetamol", "Crocin": "Paracetamol", "Crocin Advance": "Paracetamol", "Calpol": "Paracetamol",
    "Pacimol": "Paracetamol", "Metacin": "Paracetamol", "Panadol": "Paracetamol", "Tylenol": "Paracetamol",
    "Zee Cold": "Paracetamol + Phenylephrine + Chlorphenamine",
    "Sinarest": "Paracetamol + Phenylephrine + Chlorphenamine",
    "D Cold Total": "Paracetamol + Phenylephrine + Chlorphenamine",
    "Vicks Action 500": "Paracetamol + Phenylephrine + Caffeine",
    "Saridon": "Paracetamol + Propyphenazone + Caffeine",
    "Combiflam": "Ibuprofen + Paracetamol", "Brufen": "Ibuprofen", "Advil": "Ibuprofen",
    "Disprin": "Aspirin", "Ecosprin": "Aspirin",
    "Pan 40": "Pantoprazole", "Pantocid": "Pantoprazole", "Omez": "Omeprazole",
    "Allegra": "Fexofenadine", "Cetzine": "Cetirizine", "Okacet": "Cetirizine", "Zyrtec": "Cetirizine",
    "Montair LC": "Montelukast + Levocetirizine", "Azithral": "Azithromycin", "Azee": "Azithromycin",
    "Augmentin": "Amoxicillin + Clavulanic Acid", "Mox": "Amoxicillin", "Ciplox": "Ciprofloxacin",
    "Glycomet": "Metformin", "Thyronorm": "Levothyroxine", "Eltroxin": "Levothyroxine",
    "Amlong": "Amlodipine", "Amlokind": "Amlodipine", "Atorva": "Atorvastatin", "Storvas": "Atorvastatin",
    "Lipitor": "Atorvastatin", "Telma": "Telmisartan", "Losar": "Losartan", "Aldactone": "Spironolactone",
    "Lasix": "Furosemide", "Meftal Spas": "Mefenamic Acid + Dicyclomine", "Ondem": "Ondansetron",
    "Avil": "Pheniramine",
}


def resolve_brand(name: str) -> str | None:
    """'dolo 650', 'Dolo-650 tablet', 'crocin advance' -> generic, else None."""
    n = " ".join(name.lower().replace("-", " ").split())
    best = None
    for brand, generic in BRANDS.items():
        b = brand.lower()
        if (n == b or n.startswith(b + " ")) and (best is None or len(b) > len(best[0])):
            best = (b, generic)
    return best[1] if best else None


# food keys that count as "leafy greens" or "high potassium" etc.
_POTASSIUM_FOODS = {"banana", "tomato", "orange", "spinach", "guava"}
_JUICE_FOODS = {"orange", "apple"}

# Each rule: (medicine names (lowercase, substring match), food keys, effect, caution, source)
INTERACTIONS = [
    (["atorvastatin", "simvastatin", "lovastatin"], {"grapefruit"},
     "Grapefruit can raise the amount of this medicine in your blood.",
     "Avoid grapefruit and grapefruit juice unless your doctor says it is fine.",
     "FDA: Grapefruit Juice and Some Drugs Don't Mix"),
    (["felodipine", "nifedipine"], {"grapefruit"},
     "Grapefruit can raise the amount of this medicine in your blood.",
     "Avoid grapefruit and grapefruit juice unless your doctor says it is fine.",
     "FDA: Grapefruit Juice and Some Drugs Don't Mix"),
    (["warfarin"], {"spinach"},
     "Spinach is rich in vitamin K, which can make this medicine work less well.",
     "Do not suddenly eat much more or much less spinach. Keep the amount steady.",
     "MedlinePlus: Warfarin (US National Library of Medicine)"),
    (["spironolactone"], _POTASSIUM_FOODS,
     "{food_plural} are high in potassium. With this medicine, potassium can build up in your blood.",
     "Do not eat lots of {food_lower} every day without asking your doctor.",
     "MedlinePlus: Spironolactone (US National Library of Medicine)"),
    (["lisinopril", "enalapril", "ramipril", "losartan", "telmisartan"], _POTASSIUM_FOODS,
     "{food_plural} are high in potassium. With this medicine, potassium can build up in your blood.",
     "Do not eat lots of {food_lower} every day without asking your doctor.",
     "MedlinePlus: ACE inhibitors and potassium (US National Library of Medicine)"),
    (["fexofenadine"], _JUICE_FOODS,
     "{food} juice can make this medicine work less well.",
     "Take it with water. Wait 4 hours before drinking {food_lower} juice.",
     "MedlinePlus: Fexofenadine (US National Library of Medicine)"),
]


def find_interaction(food_key, medicine):
    """Return dict(state=interaction|none|unknown, ...)."""
    med = medicine.strip().lower()
    brand_of = resolve_brand(medicine)
    if brand_of:  # a brand: match the rules on what is inside it
        med = brand_of.lower()
    def matches(m):
        m = m.lower()
        # exact, typed with a dose ("metformin 500 mg"), or a long enough start of the name ("spirono")
        return med == m or med.startswith(m + " ") or (len(med) >= 4 and m.startswith(med))

    known = any(matches(m) for m in KNOWN_MEDICINES)
    food = FOODS.get(food_key, {"name": food_key.title(), "plural": food_key.title()})
    for meds, foods, effect, caution, source in INTERACTIONS:
        if any(m in med for m in meds):
            known = True
            if food_key in foods:
                fmt = {"food": food["name"], "food_plural": food["plural"], "food_lower": food["plural"].lower()}
                return {"state": "interaction", "food": food["name"], "medicine": medicine.strip().title(),
                        "effect": effect.format(**fmt), "caution": caution.format(**fmt), "source": source}
    if not known:
        return {"state": "unknown", "food": food["name"], "medicine": medicine.strip()}
    return {"state": "none", "food": food["name"], "medicine": medicine.strip()}
