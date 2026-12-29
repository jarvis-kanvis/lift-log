// Demo history for the coach (not anyone's real data): 12 weeks of a 3-day split, seen on Wed 30 Dec 2026, 18:00.
// Chest and shoulders climb, rows are stuck, leg day was skipped three times and calves were never trained.
export const NOW = new Date(2026, 11, 30, 18, 0, 0);
export const key = n => { const d = new Date(NOW); d.setDate(d.getDate() - n); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0") };
const sets = (kg, ...reps) => reps.map(r => ({ reps: r, kg }));
const R = (id, name, items) => ({ id, name, items: items.map(([ex, s, lo, hi]) => ({ ex, sets: s, reps: lo, repsMax: hi })) });
export const ROUTINES = [
  R("rA", "Push day", [["Bench press", 3, 6, 10], ["Overhead press", 3, 6, 10], ["Lateral raise", 3, 10, 15], ["Tricep pushdown", 3, 10, 15]]),
  R("rB", "Pull day", [["Barbell row", 3, 6, 10], ["Lat pulldown", 3, 8, 12], ["Pull-ups", 3, 5, 12], ["Bicep curl", 3, 10, 15]]),
  R("rC", "Leg day", [["Squat", 3, 5, 8], ["Romanian deadlift", 3, 6, 10], ["Leg curl", 3, 10, 15], ["Crunches", 3, 10, 20]])];
export function seed() {
  const log = {}, sessions = [];
  const add = (ago, r, ents) => { const k = key(ago); log[k] = ents.map(([ex, s], i) => ({ ex, sets: s, t: i + 1 }));
    const start = new Date(k + "T18:00").getTime(); sessions.push({ id: "s" + ago, k, start, end: start + 36e5, dur: 3600, name: r.name, rid: r.id, ex: ents.map(e => e[0]), sets: ents.reduce((a, e) => a + e[1].length, 0) }) };
  for (let w = 11; w >= 0; w--) { // week w: Mon = 2 + 7w days ago, Wed = 7w, Fri = 7w - 2
    const i = 11 - w, dbl = (base, step) => [base + step * Math.floor(i / 2), i % 2 ? 9 : 7]; // two weeks per weight: 7 reps, then 9
    const [b, br] = dbl(60, 2.5), [o, or] = dbl(35, 1.25);
    add(2 + 7 * w, ROUTINES[0], [["Bench press", sets(b, br, br, br - 1)], ["Overhead press", sets(o, or, or - 1, or - 1)], ["Lateral raise", sets(8 + Math.floor(i / 4), 12, 12, 11)], ["Tricep pushdown", sets(20 + 2.5 * Math.floor(i / 3), 12, 11, 10)]]);
    if (w > 0) add(7 * w, ROUTINES[1], [["Barbell row", i < 5 ? sets(50 + 2.5 * i, 8, 8, 7) : sets(60, 8, 7, 7)], ["Lat pulldown", sets(55, 10, 9, 9)], ["Pull-ups", sets(0, 5 + Math.min(3, Math.floor(i / 2)), 5, 4)], ["Bicep curl", sets(25, 12, 11, 10)]]);
    if (w >= 4) add(7 * w - 2, ROUTINES[2], [["Squat", sets(80 + 2.5 * i, 6, 6, 5)], ["Romanian deadlift", sets(70 + 2.5 * i, 8, 8, 8)], ["Leg curl", sets(35, 12, 12, 10)], ["Crunches", sets(0, 15, 15, 15)]]);
  }
  sessions.sort((a, b) => a.start - b.start);
  return { log, sessions, routines: JSON.parse(JSON.stringify(ROUTINES)), custom: [], fav: [], goals: { sets: 12, groups: 3, cardio: 20, days: 2 }, v: 3 };
}
