// Demo history for the weekly plan (not anyone's real data): three full weeks of the 4-day V-Taper split, then whatever a test adds for this week.
// "This week" is Mon 28 Dec 2026 to Sun 3 Jan 2027.
export const MON = "2026-12-28";
export const at = (n, h = 18) => { const d = new Date(2026, 11, 28 + n, h); return d }; // n days after Monday
export const dk = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
const s = (kg, ...reps) => reps.map(r => ({ reps: r, kg }));
const min = m => [{ min: m }];
// w = weeks ago. Incline climbs; squat hit the top of its range last time; Romanian deadlift fell short; lat pulldown has been stuck for five sessions.
export const DAYS = [
  w => [["Barbell incline bench press - medium grip", s(55 - 2.5 * w, 8, 8, 7, 7)], ["Machine shoulder (military) press", s(40, 11 - w, 10 - w, 10 - w)], ["Standing low-pulley deltoid raise", s(7.5, 16 - w, 15 - w, 14 - w, 13)], ["Lat pulldown", s(60, 9, 9, 8)], ["Dips", s(0, 10 - w, 9 - w, 8 - w)], ["Tricep pushdown", s(30, 13 - w, 12, 11)], ["Jump rope", min(15)]],
  w => [["Squat", w === 1 ? s(80, 10, 10, 10) : s(75, 9, 9, 8)], ["Romanian deadlift", w === 1 ? s(70, 10, 9, 8) : s(70, 9, 8, 8)], ["Leg extension", s(60, 14 - w, 12, 12)], ["Seated leg curl", s(50, 14 - w, 12, 11)], ["Calf press on the leg press machine", s(100, 14, 14, 13, 13 - w)], ["Cable crunch", s(35, 13, 12, 12 - w)], ["Hanging leg raise", s(0, 12 - w, 10)]],
  w => [["Lat pulldown", s(60, 9, 9, 8, 8)], ["Seated cable row", s(55, 11 - w, 10, 10)], ["Standing low-pulley deltoid raise", s(7.5, 16 - w, 15 - w, 14, 13)], ["Face pull", s(20, 16 - w, 15, 14)], ["EZ-bar curl", s(25, 11 - w, 10, 9)], ["Hammer curl", s(14, 11 - w, 10, 9)]],
  w => [["Deadlift", s(100 - 5 * w, 7, 6, 6)], ["Leg press", s(140, 11 - w, 10, 10)], ["Seated leg curl", s(50, 14 - w, 12, 12)], ["Lateral raise", s(8, 18 - w, 17, 16)], ["Calf raise", s(60, 14 - w, 13, 13, 12)], ["Hanging leg raise", s(0, 12 - w, 11, 10)], ["Walking, treadmill", min(20)]]];
export function seedPlan(done = {}, opt = {}) { // done: {planDay (0-3): days after Monday}
  const log = {}, sessions = [];
  const put = (i, n, w) => { const d = at(n), k = dk(d); log[k] = [...(log[k] || []), ...DAYS[i](w).map(([ex, sets], j) => ({ ex, sets, t: j + 1 }))]; if (opt.sessions !== false) sessions.push({ id: "s" + n, k, start: +d, end: +d + 42e5, dur: 4200, name: "Day " + (i + 1), rid: "p" + (i + 1), ex: DAYS[i](w).map(x => x[0]), sets: 20 }) };
  for (let w = opt.weeks ?? 3; w >= 1; w--) [0, 1, 3, 4].forEach((n, i) => { if (!(w === 1 && (opt.skipLast || []).includes(i))) put(i, n - 7 * w, w) });
  Object.entries(done).forEach(([i, n]) => put(+i, n, 0));
  sessions.sort((a, b) => a.start - b.start);
  return { log, sessions, routines: [], custom: [], fav: [], goals: { sets: 15, groups: 2, cardio: 20, days: 4 }, v: 3, plan: { id: "vtaper-4", start: "2026-12-07" }, physique: { id: "vtaper", up: 6, from: { Shoulders: 1, Back: 1, Chest: 1 }, set: "2026-12-07" }, ...(opt.extra || {}) };
}
