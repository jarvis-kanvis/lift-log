#!/usr/bin/env python3
"""Weekly coaching summary from the latest synced Lift Log data.

  summarize.py [file.json] [--weeks N] [--today YYYY-MM-DD] [--json]

Reads ~/gym-sync/<name>-latest.json by default; a manual Export backup works too. Same maths as the app: est. 1RM = weight x (1 + reps/30),
best working set per session; stalled = no new best in the last 3+ sessions; untrained = no direct sets for 10+ days."""
import argparse, json, os, sys
from collections import defaultdict
from datetime import date, datetime, timedelta
from pathlib import Path

HERE = Path(__file__).resolve().parent
WATCH = [("Side delts", ["Side delts"]), ("Lats", ["Lats"]), ("Upper back", ["Upper back"]), ("Chest", ["Upper chest", "Mid chest", "Lower chest"]), ("Rear delts", ["Rear delts"]),
         ("Quads", ["Quads"]), ("Hamstrings", ["Hamstrings"]), ("Calves", ["Calves"]), ("Biceps", ["Biceps"]), ("Triceps", ["Triceps"]), ("Abs", ["Abs"])]
GOAL_SETS = {"Side delts": 11, "Lats": 10}  # weekly sets the V-Taper plan asks for on its two priorities


def library():
    for p in (HERE / "ex.json", HERE.parent.parent / "data/ex.json", Path.home() / "gym-lite/data/ex.json"):
        if p.exists():
            return {r[1]: {"kind": r[2], "m": r[4], "sec": r[5]} for r in json.loads(p.read_text(encoding="utf-8"))}
    return {}


num = lambda v: float(v) if isinstance(v, (int, float)) and not isinstance(v, bool) else 0.0
fmt = lambda v: f"{v:.1f}".rstrip("0").rstrip(".")
day = lambda s: date.fromisoformat(s)
sd = lambda d: f"{d.day} {d:%b}"


def slope_per_week(pts):  # least squares; None until there are 3 points over 2+ weeks
    if len(pts) < 3 or (pts[-1][0] - pts[0][0]).days < 14:
        return None
    xs, ys = [(d - pts[0][0]).days / 7 for d, _ in pts], [v for _, v in pts]
    mx, my = sum(xs) / len(xs), sum(ys) / len(ys)
    return sum((x - mx) * (y - my) for x, y in zip(xs, ys)) / sum((x - mx) ** 2 for x in xs)


def analyse(d, today, weeks=4):
    lib = library(); lib.update({n: {"kind": "c" if "Cardio" in (m or []) else "w", "m": m or [], "sec": []} for n, m in d.get("custom", []) if n not in lib})
    days, cardio, last, lifts, sets7 = [], defaultdict(float), {}, defaultdict(list), defaultdict(int)
    for k in sorted(d["log"]):
        try:
            dt = day(k)
        except ValueError:
            continue
        ents = [e for e in d["log"][k] or [] if e.get("sets")]
        if dt > today or not ents:
            continue
        days.append(dt); by = defaultdict(list)
        for e in ents:
            info = lib.get(e["ex"], {"kind": "c" if "min" in e["sets"][0] else "w", "m": [], "sec": []})
            if info["kind"] != "w":
                if info["kind"] == "c":
                    cardio[dt] += sum(num(s.get("min")) for s in e["sets"])
                continue
            ws = [s for s in e["sets"] if not s.get("w")]
            by[e["ex"]] += ws
            for m in info["m"]:
                last[m] = dt
                if (today - dt).days < 7:
                    sets7[m] += len(ws)
        for ex, ws in by.items():
            if ws:
                lifts[ex].append((dt, ws))
    mon = today - timedelta(days=today.weekday())
    goal = int(num((d.get("goals") or {}).get("days")) or 4)
    plan = d.get("plan") or {}
    adh = [{"week": mon - timedelta(weeks=i), "days": sum(1 for x in days if mon - timedelta(weeks=i) <= x < mon - timedelta(weeks=i - 1))} for i in range(weeks)]

    prs, stalls, trends = [], [], []
    for ex, ses in lifts.items():
        kg = sum(any(num(s.get("kg")) > 0 for s in ws) for _, ws in ses) * 2 >= len(ses)
        score = (lambda s: num(s.get("kg")) * (1 + min(num(s.get("reps")), 30) / 30) if num(s.get("reps")) > 1 else num(s.get("kg")) * num(s.get("reps"))) if kg else (lambda s: num(s.get("reps")))
        pts, best = [], 0.0
        for dt, ws in ses:
            top = max(ws, key=score); v = score(top)
            if v <= 0:
                continue
            if best and v > best * 1.0005 and (today - dt).days < 7:
                prs.append({"ex": ex, "day": dt, "set": (f"{fmt(num(top.get('kg')))} kg x " if num(top.get("kg")) else "") + f"{fmt(num(top.get('reps')))} reps", "gain": v / best - 1})
            best = max(best, v); pts.append((dt, v))
        if not pts:
            continue
        if len(pts) >= 4 and (today - pts[-1][0]).days <= 21:
            before = max(v for _, v in pts[:-3])
            if max(v for _, v in pts[-3:]) <= before * 1.005:
                at = next(i for i, (_, v) in enumerate(pts) if v >= max(x for _, x in pts) * .995)
                stalls.append({"ex": ex, "sessions": len(pts) - 1 - at, "since": pts[at][0], "slipping": pts[-1][1] < before * .95})
        recent = [p for p in pts if (today - p[0]).days <= 28]
        if len(recent) >= 2 and (recent[-1][0] - recent[0][0]).days >= 7:
            trends.append({"ex": ex, "pct": recent[-1][1] / recent[0][1] - 1, "n": len(recent)})
    prs = list({p["ex"]: p for p in sorted(prs, key=lambda p: p["gain"])}.values())[::-1]  # best one per lift
    lag = []
    for name, ms in WATCH:
        l = max((last[m] for m in ms if m in last), default=None); n = sum(sets7[m] for m in ms); gap = (today - l).days if l else None
        want = GOAL_SETS.get(name)
        if gap is None or gap >= 10 or (want and n < want * .6):
            lag.append({"muscle": name, "gap": gap, "sets7": n, "goal": want})
    body = sorted((b for b in d.get("body") or [] if b.get("k") and b["k"] <= today.isoformat()), key=lambda b: b["k"])

    def trend(key):
        p = [(day(b["k"]), num(b[key])) for b in body if num(b.get(key))]
        return {"now": p[-1][1], "last": p[-1][0], "change": p[-1][1] - p[0][1], "since": p[0][0], "per_week": slope_per_week([x for x in p if (today - x[0]).days <= 56])} if p else None
    hab = d.get("habits") or {}; wk = [(today - timedelta(days=i)).isoformat() for i in range(7)]
    return {"today": today, "days_total": len(days), "last_trained": days[-1] if days else None, "goal_days": goal, "plan": plan.get("id") or None, "adherence": adh,
            "cardio7": sum(v for k, v in cardio.items() if (today - k).days < 7), "cardio7_sessions": sum(1 for k in cardio if (today - k).days < 7),
            "prs": prs, "stalls": sorted(stalls, key=lambda s: -s["sessions"]), "trends": sorted(trends, key=lambda t: -t["pct"]), "lagging": lag,
            "weight": trend("kg"), "waist": trend("waist"), "steps7": sum(1 for k in wk if (hab.get(k) or {}).get("steps")), "protein7": sum(1 for k in wk if (hab.get(k) or {}).get("protein"))}


def advice(a):
    out, w, b = [], a["waist"], a["weight"]
    if a["last_trained"] is None:
        return ["No workouts logged yet."]
    if (a["today"] - a["last_trained"]).days >= 5:
        out.append(f"{(a['today'] - a['last_trained']).days} days without training. Get one session in first.")
    for s in a["stalls"][:2]:
        out.append(f"{s['ex']}: " + ("go 10% lighter once, then build back." if s["sessions"] >= 4 or s["slipping"] else "hold the weight and win one rep."))
    if a["lagging"]:
        out.append("Bring up " + ", ".join(x["muscle"].lower() for x in a["lagging"][:3]) + " first.")
    if a["cardio7_sessions"] < 2:
        out.append(f"Cardio: {a['cardio7_sessions']} of 2 sessions in the last 7 days.")
    if not w:
        out.append("No waist check-in yet. It's the one number that shows the fat loss.")
    elif (a["today"] - w["last"]).days >= 8:
        out.append(f"Waist check-in is {(a['today'] - w['last']).days} days old.")
    elif w["per_week"] is not None and w["per_week"] > -.1:
        out.append("Waist isn't dropping: add 2,000 steps a day or cut about 200 kcal.")
    if b and b["per_week"] is not None and b["per_week"] < -.7:
        out.append("Weight is dropping fast: eat about 200 kcal more to keep muscle.")
    return out or ["On track. Keep going."]


def report(a, src, pushed):
    L = [f"LIFT LOG WEEKLY REVIEW, {a['today']:%a} {sd(a['today'])} {a['today'].year}", f"Data: {src}" + (f" (last push {pushed})" if pushed else ""), ""]
    adh = a["adherence"]
    L += ["ADHERENCE"] + [f"  {'This week' if i == 0 else 'Last week' if i == 1 else 'Week of ' + sd(w['week'])}: {w['days']} of {a['goal_days']} training days" for i, w in enumerate(adh)]
    L += [f"  Last trained: {sd(a['last_trained']) if a['last_trained'] else 'never'}. {a['days_total']} training days in total.",
          f"  Last 7 days: cardio {fmt(a['cardio7'])} min in {a['cardio7_sessions']} session{'' if a['cardio7_sessions'] == 1 else 's'}, steps goal {a['steps7']}/7, protein goal {a['protein7']}/7 (ticked by hand)", ""]
    L += ["RECORDS, LAST 7 DAYS"] + ([f"  {p['ex']}: {p['set']} (+{p['gain'] * 100:.0f}%), {sd(p['day'])}" + (". Big jump: check it's the same equipment" if p["gain"] > .3 else "") for p in a["prs"]] or ["  None"]) + [""]
    L += ["LAGGING MUSCLES"] + ([f"  {x['muscle']}: " + ("never trained directly" if x["gap"] is None else f"last trained {x['gap']} days ago, {x['sets7']} sets in 7 days") + (f" (plan: {x['goal']})" if x["goal"] else "") for x in a["lagging"]] or ["  None"]) + [""]
    L += ["STALLED LIFTS"] + ([f"  {s['ex']}: no new best in {s['sessions']} sessions, since {sd(s['since'])}" + (", slipping" if s["slipping"] else "") for s in a["stalls"]] or ["  None"]) + [""]
    if a["trends"]:
        L += ["STRENGTH, LAST 4 WEEKS (est. 1RM)"] + [f"  {t['ex']}: {t['pct'] * 100:+.0f}% over {t['n']} sessions" for t in a["trends"][:8]] + [""]
    L += ["BODY"]
    for key, name, u in (("weight", "Weight", "kg"), ("waist", "Waist", "cm")):
        b = a[key]
        L.append(f"  {name}: " + ("no check-in yet" if not b else f"{fmt(b['now'])} {u} on {sd(b['last'])}" + (f", {b['change']:+.1f} since {sd(b['since'])}" if b["since"] != b["last"] else "") + (f", {b['per_week']:+.2f} a week" if b["per_week"] is not None else "")))
    return "\n".join(L + ["", "DO NEXT"] + ["  - " + x for x in advice(a)])


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description="Weekly coaching summary from Lift Log data"); root = Path(os.environ.get("GYM_SYNC_DIR", Path.home() / "gym-sync"))
    ap.add_argument("file", nargs="?", default=str(next(iter(sorted(root.glob("*-latest.json"))), root / "log-latest.json"))); ap.add_argument("--weeks", type=int, default=4); ap.add_argument("--today"); ap.add_argument("--json", action="store_true")
    o = ap.parse_args()
    try:
        d = json.loads(Path(o.file).read_text(encoding="utf-8")); d = d.get("data", d) if "log" not in d else d; d["log"]
    except FileNotFoundError:
        sys.exit(f"No synced data yet: {o.file} doesn't exist. Turn on Coach sync in the app, or pass an exported backup.")
    except (ValueError, KeyError, AttributeError):
        sys.exit(f"{o.file} isn't a Lift Log backup.")
    pushed = None
    if Path(o.file).name.endswith("-latest.json"):
        try:
            pushed = datetime.fromisoformat(json.loads((Path(o.file).parent / "last-push.json").read_text())["at"]).strftime("%-d %b %H:%M")
        except (OSError, ValueError, KeyError):
            pass
    a = analyse(d, day(o.today) if o.today else date.today(), max(1, o.weeks))
    print(json.dumps(a, default=str, indent=1) if o.json else report(a, o.file, pushed))
