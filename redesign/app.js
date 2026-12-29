"use strict";
/* Lift Log design preview. Sample data only: everything lives in memory and resets on reload.
   It never touches localStorage, the live app's data, or the network (apart from its own files). */
(() => {
const $ = (s, r = document) => r.querySelector(s), esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const P = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const I = {
  today: P('<path d="M3 12h2M19 12h2M8 12h8"/><rect x="5" y="7" width="3" height="10" rx="1.2"/><rect x="16" y="7" width="3" height="10" rx="1.2"/>'),
  plan: P('<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M9 3v4M15 3v4"/>'), progress: P('<path d="M4 5l8 15 8-15M7.5 5l4.500 8.500L16.500 5"/>'),
  history: P('<path d="M4.500 8A8.500 8.500 0 1 1 3.500 12M4 4v4h4M12 8v4.500l3 2"/>'), coach: P('<path d="M5 5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-7l-5 4v-4H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z"/><path d="M8 11.200l2.600 2.300L16 9"/>'),
  gear: P('<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.700"/><circle cx="8" cy="17" r="2.700"/>'), chev: P('<path d="M9 5l7 7-7 7"/>').replace("<svg", '<svg class="chev"'), back: P('<path d="M15 5l-7 7 7 7"/>'),
  check: P('<path d="M5 12.500l4.500 4.500L19 7.500" stroke-width="2.600"/>'), x: P('<path d="M6 6l12 12M18 6L6 18"/>'), dots: P('<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3.200"/>'), plus: P('<path d="M12 5v14M5 12h14" stroke-width="2.600"/>'), minus: P('<path d="M5 12h14" stroke-width="2.600"/>'),
  move: P('<path d="M4 8h13M13 4l4 4-4 4M20 16H7M11 12l-4 4 4 4"/>'), star: P('<path d="M12 4l2.400 5.200 5.600.700-4.100 3.900 1.100 5.600L12 16.600l-5 2.800 1.100-5.600L4 9.900l5.600-.700z"/>'), up: P('<path d="M12 19V6M6 11l6-6 6 6" stroke-width="2.600"/>')
};

// ------------------------------------------------------------ sample data (Wednesday 3 Feb 2027, week 6 of 13)
const D0 = "2026-12-28", TODAY = "2027-02-03";
const dt = k => new Date(k + "T12:00:00"), key = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const add = (k, n) => { const d = dt(k); d.setDate(d.getDate() + n); return key(d) }, diff = (a, b) => Math.round((dt(a) - dt(b)) / 864e5);
const fd = (k, o) => dt(k).toLocaleDateString("en-GB", o), wd = k => fd(k, { weekday: "long" }), sd = k => fd(k, { day: "numeric", month: "short" });
const when = k => k === TODAY ? "today" : k === add(TODAY, 1) ? "tomorrow" : wd(k), ago = k => { const n = diff(TODAY, k); return n === 0 ? "today" : n === 1 ? "yesterday" : n < 14 ? n + " days ago" : Math.round(n / 7) + " weeks ago" };
const DATES = [["12-28", "01-04", "01-12", "01-18", "01-26", "02-01"], ["12-29", "01-11", "01-20", "01-28"], ["12-31", "01-07", "01-14", "01-22", "01-30"], ["01-02", "01-09", "01-16", "01-25"]].map(a => a.map(x => (x > "06" ? "2026-" : "2027-") + x));
const wCh = v => `width:${Math.max(1, String(v).replace(".", "").length) + (String(v).includes(".") ? .6 : 0) + .3}ch`;
const L = {}; // id, name, photo, equipment, muscles, sets, rest, lo, hi, days, history [kg,reps] per session, next [kg,reps,tag,why], cues
const lift = (id, name, img, eq, m, sets, rest, lo, hi, days, hist, next, cues) => { const ds = days.flatMap(d => DATES[d]).sort(); L[id] = { id, name, img, eq, m, sets, rest, lo, hi, step: eq === "db" ? 2 : 2.5, hist: hist.map((x, i) => ({ k: ds[i], kg: x[0], reps: x[1] })), next: { kg: next[0], reps: next[1], tag: next[2], why: next[3] }, cues } };
const rep = "Same weight, one more rep than last time.", bump = "You hit the top of the range on every set, so the weight goes up.";
lift("incline", "Incline barbell press", "Barbell_Incline_Bench_Press_-_Medium_Grip", "bar", ["Upper chest", "Front delts", "Triceps"], 4, 150, 6, 10, [0], [[50, 6], [50, 7], [50, 8], [50, 10], [52.5, 7], [52.5, 8]], [52.5, 9, "+1 rep", rep], ["Bench at about 30°.", "Bar to the upper chest, elbows slightly tucked.", "Press up and slightly back."]);
lift("ohp", "Machine shoulder press", "Machine_Shoulder_Military_Press", "stack", ["Front delts", "Side delts", "Triceps"], 3, 120, 8, 12, [0], [[37.5, 9], [37.5, 10], [40, 9], [40, 10], [40, 12], [42.5, 9]], [42.5, 10, "+1 rep", rep], ["Seat so the handles start at shoulder height.", "Press up without locking hard.", "Lower for two seconds."]);
lift("cablelat", "Cable lateral raise", "Standing_Low-Pulley_Deltoid_Raise", "stack", ["Side delts"], 4, 60, 12, 20, [0, 2], [[5, 12], [5, 13], [5, 14], [5, 15], [5, 17], [5, 18], [5, 19], [5, 20], [7.5, 12], [7.5, 13], [7.5, 14]], [7.5, 15, "+1 rep", rep], ["Cable behind you, soft elbow.", "Lift out to the side, not forward.", "Stop at shoulder height."]);
lift("pulldown", "Lat pulldown", "Wide-Grip_Lat_Pulldown", "stack", ["Lats", "Upper back", "Biceps"], 4, 120, 8, 12, [0, 2], [[55, 9], [55, 10], [55, 11], [55, 12], [57.5, 9], [57.5, 10], [57.5, 12], [60, 9], [60, 10], [60, 11], [60, 12]], [62.5, 9, "+2.5 kg", bump], ["Hands just outside shoulder width.", "Pull elbows down to your ribs.", "Let the lats stretch at the top."]);
lift("dips", "Dips", "Dips_-_Triceps_Version", "body", ["Lower chest", "Triceps"], 3, 120, 6, 12, [0], [[0, 6], [0, 7], [0, 7], [0, 8], [0, 9], [0, 10]], [0, 11, "+1 rep", rep], ["Shoulders down before you start.", "Lower until upper arms are level.", "Press up without swinging."]);
lift("pushdown", "Tricep pushdown", "Triceps_Pushdown", "stack", ["Triceps"], 3, 75, 10, 15, [0], [[30, 10], [30, 12], [30, 15], [32.5, 11], [32.5, 12], [32.5, 13]], [32.5, 14, "+1 rep", rep], ["Elbows pinned to your sides.", "Push down until arms are straight.", "Only the forearms move."]);
lift("squat", "Squat", "Barbell_Squat", "bar", ["Quads", "Glutes"], 3, 180, 6, 10, [1], [[57.5, 10], [60, 8], [60, 10], [62.5, 10]], [65, 8, "+2.5 kg", bump], ["Brace before every rep.", "Sit down between your hips, knees over toes.", "Drive the floor away."]);
lift("rdl", "Romanian deadlift", "Romanian_Deadlift", "bar", ["Hamstrings", "Glutes", "Lower back"], 3, 150, 8, 12, [1], [[57.5, 10], [60, 8], [60, 8], [60, 9]], [60, 10, "+1 rep", rep], ["Soft knees, bar close to your legs.", "Push hips back until you feel the stretch.", "Stand up by squeezing the glutes."]);
lift("legext", "Leg extension", "Leg_Extensions", "stack", ["Quads"], 3, 75, 10, 15, [1], [[50, 14], [55, 10], [55, 11], [55, 12]], [55, 13, "+1 rep", rep], ["Pad just above your feet.", "Straighten fully and pause.", "Lower for two seconds."]);
lift("legcurl", "Seated leg curl", "Seated_Leg_Curl", "stack", ["Hamstrings"], 3, 75, 10, 15, [1, 3], [[55, 10], [55, 11], [55, 12], [55, 11], [55, 12], [55, 11], [55, 11], [55, 11]], [47.5, 12, "Lighter once", "No new best in 4 sessions. One lighter day, then build back up."], ["Knees in line with the pivot.", "Curl all the way back.", "Slow on the way up."]);
lift("calfpress", "Leg press calf press", "Calf_Press_On_The_Leg_Press_Machine", "stack", ["Calves"], 4, 60, 10, 15, [1], [[95, 13], [100, 12], [100, 14], [105, 12]], [105, 13, "+1 rep", rep], ["Balls of the feet on the edge.", "Full stretch at the bottom.", "Pause at the top."]);
lift("crunch", "Cable crunch", "Cable_Crunch", "stack", ["Abs"], 3, 60, 10, 15, [1], [[30, 13], [30, 15], [35, 11], [35, 12]], [35, 13, "+1 rep", rep], ["Hips stay still.", "Curl your ribs to your hips.", "Breathe out on the way down."]);
lift("legraise", "Hanging leg raise", "Hanging_Leg_Raise", "body", ["Abs"], 2, 60, 8, 15, [1, 3], [[0, 8], [0, 8], [0, 9], [0, 9], [0, 10], [0, 10], [0, 11], [0, 11]], [0, 12, "+1 rep", rep], ["No swinging.", "Curl the hips up, not just the legs.", "Lower slowly."]);
lift("row", "Seated cable row", "Seated_Cable_Rows", "stack", ["Upper back", "Lats", "Biceps"], 3, 120, 8, 12, [2], [[45, 11], [47.5, 9], [47.5, 11], [50, 9], [50, 10]], [50, 11, "+1 rep", rep], ["Chest tall.", "Pull to your belly button.", "Reach forward between reps."]);
lift("facepull", "Face pull", "Face_Pull", "stack", ["Rear delts", "Traps"], 3, 60, 12, 20, [2], [[15, 13], [15, 15], [15, 17], [15, 20], [17.5, 13]], [17.5, 14, "+1 rep", rep], ["Rope at eye height.", "Pull to your ears, elbows high.", "Turn the hands back at the end."]);
lift("ezcurl", "EZ-bar curl", "EZ-Bar_Curl", "ez", ["Biceps"], 3, 75, 8, 12, [2], [[22.5, 9], [22.5, 10], [22.5, 12], [25, 8], [25, 9]], [25, 10, "+1 rep", rep], ["Elbows by your sides.", "Curl without leaning back.", "Lower for two seconds."]);
lift("hammer", "Hammer curl", "Hammer_Curls", "db", ["Biceps", "Forearms"], 3, 75, 8, 12, [2], [[12, 11], [14, 8], [14, 9], [14, 10], [14, 11]], [14, 12, "+1 rep", rep], ["Palms face each other.", "Keep the upper arms still.", "One slow count down."]);
lift("deadlift", "Deadlift", "Barbell_Deadlift", "bar", ["Glutes", "Hamstrings", "Lower back"], 3, 180, 5, 8, [3], [[72.5, 6], [75, 6], [77.5, 6], [80, 6]], [80, 7, "+1 rep", rep], ["Bar over mid-foot.", "Take the slack out, then push the floor.", "Lock out tall, don't lean back."]);
lift("legpress", "Leg press", "Leg_Press", "stack", ["Quads", "Glutes"], 3, 150, 8, 12, [3], [[110, 10], [110, 12], [115, 9], [115, 11]], [115, 12, "+1 rep", rep], ["Feet shoulder width.", "Lower until knees reach 90°.", "Don't lock the knees."]);
lift("latraise", "Lateral raise", "Side_Lateral_Raise", "db", ["Side delts"], 3, 60, 15, 20, [3], [[8, 15], [8, 17], [8, 18], [8, 20]], [10, 15, "+2 kg", bump], ["Soft elbows.", "Lead with the elbows.", "Stop at shoulder height."]);
lift("calfraise", "Calf raise", "Standing_Calf_Raises", "stack", ["Calves"], 4, 60, 10, 15, [3], [[60, 12], [60, 14], [65, 11], [65, 13]], [65, 14, "+1 rep", rep], ["Full stretch at the bottom.", "Rise onto the big toe.", "Pause at the top."]);
const CARDIO = { rope: { id: "rope", name: "Jump rope", img: "Rope_Jumping", min: 15, cardio: 1, why: "30 seconds on, 30 seconds off." }, walk: { id: "walk", name: "Incline treadmill walk", img: "Walking_Treadmill", min: 20, cardio: 1, why: "8–12% incline, easy pace, no holding on." } };
const DAYS = [{ name: "Upper push", ids: ["incline", "ohp", "cablelat", "pulldown", "dips", "pushdown", "rope"] }, { name: "Lower and abs", ids: ["squat", "rdl", "legext", "legcurl", "calfpress", "crunch", "legraise"] }, { name: "Upper pull", ids: ["pulldown", "row", "cablelat", "facepull", "ezcurl", "hammer"] }, { name: "Lower, delts and cardio", ids: ["deadlift", "legpress", "legcurl", "latraise", "calfraise", "legraise", "walk"] }];
const MIN = [[68, 71, 66, 70, 72, 69], [54, 58, 55, 57], [59, 62, 60, 63, 61], [81, 78, 84, 80]];
const item = id => L[id] || CARDIO[id];
const G = { Chest: ["Upper chest", "Mid chest", "Lower chest"], Back: ["Lats", "Upper back", "Traps", "Lower back"], Shoulders: ["Front delts", "Side delts", "Rear delts"], Arms: ["Biceps", "Triceps", "Forearms"], Core: ["Abs", "Obliques"], Legs: ["Quads", "Hamstrings", "Glutes", "Calves", "Adductors", "Abductors"] };

const S = { done: { 0: "2027-02-01" }, skip: false, gym: [1, 2, 3, 4, 5, 6], order: [0, 1, 2, 3], fix: false, W: null, last: null, habits: {}, extra: [], fav: { pulldown: 1 }, theme: "auto", steps: 9000, bodyMode: "growth", lib: "", month: "2027-02", sync: true, seen: false,
  body: [["2026-12-30", 88, 70.6], ["2027-01-06", 87.6, 70.4], ["2027-01-13", 87.1, 70.5], ["2027-01-20", 86.9, 70.2], ["2027-01-27", 86.4, 70.1]].map(([k, waist, kg]) => ({ k, waist, kg })),
  sessions: DATES.flatMap((a, d) => a.map((k, i) => ({ k, d, min: MIN[d][i] }))).sort((a, b) => b.k.localeCompare(a.k)) };

// ------------------------------------------------------------ the sums (same rules as the live app)
const f = v => String(+(+v).toFixed(2)), T = s => Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0"), one = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
const e1 = (l, h) => l.eq === "body" ? 1 + h.reps / 30 : h.kg * (1 + h.reps / 30), aim = (l, x) => l.eq === "body" ? `${x.reps} reps` : `${f(x.kg)} × ${x.reps}`, aimU = (l, x) => l.eq === "body" ? `${x.reps} reps` : `${f(x.kg)} kg × ${x.reps}`;
const gain = l => { const w = l.hist.filter(h => diff(TODAY, h.k) <= 28); return w.length > 1 ? (e1(l, w[w.length - 1]) / e1(l, w[0]) - 1) * 100 : 0 };
const pct = v => `${Math.abs(v) < .5 ? "" : v < 0 ? "−" : "+"}${Math.round(Math.abs(v))}%`;
function muscle(m) {
  const ls = Object.values(L).filter(l => l.m[0] === m), any = ls.length ? ls : Object.values(L).filter(l => l.m.includes(m)); if (!any.length) return { m, st: "low", label: "Never trained", ls: [], g: 0 };
  const last = any.flatMap(l => l.hist.map(h => h.k)).sort().pop(), g = any.reduce((a, l) => a + gain(l), 0) / any.length, st = g >= 2 ? "up" : "flat";
  return { m, st, g, last, ls: any, label: st === "up" ? `Stronger · trained ${ago(last)}` : `Flat · trained ${ago(last)}` };
}
const groupGain = g => { const x = G[g].map(muscle).filter(a => a.ls.length); return x.reduce((a, b) => a + b.g, 0) / x.length };
const overall = () => { const x = Object.values(L); return x.reduce((a, l) => a + gain(l), 0) / x.length };
const RECS = Object.values(L).flatMap(l => { let bk = l.hist[0].kg, br = l.hist[0].reps; return l.hist.slice(1).flatMap(h => { if (h.kg > bk) { bk = h.kg; br = h.reps; return [{ l, h, t: "Heaviest yet" }] } if (h.kg === bk && h.reps > br) { br = h.reps; return l.eq === "body" ? [{ l, h, t: "Most reps yet" }] : [] } return [] }) }).sort((a, b) => b.h.k.localeCompare(a.h.k) || (b.t[0] === "H") - (a.t[0] === "H"));
const planned = d => DAYS[d].ids.reduce((a, id) => a + (L[id] ? L[id].sets : 0), 0);
const mins = d => Math.round(DAYS[d].ids.reduce((a, id) => a + (L[id] ? L[id].sets * (45 + L[id].rest) : CARDIO[id].min * 60), 300) / 300) * 5;
const meta = d => { const n = DAYS[d].ids.filter(id => L[id]).length, c = DAYS[d].ids.find(id => CARDIO[id]); return `${n} lifts · ${planned(d)} sets${c ? ` · ${CARDIO[c].min} min cardio` : ""} · about ${mins(d)} min` };

function fit(n, slots, run) { const out = []; slots.forEach((k, j) => { if (out.length === n) return; if (j && diff(k, slots[j - 1]) > 1) run = 0; if (run >= 2 && slots.length - j - 1 >= n - out.length) { run = 0; return } out.push(k); run++ }); return out }
const recOf = (l, v) => { const top = Math.max(...l.hist.map(h => h.kg)); return v.kg > top ? "Heaviest yet" : l.eq === "body" && v.reps > Math.max(...l.hist.map(h => h.reps)) ? "Most reps yet" : "" };
function week() { // sessions aren't tied to weekdays: whatever is left is laid onto the gym days that are left
  const mon = add(TODAY, -2), all = Array.from({ length: 7 }, (_, i) => add(mon, i)), doneOn = Object.values(S.done), open = all.filter(k => S.gym.includes(dt(k).getDay()));
  const slots = open.filter(k => k >= TODAY && !doneOn.includes(k) && !(S.skip && k === TODAY)), rem = S.order.filter(d => !S.done[d]); let run = 0;
  if (slots.length) for (let k = add(slots[0], -1); doneOn.includes(k); k = add(k, -1)) run++;
  const ks = fit(Math.min(rem.length, slots.length), slots, run), at = {}; rem.forEach((d, i) => { if (ks[i]) at[d] = ks[i] });
  const on = {}; Object.entries(at).forEach(([d, k]) => on[k] = +d); Object.entries(S.done).forEach(([d, k]) => on[k] = +d);
  const lost = rem.filter(d => !at[d]), next = rem.find(d => at[d]);
  return { all, at, on, lost, rem, next, isToday: next != null && at[next] === TODAY, last: ks[ks.length - 1], doneToday: +Object.keys(S.done).find(d => S.done[d] === TODAY) >= 0 ? +Object.keys(S.done).find(d => S.done[d] === TODAY) : null };
}
const nDone = () => Object.keys(S.done).length, WK = () => [4, 3, 4, 3, 4, nDone()], total = () => WK().reduce((a, b) => a + b);
const fits = w => w.lost.length ? `${w.lost.map(d => DAYS[d].name).join(" and ")} won't fit this week, so ${w.lost.length === 1 ? "it leads" : "they lead"} next week.` : w.rem.length ? `${w.rem.length === 1 ? "The last session still fits" : w.rem.length === 2 ? "Both sessions left still fit" : `All ${w.rem.length} sessions left still fit`}${w.last === TODAY ? "" : `, the last one on ${wd(w.last)}`}.` : "";

// ------------------------------------------------------------ drawings
const PL = [[25, "#d64545", 78, 13], [20, "#3f7fe0", 78, 12], [15, "#e0b52e", 68, 11], [10, "#3fa565", 58, 10], [5, "#e9edf1", 44, 8], [2.5, "#6b7786", 34, 7], [1.25, "#a8b3bf", 26, 6]];
const plates = (kg, bar) => { let s = (kg - bar) / 2, o = []; PL.forEach(p => { while (s >= p[0] - 1e-6) { o.push(p); s -= p[0] } }); return o };
function loadArt(l, kg) { // what the bar or the stack should look like before you lift
  if (l.eq === "bar" || l.eq === "ez") {
    const bar = l.eq === "bar" ? 20 : 10, ps = plates(kg, bar); let x = 84, s = "";
    ps.forEach(p => { const r = `width="${p[3]}" height="${p[2]}" rx="3" fill="${p[1]}" stroke="rgba(0,0,0,.35)" y="${45 - p[2] / 2}"`; s += `<rect x="${x - p[3]}" ${r}/><rect x="${320 - x}" ${r}/>`; x -= p[3] + 2 });
    return `<svg viewBox="0 0 320 90" role="img" aria-label="Loaded bar"><rect x="22" y="42" width="276" height="6" rx="3" fill="var(--steel)"/><rect x="85" y="38" width="5" height="14" rx="2" fill="var(--steel)"/><rect x="230" y="38" width="5" height="14" rx="2" fill="var(--steel)"/>${s}</svg><p>${ps.length ? `Each side: ${ps.map(p => f(p[0])).join(" + ")} kg` : "Just the bar"} · ${bar} kg bar</p>`;
  }
  if (l.eq === "stack") { const n = 24, per = Math.max(2.5, Math.ceil(l.next.kg * 1.5 / n / 2.5) * 2.5), on = Math.min(n, Math.round(kg / per)), w = 11.4; return `<svg viewBox="0 0 320 64" role="img" aria-label="Weight stack">${Array.from({ length: n }, (_, i) => `<rect x="${(14 + i * 12.2).toFixed(1)}" y="${i < on ? 8 : 16}" width="${w - 2}" height="${i < on ? 48 : 40}" rx="3" fill="${i < on ? "var(--steel)" : "var(--s2)"}"/>`).join("")}</svg><p>Pin at ${f(kg)} kg</p>` }
  return `<p>${l.eq === "db" ? `${f(kg)} kg in each hand` : "Body weight"}</p>`;
}
function vArt({ labels = true, from } = {}) { // 13 weeks as a V: narrow waist at the bottom, wide shoulders at the top; a bar fills with that week's sessions
  const wk = WK(), H = 13 * 20, cx = labels ? 104 : 160, max = labels ? 200 : 300, tx = 216; let s = "";
  for (let i = 0; i < 13; i++) {
    const w = max * (.3 + .7 * i / 12), y = H - (i + 1) * 20 + 4, fr = i < wk.length ? wk[i] / 4 : 0;
    s += `<rect class="f" x="${cx - w / 2}" y="${y}" width="${w}" height="14" rx="7"/>`;
    if (fr) s += `<rect class="g${i === 5 && from != null ? " grow" : ""}" ${i === 5 && from != null ? `style="--from:${from / wk[5]}"` : ""} x="${cx - w * fr / 2}" y="${y}" width="${w * fr}" height="14" rx="7"/>`;
    if (i === 5) s += `<rect class="now" x="${cx - w / 2 - 3}" y="${y - 3}" width="${w + 6}" height="20" rx="10"/>`;
  }
  const lab = (i, a, b) => { const y = H - i * 20 + 11; return `<text class="t" x="${tx}" y="${y + (b ? -3 : 4)}">${a}</text>${b ? `<text x="${tx}" y="${y + 13}">${b}</text>` : ""}` };
  return `<svg class="v" viewBox="0 -8 320 ${H + 12}" role="img" aria-label="Week 6 of 13. ${total()} sessions done.">${s}${labels ? lab(13, "28 March", "Finish") + lab(9, "Week 9", "Press 45 kg") + lab(6, "Week 6", "You are here") + lab(3, "Week 3 ✓", "Baseline set") : ""}</svg>`;
}
const FIG = {
  front: `<g class="base"><circle cx="50" cy="15" r="10"/><rect x="45" y="23" width="10" height="9" rx="3"/><path d="M30 34q20-6 40 0l4 18-3 46H29l-3-46z"/><rect x="21" y="38" width="11" height="58" rx="5.5"/><rect x="68" y="38" width="11" height="58" rx="5.5"/><path d="M30 96h40l-2 44-4 46h-9l-4-60-2 0-4 60h-9l-4-46z"/></g>
    <path data-m="Traps" d="M41 33l5-5h8l5 5-4 3H45z"/>
    <ellipse data-m="Side delts" cx="26" cy="41" rx="4.5" ry="7"/><ellipse data-m="Side delts" cx="74" cy="41" rx="4.5" ry="7"/>
    <ellipse data-m="Front delts" cx="32.5" cy="40" rx="5" ry="7"/><ellipse data-m="Front delts" cx="67.5" cy="40" rx="5" ry="7"/>
    <path data-m="Upper chest" d="M38 36h11v7H37.5z M51 36h11l.5 7H51z"/>
    <path data-m="Mid chest" d="M37.5 44H49v7H38z M51 44h11.5L62 51H51z"/>
    <path data-m="Lower chest" d="M38 52h11v5q-6 2-10 0z M51 52h11l-1 5q-4 2-10 0z"/>
    <ellipse data-m="Biceps" cx="26" cy="57" rx="4.6" ry="9.5"/><ellipse data-m="Biceps" cx="74" cy="57" rx="4.6" ry="9.5"/>
    <ellipse data-m="Forearms" cx="25" cy="80" rx="4.2" ry="11"/><ellipse data-m="Forearms" cx="75" cy="80" rx="4.2" ry="11"/>
    <path data-m="Abs" d="M44 60h5.5v8H44z M50.5 60H56v8h-5.5z M44 69.5h5.5v8H44z M50.5 69.5H56v8h-5.5z M44.5 79h5v9l-5-2z M50.5 79h5v7l-5 2z"/>
    <path data-m="Obliques" d="M37 60h5.5v26l-5-5z M57.5 60H63l-.5 21-5 5z"/>
    <ellipse data-m="Abductors" cx="33.5" cy="104" rx="3.2" ry="8"/><ellipse data-m="Abductors" cx="66.5" cy="104" rx="3.2" ry="8"/>
    <ellipse data-m="Quads" cx="41" cy="118" rx="6.6" ry="19"/><ellipse data-m="Quads" cx="59" cy="118" rx="6.6" ry="19"/>
    <ellipse data-m="Adductors" cx="47.3" cy="108" rx="2.2" ry="9"/><ellipse data-m="Adductors" cx="52.7" cy="108" rx="2.2" ry="9"/>
    <ellipse data-m="Calves" cx="38.5" cy="160" rx="3.4" ry="13"/><ellipse data-m="Calves" cx="61.5" cy="160" rx="3.4" ry="13"/>`,
  back: `<g class="base"><circle cx="50" cy="15" r="10"/><rect x="45" y="23" width="10" height="9" rx="3"/><path d="M30 34q20-6 40 0l4 18-3 46H29l-3-46z"/><rect x="21" y="38" width="11" height="58" rx="5.5"/><rect x="68" y="38" width="11" height="58" rx="5.5"/><path d="M30 96h40l-2 44-4 46h-9l-4-60-2 0-4 60h-9l-4-46z"/></g>
    <path data-m="Upper back" d="M38 40l8 2v18l-8-4z M62 40l-8 2v18l8-4z"/>
    <path data-m="Traps" d="M50 25l13 10-6 4-7 20-7-20-6-4z"/>
    <ellipse data-m="Rear delts" cx="31" cy="40" rx="6" ry="7"/><ellipse data-m="Rear delts" cx="69" cy="40" rx="6" ry="7"/>
    <path data-m="Lats" d="M33 50l12 12 3 14-11-4z M67 50L55 62l-3 14 11-4z"/>
    <path data-m="Lower back" d="M44.5 76l5 2v14h-6z M55.5 76l-5 2v14h6z"/>
    <ellipse data-m="Triceps" cx="26" cy="57" rx="4.6" ry="9.5"/><ellipse data-m="Triceps" cx="74" cy="57" rx="4.6" ry="9.5"/>
    <ellipse data-m="Forearms" cx="25" cy="80" rx="4.2" ry="11"/><ellipse data-m="Forearms" cx="75" cy="80" rx="4.2" ry="11"/>
    <ellipse data-m="Glutes" cx="42" cy="102" rx="8" ry="8.5"/><ellipse data-m="Glutes" cx="58" cy="102" rx="8" ry="8.5"/>
    <ellipse data-m="Hamstrings" cx="41.5" cy="126" rx="6.3" ry="15"/><ellipse data-m="Hamstrings" cx="58.5" cy="126" rx="6.3" ry="15"/>
    <ellipse data-m="Calves" cx="40" cy="159" rx="5" ry="12"/><ellipse data-m="Calves" cx="60" cy="159" rx="5" ry="12"/>`
};
const paint = s => s.replace(/data-m="([^"]+)"/g, (a, m) => { const x = muscle(m), n = x.last ? diff(TODAY, x.last) : 99; return `${a} class="k-${S.bodyMode === "growth" ? x.st : n <= 3 ? "up" : n <= 7 ? "flat" : "low"}"` });
const HX = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs><pattern id="hx" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="1.900" height="4" fill="var(--warn)"/></pattern></defs></svg>`;
const figs = () => `${HX}<div class="figs"><figure><svg viewBox="16 2 68 186" role="img" aria-label="Front of the body">${paint(FIG.front)}</svg>Front</figure><figure><svg viewBox="16 2 68 186" role="img" aria-label="Back of the body">${paint(FIG.back)}</svg>Back</figure></div>`;
const key3 = () => `<div class="key">${(S.bodyMode === "growth" ? ["Stronger", "Flat", "Never trained"] : ["Last 3 days", "4–7 days", "Longer or never"]).map((t, i) => `<span><i class="k-${["up", "flat", "low"][i]}"></i>${t}</span>`).join("")}</div>`;
function chart(pts, fm, label) { // [{k,v}]
  const lo = Math.min(...pts.map(p => p.v)), hi = Math.max(...pts.map(p => p.v)), t0 = dt(pts[0].k), t1 = dt(pts[pts.length - 1].k), X = p => 14 + (dt(p.k) - t0) / (t1 - t0 || 1) * 286, Y = p => 96 - (p.v - lo) / (hi - lo || 1) * 62, z = pts[pts.length - 1], a = pts[0];
  return `<svg class="chart" viewBox="0 0 320 146" role="img" aria-label="${esc(label)}: ${fm(a.v)} to ${fm(z.v)}"><line x1="0" x2="320" y1="124" y2="124"/><path d="${pts.map((p, i) => (i ? "L" : "M") + X(p).toFixed(1) + " " + Y(p).toFixed(1)).join("")}"/>${pts.map((p, i) => `<circle class="${i === pts.length - 1 ? "end" : ""}" cx="${X(p).toFixed(1)}" cy="${Y(p).toFixed(1)}" r="4.500"/>`).join("")}<text class="t" x="4" y="${pts[1] && pts[1].v > a.v ? Y(a) + 22 : Y(a) - 12}">${fm(a.v)}</text><text class="t" x="316" y="${pts.length > 1 && pts[pts.length - 2].v > z.v ? Y(z) + 22 : Y(z) - 12}" text-anchor="end">${fm(z.v)}</text><text x="4" y="142">${sd(a.k)}</text><text x="316" y="142" text-anchor="end">${sd(z.k)}</text></svg>`;
}

// ------------------------------------------------------------ shared bits
const go = (r, x = "") => `data-go="${r}" ${x}`, act = (a, v = "", x = "") => `data-act="${a}" data-v="${esc(v)}" ${x}`;
const th = l => `<img class="th" src="img/${l.img}.jpg" alt="" loading="lazy">`;
const backBar = (lab, right = "") => `<div class="top"><button class="bk" ${act("back")}>${I.back}${lab}</button>${right}</div>`;
const rootBar = t => `<div class="top"><span>${t}</span><button class="ib" ${go("settings")} aria-label="Settings">${I.gear}</button></div>`;
const rowTo = (r, a, b, c = "") => `<button class="row" ${go(r)}><span class="m"><b>${a}</b>${b ? `<span>${b}</span>` : ""}</span>${c ? `<span class="r t"><b>${c}</b></span>` : ""}${I.chev}</button>`;
const rxRow = id => { const l = item(id); if (l.cardio) return `<button class="row" ${act("how", id)}>${th(l)}<span class="m"><b>${l.name}</b><span>${l.why}</span></span><span class="r"><b>${l.min} min</b></span></button>`;
  return `<button class="row" ${go("lift/" + id)}>${th(l)}<span class="m"><b>${l.name}</b><span>${l.sets} sets · rest ${T(l.rest)}</span></span><span class="r"><b>${aim(l, l.next)}</b><span>${l.next.tag}</span></span></button>` };
const liftRow = (l, a, b, sub) => `<button class="row" ${go("lift/" + l.id)}>${th(l)}<span class="m"><b>${l.name}</b><span>${sub}</span></span><span class="r"><b>${a}</b>${b ? `<span>${b}</span>` : ""}</span></button>`;
const weekStrip = w => `<div class="week">${w.all.map(k => { const d = w.on[k], dn = d != null && S.done[d], miss = k === "2027-02-02"; const c = dn ? "done" : d != null ? "plan" : miss ? "miss" : "";
  const lab = `${wd(k)}: ${d != null ? DAYS[d].name + (dn ? ", done" : "") : miss ? "missed, moved" : "rest"}`, now = k === TODAY ? "now" : ""; const inner = `<span>${fd(k, { weekday: "short" })[0]}</span><i class="n">${dn ? I.check : +k.slice(8)}</i>`;
  return d != null ? `<button class="${c} ${now}" ${go("day/" + d)} aria-label="${lab}">${inner}</button>` : `<div class="${c} ${now === "now" && !w.isToday ? "td" : now}" role="img" aria-label="${lab}">${inner}</div>` }).join("")}</div>`;
const seg = (a, cur, opts) => `<div class="seg" role="tablist">${opts.map(([k, l]) => `<button role="tab" aria-selected="${k === cur}" ${act(a, k)}>${l}</button>`).join("")}</div>`;
const habits = () => `<h2>Today's targets</h2><div class="rows" style="--ind:42px">${[["steps", `${S.steps.toLocaleString("en")} steps`, "Does more for your waist than cardio"], ["protein", "120–150 g protein", "Food around 2,300 kcal, about maintenance"]].map(([k, a, b]) => `<button class="row" role="checkbox" aria-checked="${!!S.habits[k]}" ${act("habit", k)}><i class="tick">${I.check}</i><span class="m"><b>${a}</b><span>${b}</span></span></button>`).join("")}</div>`;
const extra = () => S.extra.length ? `<h2>Also logged today</h2><div class="rows photos">${S.extra.map(x => liftRow(L[x.id], x.sets.length + "", x.sets.length === 1 ? "set" : "sets", x.sets.map(s => aimU(L[x.id], s)).join(", "))).join("")}</div>` : "";

// ------------------------------------------------------------ screens: {tab, html, dock}
const R = {
  today() {
    const w = week(), d = w.next, date = fd(TODAY, { weekday: "long", day: "numeric", month: "long" });
    const tail = `${habits()}${extra()}<div class="rows" style="margin-top:26px">${rowTo("library", "Log something else", "Any exercise, or an empty workout")}</div>`;
    if (S.W) { const x = S.W; return { tab: "today", html: `${rootBar(date)}<h1 tabindex="-1">${DAYS[x.d].name}</h1><p class="mu" style="margin-top:8px">In progress. ${x.sets.flat().length} of ${planned(x.d)} sets done.</p>${weekStrip(w)}<div class="rows photos" style="margin-top:14px">${DAYS[x.d].ids.map(rxRow).join("")}</div>${tail}` } }
    if (w.isToday) return { tab: "today", dock: `<button class="btn" ${act("start", d)}>Start workout</button>`, html: `${rootBar(date)}<h1 tabindex="-1">${DAYS[d].name}</h1><p class="mu" style="margin-top:8px">${meta(d)}</p>${weekStrip(w)}
      ${d === 1 && !w.doneToday ? `<div class="note">${I.move}<div><p><b>Moved here from Tuesday</b></p><p>${fits(w)}</p></div></div>` : ""}
      <div class="rows photos" style="margin-top:14px">${DAYS[d].ids.map(rxRow).join("")}</div><button class="link" ${act("cant")}>Can't train today?</button>${tail}` };
    const nx = d != null ? `${DAYS[d].name} is ${when(w.at[d])}.` : "Every session this week is done.";
    if (w.doneToday != null) { const x = S.last; return { tab: "today", html: `${rootBar(date)}<h1 tabindex="-1">Done for today</h1><p class="mu" style="margin-top:8px">${nx} ${fits(w)}</p>${weekStrip(w)}
      ${x ? `<h2>${DAYS[x.d].name}<button class="link" ${go("history/" + TODAY)}>See workout</button></h2>${statBlock(x)}` : ""}${habits()}${extra()}${d != null ? `<h2>Next up</h2><div class="rows">${rowTo("day/" + d, DAYS[d].name, meta(d))}</div>` : ""}<div class="rows" style="margin-top:26px">${rowTo("library", "Log something else", "Any exercise, or an empty workout")}</div>` } }
    return { tab: "today", dock: d != null ? `<button class="btn g" ${act("start", d)}>Train today after all</button>` : "", html: `${rootBar(date)}<h1 tabindex="-1">Rest today</h1><p class="mu" style="margin-top:8px">${nx}</p>${weekStrip(w)}<div class="note">${I.move}<div><p><b>${S.skip ? "The week moved up a day" : "Your week was changed"}</b></p><p>${fits(w)}</p>${S.skip ? `<button class="link" ${act("unskip")}>Undo</button>` : ""}</div></div>${tail}` };
  },
  plan() {
    const w = week(); const row = k => { const d = w.on[k], t = k === TODAY ? " today" : "", dd = `<span class="d">${fd(k, { weekday: "short" })}<b>${+k.slice(8)}</b></span>`, gym = S.gym.includes(dt(k).getDay());
      if (d == null) return `<div class="row pd${t}">${dd}<span class="m"><span>${k === "2027-02-02" ? "Missed. Lower and abs moved to " + (S.done[1] ? wd(S.done[1]) : w.at[1] ? when(w.at[1]) : "next week") : gym ? "Rest" : "Rest · gym day off"}</span></span></div>`;
      return `<button class="row pd${t}" ${go("day/" + d)}>${dd}<span class="m"><b>${DAYS[d].name}</b><span>${S.done[d] ? "Done" : meta(d)}</span></span>${I.chev}</button>` };
    const nx = fit(4, Array.from({ length: 6 }, (_, i) => add("2027-02-08", i)).filter(k => S.gym.includes(dt(k).getDay())), 0), ord = [...w.lost, ...S.order.filter(d => !w.lost.includes(d))], next = S.fix && !w.lost.length ? [1, 0, 2, 3] : ord;
    return { tab: "plan", html: `${rootBar("V-Taper 4-Day · week 6 of 13")}<h1 tabindex="-1">${nDone()} of 4 done this week</h1><p class="mu" style="margin-top:8px">${w.rem.length ? fits(w) : "That's the week. Recover until Monday."} Miss a day and the rest move up. Nothing gets dropped.</p>
      <div class="rows" style="margin-top:14px">${w.all.map(row).join("")}</div>
      <h2>Next week${S.fix ? "<small>Legs first, from your coach</small>" : ""}</h2><p class="sm mu">${nx.map((k, i) => `${fd(k, { weekday: "short" })} ${DAYS[next[i]].name.toLowerCase()}`).join(" · ")}</p>
      <h2>Setup</h2><div class="rows"><button class="row" ${act("gymdays")}><span class="m"><b>Gym days</b></span><span class="r t"><b>${S.gym.length === 7 ? "Every day" : S.gym.length === 6 && !S.gym.includes(0) ? "Mon–Sat" : one(S.gym.length, "day")}</b></span></button>
      <button class="row" ${act("plans")}><span class="m"><b>Training plan</b></span><span class="r t"><b>V-Taper 4-Day</b></span></button>${rowTo("routines", "My routines", "Your own workouts, supersets, empty workout")}${rowTo("library", "Exercise library", "886 exercises, favourites, your own")}</div>` };
  },
  day(i) {
    const d = +i, w = week(), dn = S.done[d], k = dn || w.at[d];
    return { tab: "plan", dock: S.W ? "" : `<button class="btn${w.next === d && w.isToday ? "" : " g"}" ${act("start", d)}>${dn ? "Do it again" : w.next === d && w.isToday ? "Start workout" : "Do this one today"}</button>`, html: `${backBar("Back", `<button class="ib" ${act("daymenu", d)} aria-label="More for this day">${I.dots}</button>`)}<h1 tabindex="-1">${DAYS[d].name}</h1><p class="mu" style="margin-top:8px">${dn ? "Done " + (dn === TODAY ? "today" : wd(dn)) : k ? "Planned for " + when(k) : "Leads next week"} · ${meta(d)}</p><div class="rows photos" style="margin-top:14px">${DAYS[d].ids.map(rxRow).join("")}</div><p class="sm mu" style="margin-top:14px">Targets come from your last session of each lift and update as you log.</p>` };
  },
  progress() {
    const o = overall(), low = Object.values(G).flat().map(muscle).filter(x => x.st !== "up"), flat = low.filter(x => x.st === "flat"), never = low.filter(x => x.st === "low"), b = S.body[S.body.length - 1], wr = RECS.filter(r => diff(TODAY, r.h.k) < 7);
    return { tab: "progress", html: `${rootBar("Am I growing?")}<div class="hero" id="hero">${pct(o).slice(0, -1)}<small>%</small></div><h1 tabindex="-1" style="font-size:32px">Yes. You're stronger than 4 weeks ago.</h1>
      <p class="mu" style="margin-top:6px">Average change across your ${Object.keys(L).length} lifts.</p>
      <h2>V-taper journey<button class="link" ${go("journey")}>Open</button></h2><button class="card" ${go("journey")} aria-label="Open the V-taper journey">${vArt()}</button>
      <h2>Muscles<button class="link" ${go("body")}>See all</button></h2>${figsGrowth()}
      <div class="rows" style="margin-top:12px">${flat.slice(0, 2).map(musRow).join("")}${rowTo("body", `${never.length} never trained`, never.map(x => x.m).join(", "))}</div>
      <h2>Records this week<button class="link" ${go("records")}>All records</button></h2><div class="rows photos">${wr.slice(0, 3).map(recRow).join("")}</div>
      <h2>Body<button class="link" ${act("checkin")}>Check in</button></h2><div class="stats"><div><span>Waist</span><b>${f(b.waist)} <small>cm</small></b><span>${f(S.body[0].waist - b.waist)} cm down in 5 weeks</span></div><div><span>Weight</span><b>${f(b.kg)} <small>kg</small></b><span>About level, as planned</span></div></div>
      <div class="rows" style="margin-top:24px">${rowTo("lifts", "All lifts", "Every trend, best set and next target")}</div>` };
  },
  journey() {
    const b = S.body, z = b[b.length - 1], bars = [["Shoulders", groupGain("Shoulders")], ["Back", groupGain("Back")], ["Chest", groupGain("Chest")]];
    return { tab: "progress", html: `${backBar("Progress", `<button class="link" style="padding:0 8px" ${act("goal")}>Edit goal</button>`)}<h1 tabindex="-1">Week 6 of 13</h1><p class="mu" style="margin-top:8px">Wider shoulders and back, smaller waist, weight about level. Each bar is one week and fills as you train.</p>
      <div style="margin-top:22px">${vArt()}</div><p class="sm mu" style="margin-top:10px">${total()} sessions done, ${52 - total()} to go.</p>
      <h2>What makes the V</h2><div class="rows">${bars.map(([g, v]) => `<div class="row"><span class="m"><b>${g}</b><span>Strength, last 4 weeks</span></span><span class="r"><b class="acc">${pct(v)}</b></span></div>`).join("")}</div>
      <h2>Waist<button class="link" ${act("checkin")}>Check in</button></h2><p><span class="n" style="font-size:44px;font-weight:700">${f(z.waist)}</span> <span class="mu">cm, down ${f(b[0].waist - z.waist)} since you started</span></p>${chart(b.map(x => ({ k: x.k, v: x.waist })), v => f(v) + " cm", "Waist")}
      <h2>By 28 March<small>If you keep this pace</small></h2><div class="rows">${[["Waist", "86.4 cm now", "84–85 cm"], ["Shoulder press", "42.5 kg now", "47.5 kg"], ["Lat pulldown", "60 kg now", "67.5 kg"]].map(x => `<div class="row"><span class="m"><b>${x[0]}</b><span>${x[1]}</span></span><span class="r"><b>${x[2]}</b></span></div>`).join("")}</div>
      <h2>Food and steps</h2><div class="rows">${[["Calories", "About maintenance", "2,300"], ["Protein", "At every meal", "120–150 g"], ["Steps", "Every day", S.steps.toLocaleString("en")]].map(x => `<div class="row"><span class="m"><b>${x[0]}</b><span>${x[1]}</span></span><span class="r"><b>${x[2]}</b></span></div>`).join("")}</div>
      <p class="sm mu" style="margin-top:14px">Belly fat comes off mostly through food and steps, and nobody can choose where it goes first. Estimates, not medical advice.</p>` };
  },
  body() {
    const gm = S.bodyMode === "growth", all = Object.values(G).flat().map(muscle), n = gm ? all.filter(x => x.st === "up").length : all.filter(x => x.last && diff(TODAY, x.last) <= 7).length;
    return { tab: "progress", html: `${backBar("Progress")}<h1 tabindex="-1">${n} of ${all.length} muscles ${gm ? "getting stronger" : "trained this week"}</h1>${seg("bodymode", S.bodyMode, [["growth", "Strength"], ["recent", "Last trained"]])}${figs()}${key3()}
      ${Object.entries(G).map(([g, ms]) => `<h2>${g}</h2><div class="rows" style="--ind:28px">${ms.map(m => musRow(muscle(m))).join("")}</div>`).join("")}` };
  },
  muscle(m) {
    const x = muscle(m); if (!x.ls.length) return { tab: "progress", html: `${backBar("Back")}<h1 tabindex="-1">${esc(m)}</h1><p class="mu" style="margin:8px 0 18px">Nothing logged yet. Your plan covers the muscles that shape a V first, so this one is optional.</p><button class="btn g" ${go("library")}>Find an exercise</button>` };
    const l = x.ls[0], lv = Math.max(1, Math.floor(((e1(l, l.hist[l.hist.length - 1]) / e1(l, l.hist[0])) - 1) / .025) + 1), sets = x.ls.reduce((a, q) => a + q.hist.filter(h => diff(TODAY, h.k) < 7).length * q.sets, 0);
    return { tab: "progress", html: `${backBar("Back")}<h1 tabindex="-1">${esc(m)}</h1><p style="margin-top:8px" class="mu">${x.label}</p><div class="stats"><div><span>4 weeks</span><b>${pct(x.g)}</b></div><div><span>Level</span><b>${lv}</b></div><div><span>Sets, 7 days</span><b>${sets}</b></div></div>
      <h2>${l.name}<small>Estimated 1-rep max</small></h2>${chart(l.hist.map(h => ({ k: h.k, v: l.eq === "body" ? h.reps : e1(l, h) })), v => l.eq === "body" ? v + " reps" : Math.round(v) + " kg", l.name)}
      ${x.st === "flat" ? `<div class="note">${I.move}<div><p><b>What to do</b></p><p>${l.next.why}</p></div></div>` : ""}
      <h2>Lifts that count</h2><div class="rows photos">${x.ls.map(q => liftRow(q, pct(gain(q)), "", `Next: ${aimU(q, q.next)}`)).join("")}</div><p class="sm mu" style="margin-top:14px">A level is 2.5% stronger than when you started. It never drops.</p>` };
  },
  lift(id) {
    const l = L[id]; if (!l) return R.today(); const h = l.hist.slice().reverse(), best = l.hist.reduce((a, x) => e1(l, x) >= e1(l, a) ? x : a);
    return { tab: "progress", dock: `<button class="btn g" ${act("quick", id)}>Log a set</button>`, html: `${backBar("Back", `<button class="ib" ${act("fav", id)} aria-label="Favourite" aria-pressed="${!!S.fav[id]}" style="${S.fav[id] ? "color:var(--acc)" : ""}">${S.fav[id] ? I.star.replace('fill="none"', 'fill="currentColor"') : I.star}</button>`)}<div class="ex"><h1 tabindex="-1">${l.name}</h1>${th(l)}</div><p class="mu" style="margin-top:6px">${l.m.join(", ")}</p>
      <div class="stats"><div><span>Next time</span><b>${aim(l, l.next)}</b><span>${l.next.tag}</span></div><div><span>Best set</span><b>${aim(l, best)}</b><span>${sd(best.k)}</span></div></div><p class="mu" style="margin-top:12px">${l.next.why}</p>
      <h2>${l.eq === "body" ? "Reps" : "Strength"}<small>${l.eq === "body" ? "Best set" : "Estimated 1-rep max"}</small></h2>${chart(l.hist.map(x => ({ k: x.k, v: l.eq === "body" ? x.reps : e1(l, x) })), v => l.eq === "body" ? v + " reps" : Math.round(v) + " kg", l.name)}
      <h2>Last sessions</h2><div class="rows">${h.slice(0, 5).map(x => `<div class="row"><span class="m"><b>${sd(x.k)}</b><span>${ago(x.k)}</span></span><span class="r"><b>${aimU(l, x)}</b></span></div>`).join("")}</div><div class="rows" style="margin-top:14px"><button class="row" ${act("how", id)}><span class="m"><b>How to do it</b></span></button></div>` };
  },
  lifts() { return { tab: "progress", html: `${backBar("Progress")}<h1 tabindex="-1">All lifts</h1><p class="mu" style="margin-top:8px">Change in the last 4 weeks, biggest first.</p><div class="rows photos" style="margin-top:12px">${Object.values(L).sort((a, b) => gain(b) - gain(a)).map(l => liftRow(l, pct(gain(l)), "", `Next: ${aimU(l, l.next)}`)).join("")}</div>` } },
  records() { const n = Math.min(20, RECS.length); return { tab: "progress", html: `${backBar("Progress")}<h1 tabindex="-1">${RECS.length} records in 5 weeks</h1><p class="mu" style="margin-top:8px">The ${n} most recent. A record is a heavier weight than ever, or more reps at body weight.</p><div class="rows photos" style="margin-top:12px">${RECS.slice(0, n).map(recRow).join("")}</div>` } },
  history(k) {
    if (k) { const s = S.sessions.find(x => x.k === k); if (!s) return R.history();
      return { tab: "history", html: `${backBar("History")}<h1 tabindex="-1">${DAYS[s.d].name}</h1><p class="mu" style="margin-top:8px">${fd(k, { weekday: "long", day: "numeric", month: "long" })} · ${s.min} min</p>${s.live ? statBlock(s.live) : ""}<div class="rows photos" style="margin-top:14px">${DAYS[s.d].ids.map((id, i) => { const l = item(id); if (l.cardio) return `<div class="row">${th(l)}<span class="m"><b>${l.name}</b></span><span class="r"><b>${l.min} min</b></span></div>`;
        if (s.live) { const q = s.live.sets[i]; return q.length ? liftRow(l, q.length + "", q.length === 1 ? "set" : "sets", q.map(x => aim(l, x)).join(", ")) : "" } const h = l.hist.find(x => x.k === k); return h ? liftRow(l, aim(l, h), RECS.some(r => r.l === l && r.h === h) ? "Record" : "", one(l.sets, "set") + ", best shown") : "" }).join("")}</div>` } }
    const m = S.month, first = m + "-01", pad = (dt(first).getDay() + 6) % 7, n = new Date(+m.slice(0, 4), +m.slice(5), 0).getDate(), ms = ["2026-12", "2027-01", "2027-02"], ix = ms.indexOf(m), list = S.sessions.filter(s => s.k.startsWith(m));
    return { tab: "history", html: `${rootBar(one(S.sessions.length, "workout") + " so far")}<div class="top" style="margin-top:0"><h1 tabindex="-1" style="padding-left:8px">${fd(first, { month: "long" })}</h1><div style="display:flex"><button class="ib" ${act("month", ms[ix - 1] || "", ix ? "" : "disabled style=opacity:.35")} aria-label="Earlier month">${I.back}</button><button class="ib" ${act("month", ms[ix + 1] || "", ix < 2 ? "" : "disabled style=opacity:.35")} aria-label="Later month">${I.back.replace("<svg", '<svg style="transform:scaleX(-1)"')}</button></div></div>
      <div class="cal">${"MTWTFSS".split("").map(x => `<span class="h">${x}</span>`).join("")}${"<span></span>".repeat(pad)}${Array.from({ length: n }, (_, i) => { const k = `${m}-${String(i + 1).padStart(2, "0")}`, s = S.sessions.find(x => x.k === k), c = (s ? "y " : "") + (k === TODAY ? "td" : ""); return s ? `<button class="${c}" ${go("history/" + k)} aria-label="${sd(k)}, ${DAYS[s.d].name}"><i>${i + 1}</i></button>` : `<span class="${c}"><i>${i + 1}</i></span>` }).join("")}</div>
      <h2>${one(list.length, "workout")}</h2><div class="rows">${list.map(s => `<button class="row pd" ${go("history/" + s.k)}><span class="d">${fd(s.k, { weekday: "short" })}<b>${+s.k.slice(8)}</b></span><span class="m"><b>${DAYS[s.d].name}</b><span>${s.min} min · ${s.live ? s.live.sets.flat().length : planned(s.d)} sets</span></span>${I.chev}</button>`).join("")}</div>` };
  },
  coach() {
    S.seen = true; const wk = WK();
    return { tab: "coach", html: `${rootBar("Weekly review · Sunday 31 January")}<h1 tabindex="-1">On track. Legs need a fix.</h1><p style="margin-top:12px">You trained 18 of 20 planned sessions and nearly every lift is moving up. Both sessions you missed were leg days, and hamstrings have gone flat.</p>
      <div class="weeks" role="img" aria-label="Sessions per week: 4, 3, 4, 3, 4, and ${wk[5]} so far this week">${wk.map((n, i) => `<div class="${i === 5 ? "cur" : ""}"><b>${n}</b><i style="height:${Math.max(4, n * 15)}px"></i>${i === 5 ? "Now" : "Wk " + (i + 1)}</div>`).join("")}</div>
      <h2>This week's fix</h2><div class="card"><p class="b" style="font-size:19px">Do legs on Monday</p><p class="mu" style="margin:4px 0 14px">Legs only slipped when they came after another session. Put them first and there's nothing left to push them out.</p>${S.fix ? `<p class="acc b" style="display:flex;gap:8px;align-items:center;min-height:52px"><span style="width:22px">${I.check}</span>Legs lead from Monday 8 February</p><button class="link" ${act("unfix")}>Undo</button>` : `<button class="btn" ${act("fix")}>Move legs to Monday</button>`}</div>
      <h2>Going well</h2><div class="rows">${[["Side delts", "body", "Your top priority"], ["Lats", "body", "55 to 60 kg on pulldowns"]].map(x => `<button class="row" ${go("muscle/" + x[0])}><span class="m"><b>${x[0]}</b><span>${x[2]}</span></span><span class="r"><b class="acc">${pct(muscle(x[0]).g)}</b></span>${I.chev}</button>`).join("")}<button class="row" ${go("journey")}><span class="m"><b>Waist</b><span>Steady, so keep food as it is</span></span><span class="r"><b class="acc">−${f(S.body[0].waist - S.body[S.body.length - 1].waist)} cm</b></span>${I.chev}</button></div>
      <h2>Watch</h2><div class="rows">${rowTo("lift/legcurl", "Seated leg curl has stalled", "Next session is 10% lighter, once")}</div>
      <h2>Earlier reviews</h2><div class="rows">${[["24 January", "3 of 4 sessions. Shoulder press hit 40 kg × 10."], ["17 January", "All 4 sessions. Waist under 87.5 cm."], ["10 January", "Leg day missed, moved to Monday."]].map(x => `<div class="row"><span class="m"><b>${x[0]}</b><span>${x[1]}</span></span></div>`).join("")}</div>
      <p class="sm mu" style="margin-top:20px">${S.sync ? "Reviewed every Sunday from your log. Last sent today, 08:12." : "Coach sync is off, so the next review can't be written."}</p><button class="link" ${go("settings")}>Coach sync settings</button>` };
  },
  library() { return { tab: "plan", html: `${backBar("Back")}<h1 tabindex="-1">Log something else</h1><input class="search" id="q" type="search" placeholder="Search exercises or muscles" aria-label="Search exercises or muscles" value="${esc(S.lib)}" autocomplete="off"><div id="libl">${libList()}</div>` } },
  routines() { return { tab: "plan", html: `${backBar("Plan")}<h1 tabindex="-1">My routines</h1><div class="rows" style="margin-top:14px"><button class="row" ${act("nope")}><span class="m"><b>Catch-up day</b><span>Lat pulldown, 3 × 6–10</span></span>${I.chev}</button><button class="row" ${act("nope")}><span class="m"><b>Start an empty workout</b><span>Add exercises as you go, save it as a routine after</span></span></button><button class="row" ${act("nope")}><span class="m"><b>New routine</b><span>Sets, rep ranges, supersets, your order</span></span></button></div>` } },
  settings() {
    const sw = (a, on, t, s) => `<button class="row" role="switch" aria-checked="${on}" ${act(a)}><span class="m"><b>${t}</b><span>${s}</span></span><i class="sw"></i></button>`, r = (a, t, v = "") => `<button class="row" ${act(a)}><span class="m"><b>${t}</b></span>${v ? `<span class="r t"><b>${v}</b></span>` : ""}</button>`;
    return { tab: "", html: `${backBar("Back")}<h1 tabindex="-1">Settings</h1><h2>Look</h2>${seg("theme", S.theme, [["auto", "Automatic"], ["dark", "Dark"], ["light", "Light"]])}<h2>Training</h2><div class="rows">${r("nope", "Units", "Kilograms")}${r("nope", "Daily goals", "15 sets · 20 min cardio")}${r("plates", "Plate calculator")}</div><h2>Coach sync</h2><div class="rows">${sw("sync", S.sync, "Share my log with my coach", "Goes only to your own Mac mini")}</div><h2>Your data</h2><div class="rows">${r("nope", "Export a backup")}${r("nope", "Import a backup")}</div>` };
  },
  done() {
    const x = S.last; if (!x) return R.today(); const w = week(), n = w.next, pr = x.prs;
    return { tab: "none", dock: `<button class="btn" ${act("finishdone")}>Done</button>`, html: `<div class="done-pg"><p class="acc b" style="margin-top:14px">${nDone()} of 4 this week</p><h1 tabindex="-1">${DAYS[x.d].name.split(",")[0]}, done.</h1>${statBlock(x)}
      <div style="margin:26px auto 0;max-width:290px">${vArt({ labels: false, from: nDone() - 1 })}</div><p class="sm mu" style="text-align:center;margin-top:8px">Week 6 of your V just filled in a little more.</p>
      ${pr.length ? `<h2>${one(pr.length, "record")}</h2><div class="rows photos">${pr.map(p => liftRow(L[p.id], aim(L[p.id], p), "", p.t)).join("")}</div>` : ""}<p class="mu" style="margin-top:22px">${n != null ? `Next: ${DAYS[n].name}, ${when(w.at[n])}.` : "That's every session this week."}</p></div>` };
  },
  workout() { if (!S.W) return R.today(); return { tab: "none", wk: true, ...workout() } }
};
const statBlock = x => `<div class="stats"><div><span>Time</span><b>${x.min} <small>min</small></b></div><div><span>Sets</span><b>${x.sets.flat().length}</b></div><div><span>Lifted</span><b>${(x.vol / 1000).toFixed(1)} <small>t</small></b></div></div>`;
const figsGrowth = () => { const m = S.bodyMode; S.bodyMode = "growth"; const h = figs() + key3(); S.bodyMode = m; return h };
const musRow = x => `<button class="row" ${go("muscle/" + x.m)}><i class="dot k-${x.st}"></i><span class="m"><b>${x.m}</b><span>${x.label}</span></span>${x.ls.length ? `<span class="r"><b>${pct(x.g)}</b></span>` : ""}${I.chev}</button>`;
const recRow = r => liftRow(r.l, aim(r.l, r.h), sd(r.h.k), r.t);
function libList() {
  const q = S.lib.trim().toLowerCase(), xs = Object.values(L).filter(l => !q || (l.name + " " + l.m.join(" ")).toLowerCase().includes(q)).sort((a, b) => !!S.fav[b.id] - !!S.fav[a.id] || a.name.localeCompare(b.name)), last = l => l.hist[l.hist.length - 1];
  return xs.length ? `<div class="rows photos">${xs.map(l => `<button class="row" ${act("quick", l.id)}>${th(l)}<span class="m"><b>${l.name}</b><span>${l.m[0]}${S.fav[l.id] ? " · favourite" : ""}</span></span><span class="r"><b>${aim(l, last(l))}</b><span>${sd(last(l).k)}</span></span></button>`).join("")}</div><p class="sm mu" style="margin-top:14px">The preview lists ${Object.keys(L).length} exercises. The app has all 886.</p>` : `<p style="margin:22px 0 4px" class="b">Nothing called “${esc(S.lib)}” in this preview</p><p class="mu" style="margin-bottom:14px">The full app searches 886 exercises and lets you create your own.</p><button class="btn g" ${act("clearq")}>Clear search</button>`;
}

// ------------------------------------------------------------ guided workout
const cur = () => item(DAYS[S.W.d].ids[S.W.i]), need = (id) => item(id).cardio ? 1 : item(id).sets;
const left = () => DAYS[S.W.d].ids.reduce((a, id, i) => a + Math.max(0, need(id) - S.W.sets[i].length), 0);
function startW(d) { const ids = DAYS[d].ids; S.W = { d, i: 0, sets: ids.map(() => []), vals: ids.map(id => ({ kg: L[id] ? L[id].next.kg : 0, reps: L[id] ? L[id].next.reps : CARDIO[id].min })), t0: Date.now(), rest: null, prs: [], msg: "", edit: null }; nav("workout") }
function workout() {
  const x = S.W, ids = DAYS[x.d].ids, l = cur(), v = x.vals[x.i], ss = x.sets[x.i], n = need(l.id), fin = left() === 0, ed = x.edit;
  const head = `<div class="top"><button class="ib" ${act("min")} aria-label="Leave workout running">${I.back.replace("<svg", '<svg style="transform:rotate(-90deg)"')}</button><span class="n" id="clock" style="font-size:22px;padding:0">${T((Date.now() - x.t0) / 1000)}</span><button class="ib" ${act("wmenu")} aria-label="More options">${I.dots}</button></div>
    <div class="segs">${ids.map((id, i) => `<button class="${i === x.i ? "on" : ""}" ${act("jump", i)} aria-label="${item(id).name}, ${x.sets[i].length} of ${need(id)} done"><i><u style="width:${Math.min(1, x.sets[i].length / need(id)) * 100}%"></u></i></button>`).join("")}</div>`;
  const why = x.msg ? `<p class="why"><span class="pr">${I.up}${x.msg}</span></p>` : `<p class="why">${l.cardio ? l.why : ss.length >= n ? "All sets done. Swipe for the next one." : l.next.why}</p>`;
  const st = (k, lab, u, val, w4) => `<div class="step"><button class="pm" data-step="${k}" data-by="-1" aria-label="Less ${lab}">${I.minus}</button><label class="val${w4 ? " w4" : ""}"><input data-val="${k}" inputmode="decimal" style="${wCh(f(val))}" value="${f(val)}" aria-label="${lab}"><span>${u}</span></label><button class="pm" data-step="${k}" data-by="1" aria-label="More ${lab}">${I.plus}</button></div>`;
  const chips = l.cardio ? "" : `<div class="sets">${Array.from({ length: Math.max(n, ss.length) }, (_, j) => ss[j] ? `<button class="done${ed === j ? " now" : ""}" ${act("editset", j)} aria-label="Edit set ${j + 1}: ${aimU(l, ss[j])}">${aim(l, ss[j])}<small>${ss[j].warm ? "Warm-up" : "Set " + (j + 1)}</small></button>` : `<span class="${j === ss.length && ed == null ? "now" : ""}">${j === ss.length ? aim(l, v) : "–"}<small>Set ${j + 1}</small></span>`).join("")}</div>`;
  const r = x.rest, lt = r ? Math.max(0, Math.ceil((r.end - Date.now()) / 1000)) : 0;
  const rest = r ? `<div class="rest" role="timer" aria-label="Rest timer"><div class="bar" id="rbar" style="transform:scaleX(${lt / r.total})"></div><b id="rt">${T(lt)}</b><span class="m" id="rl">${lt ? "Rest" : "Go when ready"}</span><button ${act("resti", -15)} aria-label="15 seconds less">−15</button><button ${act("resti", 15)} aria-label="15 seconds more">+15</button><button ${act("restx")}>Skip</button></div>` : l.cardio || fin || ed != null || ss.length >= n ? "" : `<div class="rest idle"><b>${T(l.rest)}</b><span class="m">Rest starts when you log</span></div>`;
  const cta = ed != null ? `<button class="btn" ${act("saveset")}>Save set ${ed + 1}</button><button class="btn d" ${act("delset")}>Delete set</button>` : fin ? `<button class="btn" ${act("finish")}>Finish workout</button>` : ss.length >= n ? `<button class="btn" ${act("nextex")}>Next: ${item(ids[nextI()]).name}</button>` : `<button class="btn" id="log" ${act("log")}>${l.cardio ? `Log ${f(v.reps)} minutes` : `Log set ${ss.length + 1} of ${n}`}</button>`;
  return { html: `${head}<div class="ex"><div style="flex:1;min-width:0"><p class="sm mu b">Exercise ${x.i + 1} of ${ids.length}</p><h1 tabindex="-1">${l.name}</h1>${why}</div><button ${act("how", l.id)} aria-label="How to do ${l.name}">${th(l)}</button></div>${chips}
    <div class="load" id="load">${l.cardio ? "" : loadArt(l, v.kg)}</div>${l.cardio ? st("reps", "minutes", "min", v.reps) : `${l.eq === "body" ? "" : st("kg", "weight", "kg", v.kg, true)}${st("reps", "reps", "reps", v.reps)}`}`, dock: rest + cta };
}
const nextI = () => { const ids = DAYS[S.W.d].ids; for (let j = 1; j <= ids.length; j++) { const i = (S.W.i + j) % ids.length; if (S.W.sets[i].length < need(ids[i])) return i } return S.W.i };
function logSet(warm) {
  const x = S.W, i = x.i, l = cur(), v = x.vals[i], ss = x.sets[i]; ss.push({ kg: v.kg, reps: v.reps, warm }); x.msg = ""; if (navigator.vibrate) navigator.vibrate(12);
  if (l.cardio) { x.rest = null } else {
    if (!warm && !x.prs.some(p => p.id === l.id)) { const t = recOf(l, v); if (t) { x.prs.push({ id: l.id, kg: v.kg, reps: v.reps, t }); x.msg = t } }
    const s = warm ? 60 : l.rest; x.rest = left() ? { end: Date.now() + s * 1000, total: s } : null;
  }
  if (ss.length >= need(l.id) && left()) { const m = x.msg; x.i = nextI(); x.msg = ""; render("fwd"); toast(`${l.name} done${m ? ". " + m : ""}`, null, true) } else render();
}
function finish() {
  const x = S.W, k = TODAY, vol = x.sets.reduce((a, ss, i) => a + (item(DAYS[x.d].ids[i]).cardio ? 0 : ss.reduce((b, s) => b + s.kg * s.reps, 0)), 0), n = x.sets.flat().length;
  S.last = { d: x.d, sets: x.sets, vol, prs: x.prs, min: x.demo ? 56 : Math.max(1, Math.round((Date.now() - x.t0) / 6e4)) }; S.done[x.d] = S.done[x.d] || k; S.skip = false; S.sessions = [{ k, d: x.d, min: S.last.min, live: S.last }, ...S.sessions.filter(s => s.k !== k)]; S.W = null; if (navigator.vibrate) navigator.vibrate([20, 60, 30]); replace("done");
}

// ------------------------------------------------------------ sheets
let sheet, scrim, toastEl, tt, opener;
function open(h) { toastEl.classList.remove("on"); opener = document.activeElement; sheet.innerHTML = h; sheet.scrollTop = 0; sheet.classList.add("on"); scrim.classList.add("on"); const t = $("h3", sheet); sheet.setAttribute("aria-label", t ? t.textContent : "Options"); sheet.focus({ preventScroll: true }) }
function close() { if (!sheet.classList.contains("on")) return; sheet.classList.remove("on"); scrim.classList.remove("on"); if (opener && opener.isConnected) opener.focus({ preventScroll: true }) }
function toast(m, undo, hi) { clearTimeout(tt); toastEl.innerHTML = `<span>${esc(m)}</span>${undo ? "<button>Undo</button>" : ""}`; if (undo) $("button", toastEl).onclick = () => { undo(); toastEl.classList.remove("on"); render() }; toastEl.classList.toggle("hi", !!hi); toastEl.classList.add("on"); tt = setTimeout(() => toastEl.classList.remove("on"), undo ? 5000 : 2200) }
const stepper = (k, lab, u, v) => `<p class="lab">${lab}</p><div class="step"><button class="pm" data-step="${k}" data-by="-1" aria-label="Less ${lab}">${I.minus}</button><label class="val w4"><input data-val="${k}" inputmode="decimal" style="${wCh(f(v))}" value="${f(v)}" aria-label="${lab}"><span>${u}</span></label><button class="pm" data-step="${k}" data-by="1" aria-label="More ${lab}">${I.plus}</button></div>`;
let Q = null; // values of the sheet that is open: {kg, reps, ...}
const A = {
  back() { if (depth > 0) history.back(); else nav(({ day: "plan", library: "today", routines: "plan", settings: "today", history: "history" })[route()[0]] || "progress") },
  start(d) { if (S.W) return nav("workout"); startW(+d) }, min() { nav("today") }, resume() { nav("workout") },
  log() { logSet(false) }, jump(i) { const x = S.W, o = x.i; x.i = +i; x.msg = ""; x.edit = null; render(x.i > o ? "fwd" : x.i < o ? "back" : "") }, nextex() { A.jump(nextI()) },
  editset(j) { const x = S.W; if (x.edit === +j) { x.edit = null; x.vals[x.i] = x.keep; return render() } if (x.edit == null) x.keep = { ...x.vals[x.i] }; x.edit = +j; x.vals[x.i] = { ...x.sets[x.i][j] }; render() },
  saveset() { const x = S.W; Object.assign(x.sets[x.i][x.edit], x.vals[x.i]); x.vals[x.i] = x.keep; x.edit = null; render(); toast("Set updated", null, true) },
  delset() { const x = S.W, i = x.i, j = x.edit, s = x.sets[i].splice(j, 1)[0]; x.vals[i] = x.keep; x.edit = null; render(); toast("Set deleted", () => x.sets[i].splice(j, 0, s), true) },
  resti(n) { const r = S.W.rest; r.end = Math.max(Date.now(), r.end) + n * 1000; r.total = Math.max(r.total, (r.end - Date.now()) / 1000); render() }, restx() { S.W.rest = null; render() },
  finish() { close(); finish() }, finishdone() { replace("today") },
  wmenu() { const x = S.W, l = cur(), n = x.sets.flat().length; open(`<h3>${l.name}</h3><div class="rows">${l.cardio ? "" : `<button class="row" ${act("warm")}><span class="m"><b>Log this as a warm-up</b><span>Kept out of your records</span></span></button>`}<button class="row" ${act("swap")}><span class="m"><b>Swap for another exercise</b><span>Machine taken? Pick a similar one</span></span></button><button class="row" ${act("how", l.id)}><span class="m"><b>How to do it</b></span></button><button class="row" ${act("filldemo")}><span class="m"><b>Skip ahead to the last set</b><span>Preview only, to see the finish quickly</span></span></button></div>${n ? `<button class="btn g" ${act("early")}>Finish early with ${n} of ${planned(x.d)} sets</button>` : ""}<button class="btn d" ${act("discard")}>Discard workout</button>`) },
  warm() { close(); logSet(true); S.W.sets[S.W.i].length }, early() { close(); finish() },
  discard() { const w = S.W; close(); S.W = null; replace("today"); toast("Workout discarded", () => { S.W = w }) },
  filldemo() { close(); const x = S.W, ids = DAYS[x.d].ids; x.demo = 1; ids.forEach((id, i) => { const l = item(id), last = i === ids.length - 1; while (x.sets[i].length < need(id) - (last ? 1 : 0)) x.sets[i].push({ ...x.vals[i] }); if (L[id] && !last && !x.prs.some(p => p.id === id)) { const v = x.vals[i], t = recOf(l, v); if (t) x.prs.push({ id, kg: v.kg, reps: v.reps, t }) } }); x.i = ids.length - 1; x.rest = null; x.msg = ""; x.edit = null; render("fwd") },
  swap() { const l = cur(), xs = Object.values(L).filter(q => q.id !== l.id && l.m && q.m[0] === l.m[0]); open(`<h3>Swap ${l.name}</h3><p class="mu">${xs.length ? "These train the same muscle." : "No close match in this preview. The full app suggests from 886."}</p><div class="rows photos">${xs.map(q => `<button class="row" ${act("nope")}>${th(q)}<span class="m"><b>${q.name}</b><span>${q.m[0]}</span></span><span class="r"><b>${aim(q, q.next)}</b></span></button>`).join("")}</div><button class="btn g" ${act("close")}>Keep ${l.name}</button>`) },
  how(id) { const l = item(id); open(`<h3>${l.name}</h3><img src="img/${l.img}.jpg" alt="${l.name}" style="width:100%;border-radius:16px;margin-top:8px">${l.cues ? `<ol>${l.cues.map(c => `<li>${c}</li>`).join("")}</ol>` : `<p style="margin-top:12px">${l.why}</p>`}<button class="btn g" ${act("close")}>Close</button>`) },
  close() { close() }, nope() { close(); toast("Not part of this preview. It works like today's app") },
  cant() { const w = week(), d = w.next, was = S.skip; S.skip = true; const n = week(); S.skip = was; open(`<h3>Move ${DAYS[d].name.toLowerCase()} to ${when(n.at[d])}?</h3><p class="mu">${fits(n)}</p><button class="btn" ${act("skip")}>Move to ${when(n.at[d])}</button><button class="btn q" ${act("close")}>Keep it today</button>`) },
  skip() { S.skip = true; close(); render("in") }, unskip() { S.skip = false; render("in") },
  daymenu(d) { const dn = S.done[d]; open(`<h3>${DAYS[d].name}</h3><div class="rows"><button class="row" ${act("mark", d)}><span class="m"><b>${dn ? "Mark as not done" : "Mark as done today"}</b><span>${dn ? "Puts it back in this week" : "For a session you didn't log"}</span></span></button><button class="row" ${act("nope")}><span class="m"><b>Edit exercises</b></span></button></div>`) },
  mark(d) { const was = { ...S.done }; if (S.done[d]) delete S.done[d]; else S.done[d] = TODAY; close(); render(); toast(S.done[d] ? "Marked as done" : "Back in this week", () => { S.done = was }) },
  habit(k) { S.habits[k] = !S.habits[k]; render() }, bodymode(k) { S.bodyMode = k; render() }, month(m) { if (m) { S.month = m; render() } },
  theme(k) { S.theme = k; theme(); render() }, sync() { S.sync = !S.sync; render() }, fav(id) { S.fav[id] = !S.fav[id]; render() }, clearq() { S.lib = ""; render() },
  fix() { S.fix = true; render(); toast("Done. Legs lead from Monday") }, unfix() { S.fix = false; render() },
  gymdays() { const h = () => `<h3>Which days can you train?</h3><p class="mu">Choose all that fit. Sessions only land on these.</p><div class="days" style="margin-top:16px">${[1, 2, 3, 4, 5, 6, 0].map(d => `<button role="checkbox" aria-checked="${S.gym.includes(d)}" aria-label="${["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][d]}" ${act("gd", d)}>${"SMTWTFS"[d]}</button>`).join("")}</div><p style="margin-top:14px">${fits(week()) || "This week is already done."}</p><button class="btn" ${act("close")}>Use these days</button>`; if (sheet.classList.contains("on")) sheet.innerHTML = h(); else open(h()) },
  gd(d) { d = +d; if (S.gym.includes(d)) { if (S.gym.length === 1) return toast("Keep at least one day"); S.gym = S.gym.filter(x => x !== d) } else S.gym.push(d); render(); A.gymdays() },
  plans() { open(`<h3>Training plan</h3><p class="mu">Choose one. Your log stays the same.</p><div class="rows" style="--ind:40px">${[["V-Taper 4-Day", "4 days a week, fits around missed days", 1], ["Greek God 3-Day", "Monday, Wednesday, Friday"], ["No plan", "Just log, or use your own routines"]].map(x => `<button class="row" role="radio" aria-checked="${!!x[2]}" ${act(x[2] ? "close" : "nope")}><i class="rad"></i><span class="m"><b>${x[0]}</b><span>${x[1]}</span></span></button>`).join("")}</div>`) },
  goal() { open(`<h3>What are you building?</h3><div class="rows" style="--ind:40px">${[["V-taper recomp", "Wider shoulders and back, smaller waist", 1], ["All-round muscle", "Every group equally"], ["Strength", "Heavier squat, press and deadlift"]].map(x => `<button class="row" role="radio" aria-checked="${!!x[2]}" ${act(x[2] ? "close" : "nope")}><i class="rad"></i><span class="m"><b>${x[0]}</b><span>${x[1]}</span></span></button>`).join("")}</div>`) },
  checkin() { const b = S.body[S.body.length - 1]; Q = { waist: b.waist, bw: b.kg }; open(`<h3>Weekly check-in</h3><p class="mu">Same morning each week, before food.</p>${stepper("waist", "Waist at the belly button", "cm", b.waist)}${stepper("bw", "Body weight", "kg", b.kg)}<button class="btn" ${act("savecheck")}>Save check-in</button>`) },
  savecheck() { const was = S.body; S.body = [...S.body.filter(x => x.k !== TODAY), { k: TODAY, waist: Q.waist, kg: Q.bw }]; close(); render(); toast("Saved. Next check-in in a week", () => { S.body = was }) },
  quick(id) { const l = L[id]; Q = { id, kg: l.next.kg, reps: l.next.reps }; open(`<h3>${l.name}</h3><p class="mu">Last time ${aimU(l, l.hist[l.hist.length - 1])}. Aim for ${aimU(l, l.next)}.</p>${l.eq === "body" ? "" : stepper("kg", "Weight", "kg", l.next.kg)}${stepper("reps", "Reps", "reps", l.next.reps)}<button class="btn" ${act("quicklog")}>Log set</button>`) },
  quicklog() { const q = Q; let x = S.extra.find(e => e.id === q.id); if (!x) S.extra.push(x = { id: q.id, sets: [] }); const s = { kg: q.kg, reps: q.reps }; x.sets.push(s); close(); render(); toast(`Set ${x.sets.length} logged: ${aimU(L[q.id], s)}`, () => { x.sets.pop(); if (!x.sets.length) S.extra = S.extra.filter(e => e !== x) }) },
  plates() { Q = { pk: 60 }; open(`<h3>Plate calculator</h3>${stepper("pk", "Total weight", "kg", 60)}<div id="pa" style="margin-top:18px">${loadArt({ eq: "bar" }, 60)}</div><button class="btn g" ${act("close")}>Close</button>`) }
};
const LIM = { kg: [0, 400], reps: [1, 100], waist: [40, 200], bw: [30, 300], pk: [20, 400] };
function setVal(k, v, inp) { // shared by the workout and the sheets
  const [lo, hi] = LIM[k]; v = Math.min(hi, Math.max(lo, Math.round(v * 100) / 100)); if (inp) { inp.value = f(v); inp.style.cssText = wCh(f(v)) }
  if (sheet.classList.contains("on")) { Q[k] = v; if (k === "pk") $("#pa").innerHTML = loadArt({ eq: "bar" }, v); return }
  const x = S.W, l = cur(); x.vals[x.i][k] = v; if (k === "kg") $("#load").innerHTML = loadArt(l, v); const now = $(".sets .now"); if (now && x.edit == null) now.firstChild.textContent = aim(l, x.vals[x.i]); if (l.cardio && $("#log")) $("#log").textContent = `Log ${f(v)} minutes`;
}
const getVal = k => sheet.classList.contains("on") ? Q[k] : S.W.vals[S.W.i][k];
const stepBy = k => k === "kg" ? (sheet.classList.contains("on") ? L[Q.id].step : cur().step) : k === "waist" || k === "bw" ? .1 : k === "pk" ? 2.5 : 1;

// ------------------------------------------------------------ routing and rendering
let depth = 0, lastHash = "", scrolls = {}, dirn = "in", swapNext = false;
const route = () => decodeURIComponent(location.hash.replace(/^#\/?/, "") || "today").split("/"), TABS = [["today", "Today"], ["plan", "Plan"], ["progress", "Progress"], ["history", "History"], ["coach", "Coach"]];
const isTab = r => TABS.some(t => t[0] === r);
function nav(r) { if (location.hash === "#/" + r) return render(); depth++; dirn = isTab(r) ? "in" : "fwd"; if (isTab(r)) { depth = 0; delete scrolls["#/" + r] } location.hash = "/" + encodeURI(r) }
function replace(r) { dirn = "in"; swapNext = true; location.replace("#/" + r) }
function theme() { const light = S.theme === "light" || (S.theme === "auto" && matchMedia("(prefers-color-scheme: light)").matches); document.documentElement.classList.toggle("light", light); let m = $("meta[name=theme-color]"); if (!m) { m = document.createElement("meta"); m.name = "theme-color"; document.head.append(m) } m.content = light ? "#dfe5eb" : "#28313d" }
function render(anim) {
  const [n, ...rest] = route(), fresh = location.hash !== lastHash, old = $(".view"), y = old ? old.scrollTop : 0; if (fresh && lastHash) scrolls[lastHash] = y;
  const s = (R[n] || R.today)(rest.join("/") || undefined), resume = S.W && !s.wk ? `<button class="resume" ${act("resume")}><span class="m"><b>${DAYS[S.W.d].name}</b><span class="n mu" id="clock">${T((Date.now() - S.W.t0) / 1000)}</span></span><span class="pill">Resume workout</span></button>` : "", dock = resume || s.dock || "", tabs = s.tab !== "none";
  $("#root").innerHTML = `<div class="banner">Design preview — not your live app · sample data</div><main class="view${s.wk ? " wk" : ""}">${s.html}</main>${dock ? `<div class="dock${tabs ? "" : " last"}">${dock}</div>` : ""}${tabs ? `<nav class="tabs" aria-label="Main">${TABS.map(([k, l]) => `<button class="${s.tab === k ? "on" : ""}" ${s.tab === k ? 'aria-current="page"' : ""} ${go(k)}>${I[k]}${l}${k === "coach" && !S.seen ? '<i role="img" aria-label="New review"></i>' : ""}</button>`).join("")}</nav>` : ""}`;
  const v = $(".view"), a = anim || (fresh ? dirn : ""); if (a) v.classList.add(a); v.scrollTop = fresh ? (scrolls[location.hash] || 0) : y; if (fresh && lastHash) { const h = $("h1", v); h && h.focus({ preventScroll: true }) } lastHash = location.hash; dirn = "in";
  document.title = `${($("h1", v) || {}).textContent || "Lift Log"} · Lift Log design preview`;
}
function tick() {
  const x = S.W; if (!x) return; const c = $("#clock"); if (c) c.textContent = T((Date.now() - x.t0) / 1000);
  if (x.rest && $("#rt")) { const lt = Math.max(0, Math.ceil((x.rest.end - Date.now()) / 1000)); $("#rt").textContent = T(lt); $("#rbar").style.transform = `scaleX(${lt / x.rest.total})`; if (!lt && !x.rest.over) { x.rest.over = 1; $("#rl").textContent = "Go when ready"; if (navigator.vibrate) navigator.vibrate([40, 60, 40]) } }
}
function boot() {
  document.title = "Lift Log design preview"; document.body.insertAdjacentHTML("beforeend", '<div class="scrim"></div><div class="sheet" role="dialog" aria-modal="true" tabindex="-1"></div><div class="toast" role="status"></div>'); sheet = $(".sheet"); scrim = $(".scrim"); toastEl = $(".toast"); scrim.onclick = close;
  let hold, held = false;
  document.addEventListener("click", e => { const m = e.target.closest("svg [data-m]"); if (m) { e.stopPropagation(); return nav("muscle/" + m.dataset.m) } const s = e.target.closest("[data-step]"); if (s) { if (held) { held = false; return } bumpBy(s); return } const b = e.target.closest("[data-go],[data-act]"); if (!b || b.disabled) return; if (b.dataset.go) { close(); nav(b.dataset.go) } else A[b.dataset.act](b.dataset.v) });
  const bumpBy = s => { const k = s.dataset.step, by = +s.dataset.by, st = stepBy(k); setVal(k, Math.round((getVal(k) + by * st) / st) * st, $(`[data-val=${k}]`, s.parentNode)) };
  document.addEventListener("pointerdown", e => { const s = e.target.closest("[data-step]"); held = false; if (s) hold = setTimeout(function again() { held = true; bumpBy(s); hold = setTimeout(again, 90) }, 420) }); ["pointerup", "pointercancel"].forEach(t => document.addEventListener(t, () => clearTimeout(hold)));
  document.addEventListener("focusin", e => { if (e.target.dataset && e.target.dataset.val) e.target.select() });
  document.addEventListener("change", e => { const k = e.target.dataset && e.target.dataset.val; if (k) { const v = parseFloat(e.target.value.replace(",", ".")); setVal(k, Number.isFinite(v) ? v : getVal(k), e.target) } });
  document.addEventListener("input", e => { if (e.target.dataset.val) e.target.style.cssText = wCh(e.target.value); if (e.target.id === "q") { S.lib = e.target.value; $("#libl").innerHTML = libList() } });
  document.addEventListener("keydown", e => { if (e.key === "Escape") close(); if (e.key === "Enter" && e.target.dataset && e.target.dataset.val) e.target.blur(); if (e.key === "Tab" && sheet.classList.contains("on")) { const fs = [...sheet.querySelectorAll("button,input")]; if (!fs.length) return; const i = fs.indexOf(document.activeElement); if (e.shiftKey ? i <= 0 : i === fs.length - 1) { e.preventDefault(); fs[e.shiftKey ? fs.length - 1 : 0].focus() } } });
  let p = null; document.addEventListener("touchstart", e => { const t = e.touches[0]; p = e.touches.length === 1 && t.clientX > 28 && e.target.closest(".wk") && !e.target.closest("input,.pm") ? [t.clientX, t.clientY] : null }, { passive: true });
  document.addEventListener("touchend", e => { if (!p || !S.W || route()[0] !== "workout") return; const t = e.changedTouches[0], dx = t.clientX - p[0], dy = t.clientY - p[1], n = DAYS[S.W.d].ids.length; p = null; if (Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(dy)) { const i = S.W.i + (dx < 0 ? 1 : -1); if (i >= 0 && i < n) A.jump(i) } }, { passive: true });
  addEventListener("hashchange", () => { close(); if (!swapNext && dirn === "in" && !isTab(route()[0]) || (dirn === "in" && depth > 0 && !swapNext)) { depth = Math.max(0, depth - 1); dirn = "back" } swapNext = false; render() });
  matchMedia("(prefers-color-scheme: light)").addEventListener("change", theme); setInterval(tick, 500); theme(); render();
  if ("serviceWorker" in navigator && location.protocol !== "file:") navigator.serviceWorker.register("sw.js", { scope: "./" }).catch(() => { });
}
boot();
})();
