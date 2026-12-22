#!/usr/bin/env python3
"""Build data/ex.json (catalogue) and data/how.json (instructions) from free-exercise-db.

Source: yuhonas/free-exercise-db (Unlicense / public domain), copied to tools/free-exercise-db.json.
v1 names (tools/v1-map.json) are kept as the display names of their exercises so old logs keep working.

Catalogue row: [id, name, kind, equipment, muscles, secondary, level, flags, alt]
  kind: w = sets of reps x kg, c = cardio minutes, s = stretch minutes
  muscles: our muscle names that count as "trained"; secondary: helpers (shown, not counted)
  flags: 1 = popular (v1 classic), 2 = has image, 4 = isolation (one joint; used to scale weight suggestions)
  alt: the original database name when we show a shorter one
"""
import json, os, re

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
src = json.load(open(os.path.join(HERE, "free-exercise-db.json")))
v1 = json.load(open(os.path.join(HERE, "v1-map.json")))

# v1 classic name -> (database id, v1 muscle list) — v1 muscle lists come from the old index.html
V1_MUSCLES = {
 "Bench press":["Mid chest","Triceps","Front delts"],"Incline dumbbell press":["Upper chest","Front delts"],"Decline press":["Lower chest"],"Chest fly":["Mid chest"],"Dips":["Lower chest","Triceps"],"Push-ups":["Mid chest","Triceps"],
 "Pull-ups":["Lats","Biceps"],"Lat pulldown":["Lats","Biceps"],"Barbell row":["Upper back","Lats"],"Seated cable row":["Upper back","Lats"],"Shrugs":["Traps"],"Deadlift":["Lower back","Hamstrings","Glutes"],"Back extension":["Lower back"],
 "Overhead press":["Front delts","Triceps"],"Lateral raise":["Side delts"],"Rear delt fly":["Rear delts"],"Face pull":["Rear delts","Traps"],
 "Bicep curl":["Biceps"],"Hammer curl":["Biceps","Forearms"],"Tricep pushdown":["Triceps"],"Skull crushers":["Triceps"],"Wrist curl":["Forearms"],
 "Crunches":["Abs"],"Plank":["Abs"],"Hanging leg raise":["Abs"],"Russian twist":["Obliques"],"Side plank":["Obliques"],
 "Squat":["Quads","Glutes"],"Leg press":["Quads","Glutes"],"Lunges":["Quads","Glutes"],"Leg extension":["Quads"],"Romanian deadlift":["Hamstrings","Glutes"],"Leg curl":["Hamstrings"],"Hip thrust":["Glutes"],"Calf raise":["Calves"],"Adductor machine":["Adductors"],
 "Treadmill":["Cardio"],"Cycling":["Cardio"],"Rowing machine":["Cardio"],"Stair climber":["Cardio"],"Running":["Cardio"],"Jump rope":["Cardio"],
}
classic = {}
for name, info in v1.items():
    i = re.sub(r"^img/|_0\.jpg$", "", info["img"][0])
    classic[i] = name

def chest(n):
    n = n.lower()
    if "incline" in n: return "Upper chest"
    if "decline" in n or "dip" in n: return "Lower chest"
    return "Mid chest"

def delts(n):
    n = n.lower()
    if re.search(r"rear|reverse fl|face pull|pull apart|back fl|bent over.*(lateral|raise)|external rotation|lying.*lateral", n): return "Rear delts"
    if re.search(r"lateral|side raise|upright row|deltoid raise|iron cross|scaption", n): return "Side delts"
    return "Front delts"

def mus(m, n):
    return {
        "abdominals": "Abs", "abductors": "Abductors", "adductors": "Adductors", "biceps": "Biceps",
        "calves": "Calves", "chest": chest(n), "forearms": "Forearms", "glutes": "Glutes",
        "hamstrings": "Hamstrings", "lats": "Lats", "lower back": "Lower back", "middle back": "Upper back",
        "neck": "Traps", "quadriceps": "Quads", "shoulders": delts(n), "traps": "Traps", "triceps": "Triceps",
    }[m]

def obliques(n, ms):
    # the database has no obliques; twists, side bends and side planks are oblique work
    if re.search(r"twist|side bend|oblique|side bridge|side plank|woodchop|wood chop|russian|windmill|bicycle|saxon", n.lower()) and "Abs" in ms:
        return ["Obliques" if m == "Abs" else m for m in ms]
    return ms

def uniq(xs):
    out = []
    for x in xs:
        if x not in out: out.append(x)
    return out

# Sentence case: first letter up, the rest lower, but keep acronyms (EZ, SMR, JM, IT), single-letter shapes (T-bar, V-bar)
# and proper names (Arnold press, Romanian deadlift, Smith machine…).
PROPER = {"arnold", "zottman", "romanian", "russian", "turkish", "bulgarian", "smith", "jefferson", "bradford", "rocky",
          "cuban", "saxon", "pallof", "atlas", "gironda", "zercher", "hindu", "spider", "yates", "scott", "anderson", "svend"}
def sentence(n):
    out, first = [], not n[0].isdigit()  # "3/4 sit-up": the number is the first word
    for tok in re.split(r"([A-Za-z][A-Za-z']*)", n):
        if not tok or not tok[0].isalpha(): out.append(tok); continue
        if len(tok) >= 2 and tok.isupper(): out.append(tok)            # acronym
        elif len(tok) == 1 and tok.isupper() and not first: out.append(tok)  # T-bar, V-bar
        elif tok.lower() in PROPER: out.append(tok.capitalize())
        elif first: out.append(tok[0].upper() + tok[1:].lower())
        else: out.append(tok.lower())
        first = False
    return "".join(out)

EQUIP = {None: "none", "body only": "body", "e-z curl bar": "ez bar", "kettlebells": "kettlebell",
         "exercise ball": "ball", "medicine ball": "med ball", "foam roll": "foam roller"}

rows, how = [], {}
for x in src:
    i, n = x["id"], x["name"]
    cat = x["category"]
    kind = "c" if cat == "cardio" else "s" if cat == "stretching" else "w"
    if i in classic:
        name = classic[i]
        ms = V1_MUSCLES[name]
        sec = [m for m in uniq(mus(s, n) for s in x["secondaryMuscles"]) if m not in ms]
        flags = 1
        alt = n
    else:
        name = sentence(n)
        ms = obliques(n, uniq(mus(m, n) for m in x["primaryMuscles"]))
        sec = [m for m in uniq(mus(s, n) for s in x["secondaryMuscles"]) if m not in ms]
        if kind == "c": sec, ms = [], ["Cardio"]
        flags = 0
        alt = n if name != n else ""  # original name, so entries saved under it get renamed in the app
    if x["images"]: flags |= 2
    if x.get("mechanic") == "isolation": flags |= 4
    eq = EQUIP.get(x["equipment"], x["equipment"])
    rows.append([i, name, kind, eq, ms, sec, x["level"][0], flags, alt])
    if x["instructions"]: how[i] = x["instructions"]

# a few everyday cardio activities the database lacks
for i, name in [("x_walk", "Walking (outdoor)"), ("x_run", "Running (outdoor)"), ("x_swim", "Swimming"),
                ("x_hiit", "HIIT / circuit"), ("x_sport", "Sports (football, padel…)"), ("x_hike", "Hiking")]:
    rows.append([i, name, "c", "none", ["Cardio"], [], "b", 0, ""])

names = [r[1] for r in rows]
dup = {n for n in names if names.count(n) > 1}
assert not dup, dup
rows.sort(key=lambda r: r[1].lower())
os.makedirs(os.path.join(ROOT, "data"), exist_ok=True)
json.dump(rows, open(os.path.join(ROOT, "data", "ex.json"), "w"), separators=(",", ":"), ensure_ascii=False)
json.dump(how, open(os.path.join(ROOT, "data", "how.json"), "w"), separators=(",", ":"), ensure_ascii=False)
print(len(rows), "exercises;", len(how), "with instructions")
