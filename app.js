"use strict";
/* Lift Log v7: single-page PWA. Data lives in localStorage "liftlog.v1" (shape kept from v1; v4 adds routines, sessions, live;
   v5 the optional physique goal; v6 the optional plan, body and habits; v7 only optional fields on sessions, plan and live items).
   Trends, records and coaching live in coach.js, the weekly plan and recomp in plan.js, the path, levels and tabs in path.js,
   the sync to your own computer in sync.js. */

// ---------------------------------------------------------------- data model
const MUSCLES = {
  Chest: ["Upper chest", "Mid chest", "Lower chest"],
  Back: ["Lats", "Upper back", "Traps", "Lower back"],
  Shoulders: ["Front delts", "Side delts", "Rear delts"],
  Arms: ["Biceps", "Triceps", "Forearms"],
  Core: ["Abs", "Obliques"],
  Legs: ["Quads", "Hamstrings", "Glutes", "Calves", "Adductors", "Abductors"],
  Cardio: ["Cardio"]
};
const ALL_MUSCLES = Object.values(MUSCLES).flat().filter(m => m !== "Cardio");
const GROUP_OF = {}; Object.entries(MUSCLES).forEach(([g, ms]) => ms.forEach(m => GROUP_OF[m] = g));
const EQUIP_GROUPS = { Barbell: ["barbell", "ez bar"], Dumbbell: ["dumbbell"], Cable: ["cable"], Machine: ["machine"],
  Bodyweight: ["body", "none"], Kettlebell: ["kettlebell"], Bands: ["bands"], Other: ["other", "ball", "med ball", "foam roller"] };
const EQUIP_LABEL = { barbell: "Barbell", "ez bar": "EZ bar", dumbbell: "Dumbbell", cable: "Cable", machine: "Machine", body: "Bodyweight",
  none: "No equipment", kettlebell: "Kettlebell", bands: "Bands", other: "Other", ball: "Exercise ball", "med ball": "Medicine ball", "foam roller": "Foam roller" };
const IMG_CDN = "https://cdn.jsdelivr.net/gh/yuhonas/free-exercise-db@main/exercises/";

const APP_V = "7.0.2", DATA_V = 4;
const KEY = "liftlog.v1", UIKEY = "liftlog.ui";
// Safety copies, never sent anywhere: the last good log (refreshed on every open), the log as it was before v7, and anything that couldn't be read.
const BAK = "liftlog.v1.backup", OLD = "liftlog.v1.before-v7", BAD = "liftlog.v1.unreadable";
const DEF = () => ({ log: {}, custom: [], goals: { sets: 15, groups: 3, cardio: 20, days: 3 } });
const lsGet = k => { try { return localStorage.getItem(k) } catch (e) { return null } };
const lsPut = (k, v) => { try { localStorage.setItem(k, v); return localStorage.getItem(k) === v } catch (e) { return false } };
const parseLog = raw => { try { const d = JSON.parse(raw); return d && typeof d === "object" && !Array.isArray(d) ? d : null } catch (e) { return null } };
const hasSets = ents => Array.isArray(ents) && ents.some(en => en && en.sets && en.sets.length);
const nDays = d => d && d.log ? Object.keys(d.log).filter(k => hasSets(d.log[k])).length : 0;
let loadNote = ""; // told to the user once, after the app has opened
let S = load();
let UI = (() => { try { return JSON.parse(localStorage.getItem(UIKEY)) || {} } catch (e) { return {} } })();
function load() {
  const raw = lsGet(KEY); let d = raw == null ? null : parseLog(raw);
  if (d) { // readable: keep a copy to fall back on
    if ((+d.v || 0) < DATA_V && nDays(d) && lsGet(OLD) == null) lsPut(OLD, raw);
    if (nDays(d) && nDays(d) >= nDays(parseLog(lsGet(BAK)))) lsPut(BAK, raw);
  } else { // missing or damaged: set the damaged text aside and use the last good copy
    if (raw) lsPut(BAD, raw);
    d = parseLog(lsGet(BAK)); if (d && nDays(d)) loadNote = `Your log was restored from this phone's own copy (${nDays(d)} days)`; else if (raw) loadNote = "Your saved log couldn't be read. A copy was kept. Import a backup in Settings";
  }
  return migrate(d || DEF());
}
function migrate(d) { // additive only: fills in what's missing, never removes or rewrites anything
  // v1 → v2: same keys, plus fav[] and v. Old entries {ex, sets:[{reps,kg}|{min}], t} are untouched.
  if (!d.log || typeof d.log !== "object") d.log = {};
  if (!Array.isArray(d.custom)) d.custom = [];
  d.goals = Object.assign({ sets: 15, groups: 3, cardio: 20, days: 3 }, d.goals || {});
  if (!Array.isArray(d.fav)) d.fav = [];
  // v3 (Lift Log v4): routines[], sessions[], live (the workout in progress) and an optional w:1 on warm-up sets
  if (!Array.isArray(d.routines)) d.routines = [];
  if (!Array.isArray(d.sessions)) d.sessions = [];
  if (d.live && !(d.live.start && Array.isArray(d.live.q))) d.live = null;
  if (!d.live) d.live = null;
  // v4 (Lift Log v7): optional sessions[].plan/day/items, plan.skip/lead/prev, live.q[].add. Nothing to fill in.
  d.v = Math.max(DATA_V, +d.v || 0);
  return d;
}
function writeS(replacing) { // every write of the log goes through here
  const raw = lsGet(KEY), cur = raw == null ? null : parseLog(raw);
  if (raw && !cur) lsPut(BAD, raw);
  if (cur && cur.log && !replacing) { // one action removes at most one day; if more would vanish, something is wrong, so they stay
    const gone = Object.keys(cur.log).filter(k => hasSets(cur.log[k]) && !hasSets(S.log[k]));
    if (gone.length > 1) { lsPut(BAK, raw); gone.forEach(k => S.log[k] = cur.log[k]) }
  }
  const s = JSON.stringify(S); if (lsPut(KEY, s)) return true;
  try { localStorage.removeItem(BAD); localStorage.removeItem(OLD) } catch (e) { } // storage is full: the live log matters more than the oldest copies
  return lsPut(KEY, s);
}
function save(replacing) { LAST = null; COACH = null; if (!writeS(replacing === true)) toast("Couldn't save: storage is full"); dirty(); syncSoon() }
function saveUI() { try { localStorage.setItem(UIKEY, JSON.stringify(UI)) } catch (e) { } }
addEventListener("storage", e => { // the app is open twice: take over what the other one saved instead of writing over it
  if (e.key !== KEY || !e.newValue) return; const d = parseLog(e.newValue); if (!d) return;
  S = migrate(d); LAST = null; COACH = null; rebuildIndex(); if (stacks[tab]) dirty();
});
function exportBackup() { const b = new Blob([JSON.stringify(S, null, 1)], { type: "application/json" }), a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = "liftlog-" + today() + ".json"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000) }
function mergeLog(d) { // add what's missing here; nothing that's already here is removed
  Object.keys(d.log).forEach(k => {
    if (!hasSets(d.log[k])) return; if (!hasSets(S.log[k])) { S.log[k] = d.log[k]; return }
    d.log[k].forEach(en => { if (!en || !en.sets) return; const mine = S.log[k].find(x => x.ex === en.ex); if (!mine) S.log[k].push(en); else if (en.sets.length > mine.sets.length) mine.sets = en.sets });
  });
  const add = (key, same) => (d[key] || []).forEach(x => { if (!(S[key] = S[key] || []).some(y => same(x, y))) S[key].push(x) });
  add("custom", (x, y) => x[0] === y[0]); add("fav", (x, y) => x === y); add("sessions", (x, y) => x.id === y.id || x.start === y.start); add("routines", (x, y) => x.id === y.id || (x.plan && x.plan === y.plan && x.day === y.day)); add("body", (x, y) => x.k === y.k); if (S.body && !S.body.length) delete S.body;
  if (d.habits) S.habits = Object.assign({}, d.habits, S.habits); ["physique", "plan", "unit"].forEach(k => { if (d[k] != null && S[k] == null) S[k] = d[k] });
}
async function importBackup(file) {
  let d = null; try { d = parseLog(await file.text()); if (d && d.data && d.data.log) d = d.data } catch (e) { }
  if (!d || !d.log || typeof d.log !== "object" || Array.isArray(d.log)) { toast("That file isn't a Lift Log backup"); return }
  d = migrate(d); const was = JSON.stringify(S), n = nDays(d), m = nDays(S);
  const done = msg => { rebuildIndex(); renameOld(); save(true); closeSheet(); toast(msg, ["Undo", () => { S = migrate(JSON.parse(was)); rebuildIndex(); save(true) }]) };
  const replace = () => { lsPut(BAK, was); S = d; done(`Backup imported: ${n} day${n === 1 ? "" : "s"}`) };
  if (!m) { replace(); return }
  openSheet(`<h3>Import this backup?</h3><p class="sub num">The file has ${n} training day${n === 1 ? "" : "s"}. This phone has ${m}.</p><button class="btn" id="imerge">Add what's missing here</button><button class="btn ghost" id="irep">Replace everything on this phone</button><button class="btn quiet" id="icancel">Cancel</button>`, sh => {
    sh.querySelector("#imerge").onclick = () => { mergeLog(d); done(`Backup added. ${nDays(S)} days now`) };
    sh.querySelector("#irep").onclick = replace; sh.querySelector("#icancel").onclick = closeSheet;
  });
}

let CAT = [], BYNAME = new Map(), HOW = null;
function exRec(r) { return { id: r[0], name: r[1], kind: r[2], eq: r[3], m: r[4], sec: r[5], lvl: r[6], pop: !!(r[7] & 1), img: !!(r[7] & 2), iso: !!(r[7] & 4), alt: r[8] } }
function rebuildIndex() {
  BYNAME = new Map();
  CAT.forEach(e => BYNAME.set(e.name, e));
  S.custom.forEach(([n, ms]) => { if (!BYNAME.has(n)) BYNAME.set(n, { id: "", name: n, kind: (ms || []).includes("Cardio") ? "c" : "w", eq: "other", m: ms || [], sec: [], custom: true }) });
  CAT_ALL = [...BYNAME.values()];
  CAT_ALL.forEach(e => e.q = (e.name + " " + (e.alt || "") + " " + e.m.join(" ") + " " + (GROUP_OF[e.m[0]] || "") + " " + (EQUIP_LABEL[e.eq] || "") + (e.kind === "s" ? " stretch" : "") + " " + (ALSO[e.name] || "") + " " + (NICK[e.name] || "")).toLowerCase());
}
const ALSO = { "Cable crossover": "cable fly flye", "Machine bench press": "machine chest press" }; // common gym names the database doesn't use
let CAT_ALL = [];
function renameOld() { // v2.0 saved database names as-is ("Bent Over Two-Arm Long Bar Row"); v2.1 shows them in sentence case
  const alias = new Map(); CAT.forEach(e => { if (e.alt && !BYNAME.has(e.alt)) alias.set(e.alt, e.name) });
  let n = 0;
  Object.values(S.log).forEach(ents => ents.forEach(en => { if (!BYNAME.has(en.ex) && alias.has(en.ex)) { en.ex = alias.get(en.ex); n++ } }));
  S.fav = S.fav.map(f => !BYNAME.has(f) && alias.has(f) ? (n++, alias.get(f)) : f);
  if (n) writeS();
  LAST = null;
}
function exOf(name) {
  return BYNAME.get(name) || { id: "", name, kind: "w", eq: "other", m: [], sec: [], unknown: true };
}
const isTimed = e => e.kind !== "w";

// ---------------------------------------------------------------- dates & stats
const pad2 = n => String(n).padStart(2, "0");
const dkey = d => { d = d || new Date(); return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate()) };
const today = () => dkey();
const kdate = k => new Date(k + "T12:00");
const daysAgo = k => Math.round((kdate(today()) - kdate(k)) / 864e5);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmt = n => { n = +n || 0; return Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100) };
// units: weights are always stored in kg; S.unit = "lb" only changes what's shown and typed
const LB = 2.20462;
const unit = () => S.unit === "lb" ? "lb" : "kg";
const uf = () => S.unit === "lb" ? LB : 1;
const toU = kg => S.unit === "lb" ? Math.round((+kg || 0) * LB * 10) / 10 : +kg || 0;
const fromU = v => S.unit === "lb" ? v / LB : v;
const wt = kg => fmt(toU(kg)) + " " + unit();
const wStep = () => S.unit === "lb" ? 5 : 2.5;

function dayStats(k) {
  const ents = S.log[k] || []; let sets = 0, cardio = 0; const groups = new Set(), ex = new Set();
  ents.forEach(en => {
    const e = exOf(en.ex); if (!en.sets.length) return; ex.add(en.ex);
    if (e.kind === "c" || (e.unknown && en.sets[0].min != null)) cardio += en.sets.reduce((a, s) => a + (+s.min || 0), 0);
    else if (e.kind === "w") { sets += work(en.sets).length; e.m.forEach(m => GROUP_OF[m] && GROUP_OF[m] !== "Cardio" && groups.add(GROUP_OF[m])) }
  });
  return { sets, cardio, groups: groups.size, ex: ex.size, ents };
}
function muscleState() { // muscle -> {last: dateKey|null, week: sets in last 7 days}
  const r = {}; ALL_MUSCLES.forEach(m => r[m] = { last: null, week: 0 });
  Object.keys(S.log).sort().forEach(k => S.log[k].forEach(en => {
    const e = exOf(en.ex); if (e.kind !== "w" || !en.sets.length) return;
    e.m.forEach(m => { if (!r[m]) return; r[m].last = k; if (daysAgo(k) < 7) r[m].week += work(en.sets).length });
  }));
  return r;
}
const heat = st => !st.last ? 0 : daysAgo(st.last) <= 2 ? 2 : daysAgo(st.last) < 7 ? 1 : 0;
function exHist(name) { // [{k, sets}] newest first
  return Object.keys(S.log).sort().reverse().map(k => ({ k, en: (S.log[k] || []).find(e => e.ex === name) })).filter(x => x.en && x.en.sets.length);
}
function bestKg(name, exceptToday) {
  let b = 0; Object.keys(S.log).forEach(k => { if (exceptToday && k === today()) return; (S.log[k] || []).forEach(en => { if (en.ex === name) en.sets.forEach(s => { if (!s.w) b = Math.max(b, +s.kg || 0) }) }) });
  return b;
}
function recentNames(limit) {
  const seen = []; Object.keys(S.log).sort().reverse().forEach(k => (S.log[k] || []).slice().reverse().forEach(en => { if (en.sets.length && !seen.includes(en.ex)) seen.push(en.ex) }));
  return seen.slice(0, limit);
}

// ---------------------------------------------------------------- last weight, history & suggestions (v3)
let LAST = null; // name -> {k, en}: the newest day with sets for each exercise (rebuilt after every save)
function lastIdx() {
  if (LAST) return LAST;
  LAST = new Map();
  Object.keys(S.log).sort().forEach(k => (S.log[k] || []).forEach(en => { if (en && en.sets && en.sets.length) LAST.set(en.ex, { k, en }) }));
  return LAST;
}
const work = sets => sets.filter(x => !x.w); // warm-up sets (w:1) never count toward bests, volume or the sets ring
function topSet(sets, timed) { // heaviest working set (ties: more reps); timed: total minutes
  if (!timed && sets.some(x => !x.w)) sets = work(sets);
  if (timed) return { min: sets.reduce((a, x) => a + (+x.min || 0), 0) };
  return sets.reduce((b, x) => (+x.kg || 0) > (+b.kg || 0) || ((+x.kg || 0) === (+b.kg || 0) && (+x.reps || 0) > (+b.reps || 0)) ? x : b, sets[0]);
}
const setText = (x, timed) => timed ? fmt(x.min) + " min" : +x.kg ? `${wt(x.kg)} × ${fmt(x.reps)}` : `${fmt(x.reps)} reps`;
const volume = (sets, timed) => (sets = timed || !sets.some(x => !x.w) ? sets : work(sets), timed) ? fmt(sets.reduce((a, x) => a + (+x.min || 0), 0)) + " min"
  : sets.some(x => +x.kg) ? Math.round(sets.reduce((a, x) => a + (+x.kg || 0) * (+x.reps || 0), 0) * uf()).toLocaleString("en") + " " + unit() : sets.reduce((a, x) => a + (+x.reps || 0), 0) + " reps";
function agoShort(k) { const n = daysAgo(k); return n <= 0 ? "today" : n < 14 ? n + "d" : n < 60 ? Math.round(n / 7) + "w" : Math.round(n / 30) + "mo" }
function agoLong(k) { const n = daysAgo(k); return n <= 0 ? "today" : n === 1 ? "yesterday" : n < 14 ? n + " days ago" : n < 60 ? Math.round(n / 7) + " weeks ago" : Math.round(n / 30) + " months ago" }
function hintHTML(e) { // trailing "60 kg · 2d" on list rows; nothing for never-logged exercises
  const L = lastIdx().get(e.name); if (!L) return "";
  const timed = isTimed(e), t = topSet(L.en.sets, timed);
  const v = timed ? fmt(t.min) + " min" : +t.kg ? wt(t.kg) : fmt(t.reps) + " reps";
  return `<span class="lw num" aria-label="Last: ${esc(v)}, ${esc(agoLong(L.k))}"><b>${esc(v)}</b><small>${agoShort(L.k)}</small></span>`;
}
function sparkSVG(vals) { // tiny trend line of top-set weight, oldest → newest
  const w = 120, h = 34, p = 4, lo = Math.min(...vals), hi = Math.max(...vals), span = hi - lo || 1;
  const pts = vals.map((v, i) => [p + i * (w - 2 * p) / (vals.length - 1), h - p - (hi === lo ? (h - 2 * p) / 2 : (v - lo) / span * (h - 2 * p))]);
  const d = pts.map((x, i) => (i ? "L" : "M") + x[0].toFixed(1) + " " + x[1].toFixed(1)).join("");
  const l = pts[pts.length - 1];
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true"><path d="${d}" fill="none" stroke="var(--fill)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="${l[0].toFixed(1)}" cy="${l[1].toFixed(1)}" r="3" fill="var(--fill)"/></svg>`;
}

// Starting-weight suggestion for an exercise with no history of its own, from the user's own related lifts.
// Conservative by design: the working weight of the related lift is converted (equipment, one-joint vs compound),
// discounted for every way the lifts differ, kept inside a band of that lift, and rounded DOWN to 2.5 kg.
const EQF = { barbell: 1, "ez bar": .85, machine: 1, cable: .75, dumbbell: .4, kettlebell: .35 }; // load vs a barbell; dumbbells per hand
const PAT = [["legpress", /leg press|sled/], ["fly", /\bfly|flye|crossover|pec deck|butterfly/], ["raise", /raise/], ["pulldown", /pulldown|pull-down|pull down/],
  ["row", /\brows?\b/], ["curl", /curl/], ["ext", /extension|pushdown|push-down|kickback|skull|crusher/], ["press", /press|push-up|dip/], ["squat", /squat/],
  ["lunge", /lunge|split|step-up|step up/], ["hinge", /deadlift|good morning|\brdl\b|hip thrust|bridge/], ["shrug", /shrug/]];
const FAM = [["Upper chest", "Mid chest", "Lower chest"], ["Lats", "Upper back"], ["Front delts", "Side delts", "Rear delts"], ["Quads", "Glutes"], ["Hamstrings", "Glutes"], ["Biceps", "Forearms"]];
function pattern(e) { const n = (e.name + " " + (e.alt || "")).toLowerCase(); const p = PAT.find(x => x[1].test(n)); return p ? p[0] : "" }
const mechF = e => (e.iso ? .5 : 1) * (pattern(e) === "legpress" ? 1.8 : 1); // one-joint lifts move ~half; leg press ~1.8× a squat
const canSuggest = e => e.kind === "w" && EQF[e.eq] != null && e.m.length > 0;
function related(t, c) { // 0 = not related enough to guess from
  const tp = t.m[0], cp = c.m[0], same = pattern(t) && pattern(t) === pattern(c);
  let s = tp === cp ? 3 : (c.m.includes(tp) || t.m.includes(cp) || FAM.some(f => f.includes(tp) && f.includes(cp))) && same ? 1.5 : 0;
  if (!s) return 0;
  return s + (same ? 2 : 0) + (t.eq === c.eq ? 1 : 0) + (t.iso === c.iso ? .5 : 0);
}
function suggestFor(e, want) { // want: top of the routine's rep range, if there is one
  if (!canSuggest(e) || lastIdx().has(e.name)) return null;
  let best = null;
  lastIdx().forEach((L, name) => {
    const c = exOf(name); if (c.name === e.name || !canSuggest(c)) return;
    const top = topSet(L.en.sets, false); if (!(+top.kg > 0) || !(+top.reps > 0)) return;
    const sc = related(e, c); if (!sc) return;
    const rank = sc - daysAgo(L.k) / 365; // prefer the closest lift, then the most recent
    if (!best || rank > best.rank) best = { rank, c, top, k: L.k };
  });
  if (!best) return null;
  const { c, top } = best, reps = want || (e.iso ? 12 : 10);
  const same = pattern(e) && pattern(e) === pattern(c);
  // equipment conversion, then one-joint/compound — only ever scaled down for that (the database's labels are rough within a movement)
  const conv = EQF[e.eq] / EQF[c.eq] * (same ? 1 : Math.min(1, mechF(e) / mechF(c)));
  let unsure = .9; if (e.m[0] !== c.m[0]) unsure *= .85; if (!same) unsure *= .85; if (e.eq !== c.eq) unsure *= .9;
  const r = Math.min(15, +top.reps), e1 = +top.kg * (1 + r / 30), atReps = e1 / (1 + reps / 30); // Epley, normalised to the target reps
  const hi = +top.kg * conv, lo = hi * .5;                                    // never above what you moved, never a scary drop
  const raw = Math.max(lo, Math.min(hi, atReps * conv * unsure));
  const kg = S.unit === "lb" ? Math.floor(raw * LB / 5) * 5 / LB : Math.floor(raw / stepOf(e)) * stepOf(e); // rounded DOWN to a loadable step
  if (kg < 2.2) return null;
  return { kg, reps, from: c, top, k: best.k, each: e.eq === "dumbbell" || e.eq === "kettlebell" };
}

// ---------------------------------------------------------------- icons
const I = {
  chev: '<svg class="chev" viewBox="0 0 8 14"><path d="M1 1l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  back: '<svg viewBox="0 0 13 21"><path d="M11 2L2.5 10.5 11 19" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  plus: '<svg viewBox="0 0 20 20"><path d="M10 3v14M3 10h14" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
  minus: '<svg viewBox="0 0 20 20"><path d="M3 10h14" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
  search: '<svg viewBox="0 0 20 20"><circle cx="8.5" cy="8.5" r="6" fill="none" stroke="currentColor" stroke-width="2"/><path d="M13 13l5 5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  x: '<svg viewBox="0 0 20 20" width="18" height="18"><circle cx="10" cy="10" r="9" fill="currentColor" opacity=".35"/><path d="M6.5 6.5l7 7m0-7l-7 7" stroke="#000" stroke-width="1.8" stroke-linecap="round"/></svg>',
  star: on => `<svg viewBox="0 0 24 24"><path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4L2.8 9.5l6.4-.8z" fill="${on ? "currentColor" : "none"}" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>`,
  dumb: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6.5 6.5v11M17.5 6.5v11M3.5 9.5v5M20.5 9.5v5M6.5 12h11"/></svg>',
  heart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M3 12h4l2-5 4 10 2-5h6"/></svg>',
  filter: '<svg viewBox="0 0 16 16"><path d="M2 4h12M4.5 8h7M7 12h2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
  share: '<svg class="inl" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13V2.5M6.5 6L10 2.5 13.5 6M6 9H4.5v9h11V9H14"/></svg>',
  check: '<svg class="ck" viewBox="0 0 20 20"><path d="M4 10.5l4 4 8-9" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  play: '<svg viewBox="0 0 20 20" width="14" height="14"><path d="M6.5 3.8v12.4L16.2 10z" fill="currentColor"/></svg>',
  grip: '<svg viewBox="0 0 20 20" width="20" height="20"><path d="M4 6.5h12M4 10h12M4 13.5h12" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
  more: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="7.5" cy="12" r="1.5" fill="currentColor"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/><circle cx="16.5" cy="12" r="1.5" fill="currentColor"/></svg>',
  plates: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M2 12h20"/><rect x="5" y="5" width="3.2" height="14" rx="1"/><rect x="15.8" y="5" width="3.2" height="14" rx="1"/><rect x="8.8" y="7.5" width="2" height="9" rx=".8"/><rect x="13.2" y="7.5" width="2" height="9" rx=".8"/></svg>',
};
const thumbHTML = (e, cls = "") => e.img && e.id
  ? `<img class="th ${cls}" loading="lazy" decoding="async" src="thumbs/${encodeURIComponent(e.id)}.jpg" alt="">`
  : `<div class="th ph ${cls}">${e.kind === "c" ? I.heart : I.dumb}</div>`;

// ---------------------------------------------------------------- rings
const RINGS = [["sets", 50, "var(--sets)"], ["groups", 35, "var(--fill)"], ["cardio", 20, "var(--cardio)"]];
const ringPrev = {};
function ringsSVG(st, size, id) {
  const g = S.goals, W = 13;
  const now = { sets: st.sets / g.sets, groups: st.groups / g.groups, cardio: st.cardio / g.cardio };
  const prev = id && ringPrev[id] ? ringPrev[id] : (id ? { sets: 0, groups: 0, cardio: 0 } : now);
  const svg = `<svg class="rings" ${id ? `data-ring="${id}"` : ""} width="${size}" height="${size}" viewBox="0 0 120 120" aria-hidden="true">${RINGS.map(([k, r, c]) => {
    const C = 2 * Math.PI * r, p = Math.min(prev[k], 1), n = Math.min(now[k], 1);
    return `<circle cx="60" cy="60" r="${r}" stroke="${c}" stroke-opacity=".2" stroke-width="${W}" fill="none"/>` +
      `<circle class="ring-fg" data-k="${k}" data-to="${C * (1 - n)}" cx="60" cy="60" r="${r}" stroke="${c}" stroke-width="${W}" fill="none" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - p) + (p === 0 ? .001 : 0)}" transform="rotate(-90 60 60)" ${n === 0 && p === 0 ? 'stroke-opacity="0"' : ""}/>`;
  }).join("")}</svg>`;
  if (id) { const closedNow = Object.keys(now).some(k => now[k] >= 1 && prev[k] < 1 && ringPrev[id]); ringPrev[id] = now; if (closedNow) pendingClose = id }
  return svg;
}
let pendingClose = null;
function animateRings(root) {
  const fgs = root.querySelectorAll(".ring-fg[data-to]");
  if (!fgs.length) return;
  root.getBoundingClientRect();
  requestAnimationFrame(() => requestAnimationFrame(() => fgs.forEach(c => { if (+c.dataset.to < 2 * Math.PI * +c.getAttribute("r") - .01) c.removeAttribute("stroke-opacity"); c.setAttribute("stroke-dashoffset", c.dataset.to); c.removeAttribute("data-to") })));
  if (pendingClose) { const el = root.querySelector(`[data-ring="${pendingClose}"]`); if (el) { setTimeout(() => { el.classList.add("closed"); haptic(); }, 700) } pendingClose = null }
}

// ---------------------------------------------------------------- haptics & sound
const hap = document.createElement("label"); hap.className = "hap"; hap.innerHTML = '<input type="checkbox" switch>'; hap.setAttribute("aria-hidden", "true");
function haptic(ms = 12) { try { if (navigator.vibrate) navigator.vibrate(ms); else hap.click() } catch (e) { } }
let actx;
function unlockAudio() { try { if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === "suspended") actx.resume() } catch (e) { } }
function beep() {
  try { if (!actx) return; const t = actx.currentTime;[0, .18].forEach((d, i) => { const o = actx.createOscillator(), g = actx.createGain(); o.frequency.value = i ? 1320 : 880; g.gain.setValueAtTime(.0001, t + d); g.gain.exponentialRampToValueAtTime(.25, t + d + .02); g.gain.exponentialRampToValueAtTime(.0001, t + d + .16); o.connect(g).connect(actx.destination); o.start(t + d); o.stop(t + d + .18) }) } catch (e) { }
}

// ---------------------------------------------------------------- navigation (one stack per tab)
const TABS = [["path", "Path"], ["progress", "Progress"], ["coach", "Coach"], ["you", "You"]];
const stacks = {}; let tab = "path";
const shell = document.getElementById("root"), root = document.createElement("div"); root.id = "screens"; shell.appendChild(root);

// Installed on an iPhone with the see-through status bar, iOS can report a viewport shorter than the screen it paints.
// Everything pinned to the bottom then floats above it, so give the shell the real screen height. Everywhere else --app-h stays 100%.
function shellHeight({ standalone, sw, sh, iw, ih, sat, sab }) {
  if (!standalone || !sat || iw !== sw) return 0; // not installed, not drawn under the status bar, or not upright and full width
  const gap = sh - ih; return gap >= 0 && gap <= sat + sab + 8 ? sh : 0;
}
const satProbe = document.createElement("div"); satProbe.style.cssText = "position:fixed;top:0;left:0;width:0;visibility:hidden;pointer-events:none;box-sizing:content-box;height:var(--sat);padding-bottom:var(--sab)"; document.body.appendChild(satProbe);
function fitShell() {
  const c = getComputedStyle(satProbe), h = shellHeight({ standalone: navigator.standalone === true, sw: screen.width, sh: screen.height, iw: innerWidth, ih: innerHeight, sat: parseFloat(c.height) || 0, sab: parseFloat(c.paddingBottom) || 0 });
  if (h) document.documentElement.style.setProperty("--app-h", h + "px"); else document.documentElement.style.removeProperty("--app-h");
}
fitShell();
["resize", "orientationchange", "pageshow"].forEach(e => addEventListener(e, fitShell));
document.addEventListener("visibilitychange", () => { if (!document.hidden) fitShell() });
[100, 600, 2000].forEach(t => setTimeout(fitShell, t)); // iOS settles the insets a moment after launch

function makeScreen(def) {
  const el = document.createElement("div"); el.className = "screen" + (def.cls ? " " + def.cls : "") + (def.dock ? " has-dock" : "") + (def.hideTabs ? " notab" : "");
  el.innerHTML = `<header class="${def.hud ? "nav hud" : "nav"}${def.alwaysTitle ? " always" : ""}">${def.back ? `<button class="back" aria-label="Back">${I.back}<span>${esc(def.back)}</span></button>` : ""}<span class="t">${esc(def.title || "")}</span>${def.action ? `<button class="act" aria-label="${esc(def.action.label)}">${def.action.icon}</button>` : ""}</header><div class="scroll"><div class="pad body"></div></div>${def.dock ? '<div class="dock"><div class="in"></div></div>' : ""}`;
  const s = { def, el, nav: el.querySelector(".nav"), scroll: el.querySelector(".scroll"), body: el.querySelector(".body"), dock: el.querySelector(".dock .in"), dirty: true };
  s.scroll.addEventListener("scroll", () => s.nav.classList.toggle("solid", s.scroll.scrollTop > 28), { passive: true });
  if (def.back) s.nav.querySelector(".back").onclick = () => pop();
  if (def.back) s.nav.querySelector(".back").setAttribute("aria-label", "Back to " + def.back);
  if (def.action) s.nav.querySelector(".act").onclick = def.action.fn;
  return s;
}
function renderScreen(s) {
  s.def.render(s); s.dirty = false; animateRings(s.el);
  if (s.dock) fitDock(s);
}
function push(def, inTab) {
  const t = inTab || tab, st = stacks[t];
  const s = makeScreen(def); st.list.push(s); st.el.appendChild(s.el);
  s.el.classList.add("enter"); renderScreen(s);
  const prev = st.list[st.list.length - 2];
  s.el.getBoundingClientRect();
  requestAnimationFrame(() => { s.el.classList.remove("enter"); prev && prev.el.classList.add("under"); syncTabs() });
  return s;
}
function pop(t) {
  t = t || tab; const st = stacks[t]; if (st.list.length < 2) return;
  const s = st.list.pop(), prev = st.list[st.list.length - 1];
  s.def.leave && s.def.leave(s);
  s.el.classList.remove("drag"); prev.el.classList.remove("drag");
  s.el.classList.add("enter"); prev.el.classList.remove("under");
  if (prev.dirty) renderScreen(prev);
  syncTabs();
  setTimeout(() => s.el.remove(), 320);
}
function syncTabs() { document.body.classList.toggle("notabs", !!(stacks[tab] && topS().def.hideTabs)) }
function topS(t) { const l = stacks[t || tab].list; return l[l.length - 1] }
function switchTab(t, opts = {}) {
  if (t === tab && !opts.keep) { // re-tap: pop to root, then scroll to top
    const st = stacks[t]; if (st.list.length > 1) { while (st.list.length > 2) { const s = st.list.splice(1, 1)[0]; s.el.remove() } pop(t) } else { const s = topS(t); s.def.home ? s.def.home(s) : s.scroll.scrollTo({ top: 0, behavior: "smooth" }) }
    return;
  }
  tab = t;
  Object.entries(stacks).forEach(([k, st]) => st.el.classList.toggle("on", k === t));
  document.querySelectorAll(".tabbar button").forEach(b => { b.classList.toggle("on", b.dataset.t === t); if (b.dataset.t === t) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current") });
  const s = topS(t); if (s.dirty) renderScreen(s);
  syncTabs();
}
function popToRoot(t) { const st = stacks[t]; st.list.splice(1).forEach(s => { s.def.leave && s.def.leave(s); s.el.remove() }); const s = st.list[0]; s.el.classList.remove("under", "enter", "drag"); if (s.dirty) renderScreen(s); syncTabs() }
function dirty() { // data changed: re-render what's visible, mark the rest
  Object.values(stacks).forEach(st => st.list.forEach(s => s.dirty = true));
  Object.entries(stacks).forEach(([k, st]) => { if (k === tab) { const s = topS(k); if (s.def.live !== false) renderScreen(s); else s.dirty = false } });
}

// edge-swipe back
(function () {
  let sx = 0, sy = 0, s = null, prev = null, w = 0, active = false, t0 = 0;
  root.addEventListener("touchstart", e => {
    const t = e.touches[0]; const st = stacks[tab]; if (st.list.length < 2 || t.clientX > 24) return;
    sx = t.clientX; sy = t.clientY; s = topS(); prev = st.list[st.list.length - 2]; w = innerWidth; active = false; t0 = Date.now();
  }, { passive: true });
  root.addEventListener("touchmove", e => {
    if (!s) return; const t = e.touches[0], dx = t.clientX - sx, dy = t.clientY - sy;
    if (!active) { if (Math.abs(dy) > Math.abs(dx) || dx < 6) { if (Math.abs(dy) > 10) s = null; return } active = true; s.el.classList.add("drag"); prev.el.classList.add("drag") }
    const p = Math.max(0, Math.min(1, dx / w));
    s.el.style.transform = `translateX(${p * 100}%)`; prev.el.style.transform = `translateX(${-28 * (1 - p)}%)`; prev.el.style.filter = `brightness(${.55 + .45 * p})`;
  }, { passive: true });
  root.addEventListener("touchend", e => {
    if (!s || !active) { s = null; return }
    const dx = e.changedTouches[0].clientX - sx, v = dx / (Date.now() - t0);
    [s.el, prev.el].forEach(x => { x.classList.remove("drag"); x.style.transform = ""; x.style.filter = "" });
    if (dx > w * .35 || v > .5) pop();
    s = null;
  });
})();

// ---------------------------------------------------------------- sheets & toast
const scrim = document.createElement("div"); scrim.className = "scrim";
const sheet = document.createElement("div"); sheet.className = "sheet"; sheet.setAttribute("role", "dialog");
let sheetOnClose = null;
function openSheet(html, bind, onClose) {
  sheet.innerHTML = '<div class="grab"></div>' + html; sheetOnClose = onClose || null;
  scrim.classList.add("on"); sheet.getBoundingClientRect(); sheet.classList.add("on");
  bind && bind(sheet);
}
function closeSheet() { sheet.classList.remove("on"); scrim.classList.remove("on"); const f = sheetOnClose; sheetOnClose = null; f && f() }
scrim.onclick = closeSheet;
(function () { // drag sheet down to close
  let y0 = null, dy = 0;
  sheet.addEventListener("touchstart", e => { if (sheet.scrollTop > 0) return; y0 = e.touches[0].clientY; dy = 0 }, { passive: true });
  sheet.addEventListener("touchmove", e => { if (y0 == null) return; dy = Math.max(0, e.touches[0].clientY - y0); if (dy > 0) { sheet.style.transition = "none"; sheet.style.transform = `translateY(${dy}px)` } }, { passive: true });
  sheet.addEventListener("touchend", () => { if (y0 == null) return; sheet.style.transition = ""; sheet.style.transform = ""; if (dy > 90) closeSheet(); y0 = null });
})();
const toastEl = document.createElement("div"); toastEl.className = "toast"; toastEl.setAttribute("role", "status");
let toastT;
function toast(msg, action) {
  toastEl.innerHTML = `<span>${esc(msg)}</span>${action ? `<button>${esc(action[0])}</button>` : ""}`;
  toastEl.classList.toggle("has", !!action); toastEl.classList.remove("win");
  if (action) toastEl.querySelector("button").onclick = () => { toastEl.classList.remove("on"); action[1]() };
  const s = stacks[tab] && topS(), d = s && s.dock && s.dock.parentNode.getBoundingClientRect(), tb = document.querySelector(".tabbar"), H = shell.offsetHeight, open = sheet && sheet.classList.contains("on");
  toastEl.style.bottom = `calc(100% - var(--app-h) + ${(open ? 24 : H - Math.min(d && d.height ? d.top : H, tb && !document.body.classList.contains("notabs") ? H - tb.offsetHeight : H) + 14)}px)`; // just above the buttons, never over them
  toastEl.classList.add("on"); clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove("on"), action ? 4500 : 2200);
}

// ---------------------------------------------------------------- shared bits
function exRow(e, extra = "", metaOverride, noHint) {
  if (!extra && !metaOverride && !noHint) extra = hintHTML(e);
  const fav = S.fav.includes(e.name);
  const meta = metaOverride || (e.kind === "c" ? "Cardio" : e.kind === "s" ? "Stretch · " + (e.m.join(", ") || "Mobility") : [e.m.slice(0, 2).join(", "), EQUIP_LABEL[e.eq]].filter(Boolean).join(" · "));
  return `<button class="row" data-ex="${esc(e.name)}">${thumbHTML(e)}<div class="main"><div class="nm">${esc(nick(e.name))}${fav ? '<span class="star" aria-label="Favourite">★</span>' : ""}</div><div class="meta">${esc(meta)}</div></div>${extra}${I.chev}</button>`;
}
function bindExRows(el, fromTab) { el.querySelectorAll("[data-ex]").forEach(b => b.onclick = () => openLogger(b.dataset.ex, fromTab)) }
function setSummary(en, e) {
  if (isTimed(e)) return en.sets.reduce((a, s) => a + (+s.min || 0), 0) + " min";
  const top = topSet(en.sets, false), n = work(en.sets).length || en.sets.length;
  return `${n} set${n > 1 ? "s" : ""} · ${+top.kg ? wt(top.kg) + " × " : ""}${top.reps} reps`;
}
function backLabel() { const s = topS(); return s.def.short || s.def.title || "Back" }

function installHint() {
  const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const standalone = navigator.standalone || matchMedia("(display-mode: standalone)").matches;
  if (!ios || standalone || UI.hintDone) return "";
  return `<div class="hint" id="hint"><div class="ic">${G.lift}</div><p><b>Use Lift Log like an app</b>Tap Share ${I.share} below, then “Add to Home Screen”. It opens full screen and works offline.</p><button class="x" id="hintx" aria-label="Dismiss">${I.x}</button></div>`;
}
function bindHint(s) { const x = s.body.querySelector("#hintx"); if (x) x.onclick = () => { UI.hintDone = 1; saveUI(); const h = s.body.querySelector("#hint"); h.style.transition = "opacity .25s"; h.style.opacity = 0; setTimeout(() => h.remove(), 250) } }

function goalsSheet() {
  const g = Object.assign({}, S.goals);
  const rowS = (k, label, unit, step) => `<div class="stp" style="margin-bottom:10px"><div class="lab">${label}</div><div class="ctl"><button class="pm" data-k="${k}" data-d="${-step}" aria-label="Less">${I.minus}</button><div><input class="num" data-k="${k}" inputmode="numeric" value="${g[k]}" aria-label="${label}"><div class="unit">${unit}</div></div><button class="pm" data-k="${k}" data-d="${step}" aria-label="More">${I.plus}</button></div></div>`;
  openSheet(`<h3>Daily goals</h3>${rowS("sets", "Sets", "sets a day", 1)}${rowS("groups", "Muscle groups", "groups a day", 1)}${rowS("cardio", "Cardio", "minutes a day", 5)}${rowS("days", "Training days", "days a week (for your streak)", 1)}<button class="btn" id="gsave">Save goals</button>`, sh => {
    sh.querySelectorAll(".pm").forEach(b => b.onclick = () => { const k = b.dataset.k; g[k] = Math.max(1, (+g[k] || 0) + +b.dataset.d); sh.querySelector(`input[data-k=${k}]`).value = g[k]; haptic(6) });
    sh.querySelectorAll("input").forEach(i => i.onchange = () => g[i.dataset.k] = Math.max(1, Math.round(+i.value) || 1));
    sh.querySelectorAll('.pm[data-k="days"]').forEach(b => b.onclick = () => { g.days = Math.min(7, Math.max(1, g.days + +b.dataset.d)); sh.querySelector("input[data-k=days]").value = g.days; haptic(6) });
    sh.querySelector("#gsave").onclick = () => { S.goals = g; save(); closeSheet(); toast("Goals saved") };
  });
}

// ---------------------------------------------------------------- Exercises (search)
const F = { q: "", group: "All", equip: "Any", muscle: "" };
const GROUP_CHIPS = ["All", "Chest", "Back", "Shoulders", "Arms", "Core", "Legs", "Cardio", "Stretch"];
const SYN = { db: "dumbbell", bb: "barbell", kb: "kettlebell", ohp: "overhead press", rdl: "romanian deadlift", bw: "bodyweight", abs: "abs", tri: "triceps", bi: "biceps" };
function searchList(f) {
  const terms = f.q.toLowerCase().trim().split(/\s+/).filter(Boolean).map(t => SYN[t] || t);
  const rec = recentNames(30), fav = S.fav;
  let xs = CAT_ALL.filter(e => {
    if (f.muscle && !e.m.includes(f.muscle)) return false;
    if (f.group === "Cardio" && e.kind !== "c") return false;
    if (f.group === "Stretch" && e.kind !== "s") return false;
    if (!["All", "Cardio", "Stretch"].includes(f.group) && (e.kind !== "w" || !e.m.some(m => GROUP_OF[m] === f.group))) return false;
    if (f.equip !== "Any" && !EQUIP_GROUPS[f.equip].includes(e.eq)) return false;
    return terms.every(t => e.q.includes(t));
  });
  const score = e => {
    let s = 0; const n = e.name.toLowerCase(), q = terms.join(" ");
    if (q) { if (n === q) s += 1000; else if (n.startsWith(q)) s += 400; else if (n.includes(q)) s += 200; if (terms.every(t => n.includes(t))) s += 100 }
    if (fav.includes(e.name)) s += 300; const r = rec.indexOf(e.name); if (r >= 0) s += 250 - r * 5;
    if (e.pop) s += 120; if (e.kind === "s" && f.group !== "Stretch") s -= 60; if (e.lvl === "e") s -= 20;
    return s;
  };
  return xs.map(e => [score(e), e]).sort((a, b) => b[0] - a[0] || a[1].name.localeCompare(b[1].name)).map(x => x[1]);
}
const LibraryScreen = other => ({ // other: opened from the path to log work that is off the plan
  title: other ? "Log something else" : "Exercises", short: "Exercises", back: backLabel(), live: false, render(s) {
    if (!s.built) {
      s.built = true;
      s.body.innerHTML = `<h1 class="large">${other ? "Log something else" : "Exercises"}</h1>${other ? '<p class="sub">Goes in your history. Your path and streak stay as they are.</p>' : ""}
        <div class="toolbar"><label class="search">${I.search}<input id="q" type="search" placeholder="Search ${CAT_ALL.length} exercises" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="search"><button class="clr" aria-label="Clear search">${I.x}</button></label>
        <div class="chips" id="chips"></div></div><div id="res"></div>`;
      const q = s.body.querySelector("#q"), lab = s.body.querySelector(".search");
      q.oninput = () => { F.q = q.value; s.shown = 0; lab.classList.toggle("has", !!q.value); s.scroll.scrollTop = Math.min(s.scroll.scrollTop, 40); renderResults(s) };
      q.onkeydown = e => { if (e.key === "Enter") q.blur() };
      lab.querySelector(".clr").onclick = e => { e.preventDefault(); q.value = ""; F.q = ""; lab.classList.remove("has"); renderResults(s); q.focus() };
      s.scroll.addEventListener("scroll", () => s.body.querySelector(".toolbar").style.boxShadow = s.scroll.scrollTop > 60 ? "0 .5px 0 var(--line)" : "", { passive: true });
    }
    renderChips(s); renderResults(s);
  }
});
function renderChips(s) {
  const c = s.body.querySelector("#chips");
  c.innerHTML = `<button class="chip ${F.equip !== "Any" ? "on" : ""}" id="eq">${I.filter} ${F.equip === "Any" ? "Equipment" : F.equip}</button>` +
    (F.muscle ? `<button class="chip on" id="mx">${esc(F.muscle)} ${I.x.replace('fill="currentColor"', 'fill="var(--bg)"').replace('stroke="#000"', 'stroke="var(--tx)"')}</button>` : "") +
    GROUP_CHIPS.map(g => `<button class="chip ${F.group === g && !F.muscle ? "on" : ""}" data-g="${g}">${g}</button>`).join("");
  c.querySelectorAll("[data-g]").forEach(b => b.onclick = () => { F.group = b.dataset.g; F.muscle = ""; s.shown = 0; haptic(5); renderChips(s); renderResults(s); s.scroll.scrollTop = 0 });
  c.querySelector("#eq").onclick = () => openSheet(`<h3>Equipment</h3><div class="list">${["Any", ...Object.keys(EQUIP_GROUPS)].map(k => `<button class="opt" data-e="${k}">${k === "Any" ? "Any equipment" : k}${F.equip === k ? I.check : ""}</button>`).join("")}</div>`,
    sh => sh.querySelectorAll("[data-e]").forEach(b => b.onclick = () => { F.equip = b.dataset.e; closeSheet(); renderChips(s); renderResults(s) }));
  const mx = c.querySelector("#mx"); if (mx) mx.onclick = () => { F.muscle = ""; renderChips(s); renderResults(s) };
}
function renderResults(s) {
  const res = s.body.querySelector("#res"); if (s.io) s.io.disconnect();
  const filtered = F.q || F.group !== "All" || F.equip !== "Any" || F.muscle;
  let html = "", rest;
  if (!filtered) {
    const rec = recentNames(6).map(exOf), favs = S.fav.map(exOf).filter(e => !rec.includes(e));
    if (rec.length) html += `<div class="count">Recent</div><div class="list">${rec.map(e => exRow(e)).join("")}</div>`;
    if (favs.length) html += `<div class="count">Favourites</div><div class="list">${favs.map(e => exRow(e)).join("")}</div>`;
    const shown = new Set([...rec, ...favs].map(e => e.name));
    const pop = CAT_ALL.filter(e => e.pop && !shown.has(e.name)).slice(0, rec.length ? 8 : 12);
    html += `<div class="count">Popular</div><div class="list">${pop.map(e => exRow(e)).join("")}</div>`;
    pop.forEach(e => shown.add(e.name));
    rest = CAT_ALL.filter(e => !shown.has(e.name)).sort((a, b) => a.name.localeCompare(b.name));
    html += `<div class="count">All exercises A–Z</div><div class="list" id="more"></div>`;
  } else {
    rest = searchList(F);
    const custom = F.q.trim() && !CAT_ALL.some(e => e.name.toLowerCase() === F.q.trim().toLowerCase());
    html += `<div class="count num">${rest.length} result${rest.length === 1 ? "" : "s"}</div>` +
      (rest.length ? `<div class="list" id="more"></div>` : `<div class="card empty"><b>No exercises match</b><p>Try another word${F.group !== "All" || F.equip !== "Any" || F.muscle ? ", or clear the filters" : ""}.</p>${F.group !== "All" || F.equip !== "Any" || F.muscle ? '<button class="btn ghost" id="clrf">Clear filters</button>' : ""}</div>`) +
      (custom ? `<div class="list" style="margin-top:12px"><button class="row" id="addc"><div class="th ph">${I.plus}</div><div class="main"><div class="nm">Create “${esc(F.q.trim())}”</div><div class="meta">Add your own exercise</div></div>${I.chev}</button></div>` : "");
  }
  html += `<p class="foot">Exercise images and instructions: free-exercise-db (public domain)</p>`;
  res.innerHTML = html;
  bindExRows(res);
  const more = res.querySelector("#more"); let i = 0; const want = Math.max(40, s.shown || 0); s.shown = 0;
  const chunk = () => { const part = rest.slice(i, i + (i ? 40 : want)); s.shown = i + part.length; i += part.length; const tmp = document.createElement("div"); tmp.innerHTML = part.map(e => exRow(e)).join(""); bindExRows(tmp); more.append(...tmp.children); if (i < rest.length) { more.appendChild(sentinel) } else sentinel.remove() };
  const sentinel = document.createElement("div"); sentinel.className = "sentinel";
  if (more) { chunk(); s.io = new IntersectionObserver(es => { if (es[0].isIntersecting) chunk() }, { root: s.scroll, rootMargin: "600px" }); s.io.observe(sentinel) }
  const cf = res.querySelector("#clrf"); if (cf) cf.onclick = () => { F.group = "All"; F.equip = "Any"; F.muscle = ""; renderChips(s); renderResults(s) };
  const ac = res.querySelector("#addc"); if (ac) ac.onclick = () => customSheet(F.q.trim());
}
function customSheet(name) {
  let pick = F.muscle || "";
  const opts = Object.entries(MUSCLES).map(([g, ms]) => `<div class="count">${g}</div><div class="list">${ms.map(m => `<button class="opt" data-m="${m}">${m === "Cardio" ? "Cardio (log minutes)" : m}</button>`).join("")}</div>`).join("");
  openSheet(`<h3>Create “${esc(name)}”</h3><p class="sub" style="margin:-6px 4px 8px">Which muscle does it train? Required, choose 1.</p>${opts}<button class="btn" id="cadd">Create exercise</button>`, sh => {
    const paint = () => sh.querySelectorAll("[data-m]").forEach(b => { b.innerHTML = (b.dataset.m === "Cardio" ? "Cardio (log minutes)" : b.dataset.m) + (b.dataset.m === pick ? I.check : "") });
    paint();
    sh.querySelectorAll("[data-m]").forEach(b => b.onclick = () => { pick = b.dataset.m; paint() });
    sh.querySelector("#cadd").onclick = () => { if (!pick) { toast("Choose a muscle first"); return } S.custom.push([name, [pick]]); rebuildIndex(); save(); closeSheet(); openLogger(name) };
  });
}

// ---------------------------------------------------------------- Logger (push screen)
let rest = null; // {end, total, t, ex}
function openLogger(name, fromTab) {
  const e = exOf(name);
  push({ title: e.name, short: "Back", back: backLabel(), dock: true, hideTabs: true, live: true, alwaysTitle: false, render: s => renderLogger(s, e), leave: s => { clearInterval(s.flipT) } });
}
function lastValues(e) {
  const todayEn = (S.log[today()] || []).find(x => x.ex === e.name);
  if (todayEn && todayEn.sets.length) { const ws = work(todayEn.sets); const x = Object.assign({}, (ws.length ? ws : todayEn.sets).slice(-1)[0]); delete x.w; return x }
  const h = exHist(e.name).find(x => x.k !== today());
  if (h) { const x = Object.assign({}, work(h.en.sets)[0] || h.en.sets[0]); delete x.w; return x }
  return e.kind === "c" ? { min: 20 } : e.kind === "s" ? { min: 1 } : { reps: 10, kg: e.eq === "body" || e.eq === "none" ? 0 : S.unit === "lb" ? 45 / LB : 20 };
}
function renderLogger(s, e) {
  const k = today(), en = (S.log[k] || []).find(x => x.ex === e.name), sets = en ? en.sets : [];
  const timed = isTimed(e);
  if (!s.vals) s.vals = Object.assign({}, lastValues(e));
  const prevSess = exHist(e.name).find(x => x.k !== k);
  const best = bestKg(e.name, true);
  if (!s.built) {
    s.built = true;
    const hero = e.img && e.id ? `<div class="hero-img" id="hero"><img class="a" src="thumbs/${encodeURIComponent(e.id)}.jpg" alt="${esc(e.name)} start position"><img class="b" crossorigin="anonymous" alt="" loading="lazy"></div>` : `<div class="hero-img none">${e.kind === "c" ? I.heart : I.dumb}</div>`;
    s.body.innerHTML = `<div class="lhead">${hero}<div class="lt"><h1>${esc(nick(e.name))}</h1>
      <div class="musc">${e.kind === "c" ? "<b>Cardio</b> · minutes count toward your week" : e.m.length ? `<b>${esc(e.m.join(", "))}</b>${e.sec && e.sec.length ? " · also " + esc(e.sec.slice(0, 3).join(", ")) : ""}` : "Custom exercise"}${e.eq && EQUIP_LABEL[e.eq] && e.kind !== "c" ? " · " + EQUIP_LABEL[e.eq] : ""}</div></div><div class="lbtns">${e.eq === "barbell" || e.eq === "ez bar" ? `<button class="fav" id="plates" aria-label="Plate calculator">${I.plates}</button>` : ""}<button class="fav" id="fav" aria-label="Favourite"></button></div></div>
      <div id="lastslot"></div><div id="targetslot"></div>
      ${e.id ? `<details class="how" id="how"><summary>How to do it <svg viewBox="0 0 8 14"><path d="M1 1l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2"/></svg></summary><ol id="howl"><li class="mute">Loading…</li></ol><div class="src">From free-exercise-db (public domain)</div></details>` : ""}
      <div id="sets"></div><div id="hist"></div>`;
    s.dock.innerHTML = '<div id="restslot"></div><div id="steps"></div><button class="btn num" id="logbtn"></button>';
    s.dock.querySelector("#logbtn").onclick = () => logSet(s, e);
    // hero: crossfade start/end frames from the CDN (thumb shows instantly)
    const hero$ = s.body.querySelector("#hero");
    if (hero$) {
      const a = hero$.querySelector(".a"), b = hero$.querySelector(".b"); const big = new Image(); big.crossOrigin = "anonymous";
      big.onload = () => { a.src = big.src }; big.src = IMG_CDN + e.id + "/0.jpg";
      b.onload = () => { s.flipT = setInterval(() => hero$.classList.toggle("flip"), 1400) }; b.src = IMG_CDN + e.id + "/1.jpg";
    }
    const how = s.body.querySelector("#how");
    if (hero$ && how) hero$.onclick = () => { how.open = !how.open };
    if (how) how.addEventListener("toggle", async () => { if (!how.open) return; const steps = await loadHow(); const l = steps[e.id] || []; s.body.querySelector("#howl").innerHTML = l.length ? l.map(x => `<li>${esc(x)}</li>`).join("") : '<li class="mute">No written steps for this one.</li>' });
    const pb = s.body.querySelector("#plates"); if (pb) pb.onclick = () => plateSheet(s.vals.kg, kg => { s.vals.kg = kg; renderSteppers(s, e); dockLabel(s, e); haptic(8) });
    s.body.querySelector("#fav").onclick = () => { const i = S.fav.indexOf(e.name); if (i >= 0) S.fav.splice(i, 1); else S.fav.unshift(e.name); haptic(); save(); toast(i >= 0 ? "Removed from favourites" : "Added to favourites") };
    renderSteppers(s, e);
  }
  const fav = S.fav.includes(e.name), fb = s.body.querySelector("#fav"); fb.className = "fav" + (fav ? " on" : ""); fb.innerHTML = I.star(fav); fb.setAttribute("aria-pressed", fav);
  // sets logged today
  const newIdx = s.justLogged; s.justLogged = null;
  const setsEl = s.body.querySelector("#sets");
  let maxKg = 0, wn = 0;
  const nw = work(sets).length, nwu = sets.length - nw;
  setsEl.innerHTML = sets.length ? `<div class="sec">Today<small class="num">${timed ? sets.reduce((a, x) => a + (+x.min || 0), 0) + " min" : nw + " set" + (nw === 1 ? "" : "s") + (nwu ? ` · ${nwu} warm-up` : "")}</small></div><div class="list setlist">${sets.map((x, i) => {
    let prTag = ""; if (!timed && !x.w && prOf(x)) prTag = '<span class="pr">Record</span>'; else if (!timed && !x.w && +x.kg > best && +x.kg > maxKg && best > 0) prTag = '<span class="pr heavy">Heaviest</span>'; if (!timed && !x.w) maxKg = Math.max(maxKg, +x.kg || 0);
    const no = x.w ? "W" : ++wn;
    return `<button class="row ${i === newIdx ? "new" : ""}${x.w ? " wu" : ""}" data-i="${i}" aria-label="${x.w ? "Warm-up set" : "Set " + no}. Tap for options"><span class="setno num">${no}</span><div class="main setv num">${timed ? `${fmt(x.min)} <small>min</small>` : `${+x.kg ? fmt(toU(x.kg)) + ` <small>${unit()}</small> × ` : ""}${fmt(x.reps)} <small>reps</small>`}${prTag}</div></button>`
  }).join("")}</div>`
    : "";
  setsEl.querySelectorAll("[data-i]").forEach(b => b.onclick = () => setMenu(e, +b.dataset.i));
  renderLast(s, e, prevSess, sets.length); targetCard(s, e, sets); renderHist(s, e);
  if (newIdx != null) { const r = setsEl.querySelector(`[data-i="${newIdx}"]`); r && requestAnimationFrame(() => r.scrollIntoView({ block: "nearest", behavior: "smooth" })) }
  renderDock(s, e);
}
function renderLast(s, e, prev, nToday) { // always-visible "Last · 60 kg × 8 · 3 days ago", or a suggestion / first-time line
  const el = s.body.querySelector("#lastslot"), timed = isTimed(e);
  if (prev) {
    const t = topSet(prev.en.sets, timed), n = prev.en.sets.length;
    el.innerHTML = `<div class="lastcard" id="last"><span class="lbl">Last</span><b class="num">${esc(setText(t, timed))}</b><span class="ago num">${esc(agoLong(prev.k))}${timed ? "" : " · " + n + " set" + (n > 1 ? "s" : "")}</span></div>`;
    return;
  }
  const sg = !nToday && suggestFor(e);
  if (sg) {
    el.innerHTML = `<button class="suggest" id="sugg" aria-label="Use suggested ${wt(sg.kg)} for ${sg.reps} reps"><div class="main"><div class="t num">Suggested ~${wt(sg.kg)} × ${sg.reps}${sg.each ? " <small>each</small>" : ""}</div><div class="why num">Estimate from your ${esc(sg.from.name)} ${esc(setText(sg.top, false))} (${esc(agoLong(sg.k))})</div></div><span class="use">Use</span></button>`;
    el.querySelector("#sugg").onclick = () => {
      s.vals.kg = sg.kg; s.vals.reps = sg.reps; renderSteppers(s, e); dockLabel(s, e); haptic(8);
      const b = el.querySelector("#sugg"); b.classList.add("used"); b.querySelector(".use").textContent = "Filled";
      toast(`Filled ${wt(sg.kg)} × ${sg.reps}. Adjust if it feels off`);
    };
  } else if (!nToday) el.innerHTML = `<p class="lasttime" id="first">${e.kind === "w" && EQF[e.eq] != null ? "First time. Start light and adjust." : "First time logging this. Set your numbers and tap Log."}</p>`;
  else el.innerHTML = "";
}
function renderHist(s, e) { // last 5 sessions before today, best ever, and a small trend line
  const el = s.body.querySelector("#hist"), timed = isTimed(e), all = exHist(e.name), past = all.filter(x => x.k !== today());
  if (!past.length) { el.innerHTML = ""; return }
  let best = null; if (!timed) all.forEach(x => { const t = topSet(x.en.sets, false); if (+t.kg && (!best || +t.kg > +best.t.kg || (+t.kg === +best.t.kg && +t.reps > +best.t.reps))) best = { t, k: x.k } });
  const trend = timed ? [] : past.slice(0, 10).map(x => +topSet(x.en.sets, false).kg || 0).reverse();
  const spark = trend.length >= 2 && trend.some(Boolean) ? `<div class="trend">${sparkSVG(trend)}<span class="mute">Top set, last ${trend.length} sessions</span></div>` : "";
  el.innerHTML = `<div class="sec">History<small class="num">${past.length} session${past.length > 1 ? "s" : ""}</small></div>
    ${best || spark ? `<div class="card histtop">${best ? `<div class="best"><span class="lbl">Best</span><b class="num">${esc(setText(best.t, false))}</b><span class="mute num">${esc(dayLabel(best.k))}</span></div>` : ""}${spark}</div>` : ""}
    <button class="link seeprog" id="seeprog">See progress ${I.chev}</button>
    <div class="list histlist">${past.slice(0, 5).map(x => { const t = topSet(x.en.sets, timed); return `<div class="row hrow"><div class="main"><div class="nm">${esc(dayLabel(x.k))}</div><div class="meta num">${(n => n + " set" + (n > 1 ? "s" : ""))(timed ? x.en.sets.length : work(x.en.sets).length || x.en.sets.length)} · ${volume(x.en.sets, timed)}</div></div><span class="rt num">${esc(setText(t, timed))}</span></div>` }).join("")}</div>`;
  el.querySelector("#seeprog").onclick = () => push(ExProgressScreen(e.name));
}
const dayLabel = k => daysAgo(k) <= 0 ? "Today" : daysAgo(k) === 1 ? "Yesterday" : relDay(k);
function relDay(k) { const n = daysAgo(k); return n === 1 ? "yesterday" : n < 7 ? kdate(k).toLocaleDateString(undefined, { weekday: "long" }) : kdate(k).toLocaleDateString(undefined, { day: "numeric", month: "short" }) }
function renderSteppers(s, e) {
  const timed = isTimed(e), v = s.vals;
  const one = (key, label, unit, step, mode) => `<div class="stp"><div class="lab">${label}</div><div class="ctl"><button class="pm" data-k="${key}" data-d="${-step}" aria-label="Decrease ${label}">${I.minus}</button><div style="flex:1;min-width:0"><input class="num" id="in-${key}" data-k="${key}" type="text" inputmode="${mode}" enterkeyhint="done" value="${fmt(key === "kg" ? toU(v.kg) : v[key])}" aria-label="${label}" autocomplete="off"><div class="unit">${unit}</div></div><button class="pm" data-k="${key}" data-d="${step}" aria-label="Increase ${label}">${I.plus}</button></div></div>`;
  const el = s.dock.querySelector("#steps");
  el.innerHTML = timed ? `<div class="steppers one">${one("min", "Time", "minutes", e.kind === "c" ? 5 : 1, "numeric")}</div>`
    : `<div class="steppers">${one("kg", e.eq === "body" ? "Added weight" : "Weight", unit(), stepOf(e), "decimal")}${one("reps", "Reps", "reps", 1, "numeric")}</div>`;
  bindSteppers(s, e, el);
}
function bindSteppers(s, e, el, onWeight) {
  const v = s.vals, dockLabel = s.def.session ? () => { if (onWeight) onWeight() } : window.dockLabel;
  el.querySelectorAll(".pm").forEach(b => holdRepeat(b, () => { const k = b.dataset.k, cur = k === "kg" ? toU(v.kg) : +v[k] || 0, nv = Math.max(0, Math.round((cur + +b.dataset.d) * 100) / 100); v[k] = k === "kg" ? fromU(nv) : nv; const inp = el.querySelector("#in-" + k); inp.value = fmt(nv); fitNum(inp); haptic(5); dockLabel(s, e) }));
  el.querySelectorAll("input").forEach(fitNum);
  el.querySelectorAll("input").forEach(i => {
    i.onfocus = () => setTimeout(() => i.select(), 0);
    i.oninput = () => { const n = parseFloat(i.value.replace(",", ".")); if (!isNaN(n)) v[i.dataset.k] = Math.max(0, i.dataset.k === "kg" ? fromU(n) : n); fitNum(i); dockLabel(s, e) };
    i.onblur = () => { i.value = fmt(i.dataset.k === "kg" ? toU(v.kg) : v[i.dataset.k]); fitNum(i) };
    i.onkeydown = ev => { if (ev.key === "Enter") i.blur() };
  });
}
function fitNum(i) { // long weights (102.5) shrink to fit instead of clipping
  if (i.closest(".val")) { const n = Math.max(1, i.value.length); i.style.width = n + .3 + "ch"; i.style.fontSize = n > 4 ? ".78em" : ""; return } // the workout's big numbers
  i.style.fontSize = ""; let f = parseFloat(getComputedStyle(i).fontSize);
  while (i.scrollWidth > i.clientWidth + 1 && f > 14) { f -= 1; i.style.fontSize = f + "px" }
}
function holdRepeat(b, fn) {
  let t1, t2; const stop = () => { clearTimeout(t1); clearInterval(t2) };
  b.addEventListener("pointerdown", ev => { ev.preventDefault(); fn(); t1 = setTimeout(() => t2 = setInterval(fn, 80), 420) });
  ["pointerup", "pointerleave", "pointercancel"].forEach(x => b.addEventListener(x, stop));
  b.addEventListener("contextmenu", ev => ev.preventDefault());
}
function dockLabel(s, e) {
  const en = (S.log[today()] || []).find(x => x.ex === e.name), n = en ? work(en.sets).length : 0;
  s.dock.querySelector("#logbtn").textContent = isTimed(e) ? `Log ${fmt(s.vals.min)} min` : `Log set ${n + 1}`;
  if (s.paintTarget && s.body.querySelector("#target")) s.paintTarget();
}
function renderDock(s, e) {
  const restOn = rest && rest.ex === e.name;
  s.dock.querySelector("#restslot").innerHTML = restOn ? restHTML() : "";
  if (restOn) bindRest(s);
  dockLabel(s, e);
  fitDock(s);
}
function fitDock(s) { s.el.style.setProperty("--dock", s.dock.parentNode.offsetHeight + "px") }
function logSet(s, e) {
  unlockAudio();
  const el = document.activeElement; if (el && el.blur) el.blur();
  const v = s.vals, timed = isTimed(e);
  const set = timed ? { min: +v.min || 0 } : { reps: Math.round(+v.reps || 0), kg: Math.round((+v.kg || 0) * 1e4) / 1e4 };
  if (!timed && s.wu) { set.w = 1; s.wu = false; s.guided = "" }
  if (timed ? !set.min : !set.reps) { toast(timed ? "Set the minutes first" : "Set the reps first"); return }
  const k = today(); S.log[k] = S.log[k] || [];
  let en = S.log[k].find(x => x.ex === e.name); if (!en) { en = { ex: e.name, sets: [], t: Date.now() }; S.log[k].push(en) }
  const best = bestKg(e.name, true), lvl = timed || set.w ? null : groupLevel(e);
  en.sets.push(set); s.justLogged = en.sets.length - 1;
  haptic(15);
  const prevMaxWork = Math.max(0, ...en.sets.slice(0, -1).filter(x => !x.w).map(x => +x.kg || 0));
  const item = s.def.session && S.live && S.live.coach ? S.live.q[S.live.cur] : null; // a coached lift rests as long as prescribed
  const restNow = s.def.session ? afterSessionSet(s, e, set) : true;
  if (!timed) { if (restNow) startRest(e.name, item && !set.w ? restFor(e, item) : 0, item); else if (item && rest) { clearInterval(rest.t); rest = null } } else { rest = null; toast(`${fmt(set.min)} min logged`) }
  save(); // re-renders logger (dirty → visible screen) and marks Today rings for animation
  if (!timed && !set.w && !celebrate(e, set, lvl) && best > 0 && set.kg > best && set.kg > prevMaxWork) setTimeout(() => toast(`Heaviest yet: ${wt(set.kg)}`), 250);
}
function setMenu(e, i) {
  const k = today(), en = (S.log[k] || []).find(x => x.ex === e.name); if (!en) return; const x = en.sets[i]; const timed = isTimed(e);
  const label = timed ? fmt(x.min) + " min" : (+x.kg ? wt(x.kg) + " × " : "") + fmt(x.reps) + " reps";
  const name = x.w ? "Warm-up" : "Set " + (work(en.sets.slice(0, i)).length + 1);
  openSheet(`<h3>${name} · ${esc(label)}</h3><div class="list"><button class="opt" id="useit">Use these numbers for the next set</button>${timed ? "" : `<button class="opt" id="wuit">${x.w ? "Count as a working set" : "Mark as warm-up"}</button>`}<button class="opt red" id="delit">Delete ${name.toLowerCase()}</button></div><button class="btn ghost" id="keep">Keep set</button>`, sh => {
    sh.querySelector("#keep").onclick = closeSheet;
    sh.querySelector("#useit").onclick = () => { const s = topS(); s.vals = Object.assign({}, x); delete s.vals.w; renderSteppers(s, e); renderDock(s, e); closeSheet() };
    const wb = sh.querySelector("#wuit"); if (wb) wb.onclick = () => { if (x.w) delete x.w; else x.w = 1; closeSheet(); save(); toast(x.w ? "Marked as warm-up" : "Counted as a working set") };
    sh.querySelector("#delit").onclick = () => {
      const removed = en.sets.splice(i, 1)[0]; const enIdx = S.log[k].indexOf(en); if (!en.sets.length) S.log[k].splice(enIdx, 1);
      closeSheet(); save();
      toast(`${name} deleted`, ["Undo", () => { if (!S.log[k].includes(en)) S.log[k].splice(enIdx, 0, en); en.sets.splice(i, 0, removed); save() }]);
    };
  });
}

// rest timer
const restPct = () => Math.max(0, Math.min(100, 100 * (rest.end - Date.now()) / (rest.total * 1000)));
function restHTML() {
  const left = Math.max(0, Math.ceil((rest.end - Date.now()) / 1000)), done = left === 0;
  return `<div class="rest ${done ? "done" : ""}" id="rest" role="timer"><span class="lbl">${done ? "Rest over" : "Rest"}</span><span class="tm num" id="rtm">${done ? "Go!" : Math.floor(left / 60) + ":" + pad2(left % 60)}</span>${done ? "" : '<button id="rm" aria-label="15 seconds less">−15</button><button id="rp" aria-label="15 seconds more">+15</button>'}<button id="rx">${done ? "Close" : "Skip"}</button><i class="bar" id="rbar" style="width:${restPct()}%"></i></div>`;
}
function startRest(name, prescribed, item) {
  const secs = prescribed || UI.rest || 90; clearInterval(rest && rest.t);
  rest = { ex: name, total: secs, end: Date.now() + secs * 1000, done: false, item: prescribed ? item : null };
  rest.t = setInterval(tickRest, 250);
}
function tickRest() {
  if (!rest) return; const left = Math.max(0, Math.ceil((rest.end - Date.now()) / 1000));
  const s = topS(); const tm = s && s.dock && s.dock.querySelector("#rtm");
  if (left === 0 && !rest.done) {
    rest.done = true; beep(); haptic(200); clearInterval(rest.t);
    if (s && s.dock && s.dock.querySelector("#rest")) { const r = s.dock.querySelector("#rest"); r.outerHTML = restHTML(); bindRest(s) }
    setTimeout(() => { if (rest && rest.done) { rest = null; const t = topS(); if (t.dock && t.dock.querySelector("#rest")) restGone(t) } }, 8000);
    return;
  }
  if (tm) { tm.textContent = Math.floor(left / 60) + ":" + pad2(left % 60); const bar = s.dock.querySelector("#rbar"); bar.style.width = restPct() + "%" }
}
function bindRest(s) {
  const q = id => s.dock.querySelector(id);
  const adj = d => { rest.end += d * 1000; rest.total = Math.max(15, rest.total + d); if (rest.item) rest.item.rest = rest.total; else { UI.rest = Math.max(15, (UI.rest || 90) + d); saveUI() } haptic(5); tickRest() };
  if (q("#rm")) q("#rm").onclick = () => adj(-15);
  if (q("#rp")) q("#rp").onclick = () => adj(15);
  q("#rx").onclick = () => { clearInterval(rest.t); rest = null; restGone(s) };
}
function restGone(s) { if (s.def.session) renderScreen(s); else { s.dock.querySelector("#rest").remove(); fitDock(s) } }
async function loadHow() {
  if (HOW) return HOW;
  try { HOW = await (await fetch("data/how.json")).json() } catch (e) { HOW = {} }
  return HOW;
}

// ---------------------------------------------------------------- Body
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
const BodyScreen = () => ({
  title: "Muscles", back: backLabel(), render(s) {
    const mode = UI.bodyMode === "recent" ? "recent" : "growth";
    const seg = `<div class="seg" role="tablist">${[["growth", "Growth"], ["recent", "Last trained"]].map(([k, l]) => `<button role="tab" data-bm="${k}" class="${k === mode ? "on" : ""}" aria-selected="${k === mode}">${l}</button>`).join("")}</div>`;
    const ms = muscleState(); const trained = ALL_MUSCLES.filter(m => heat(ms[m]) > 0).length;
    const paint = svg => svg.replace(/data-m="([^"]+)"/g, (a, m) => `${a} class="k${heat(ms[m])}"`);
    const when = m => !ms[m].last ? "Never" : daysAgo(ms[m].last) === 0 ? "Today" : daysAgo(ms[m].last) === 1 ? "Yesterday" : daysAgo(ms[m].last) + " days ago";
    if (mode === "recent") s.body.innerHTML = `<h1 class="large">Muscles</h1>${seg}
      <div style="margin:8px 0 4px"><div class="big num">${trained}<small> of ${ALL_MUSCLES.length}</small></div><div class="sub">muscles trained in the last 7 days</div></div>
      <div class="figs"><figure><svg viewBox="16 2 68 186" role="img" aria-label="Front">${paint(FIG.front)}</svg><figcaption>Front</figcaption></figure><figure><svg viewBox="16 2 68 186" role="img" aria-label="Back">${paint(FIG.back)}</svg><figcaption>Back</figcaption></figure></div>
      <div class="keyrow"><span><i class="k2" style="background:var(--fill)"></i>0–2 days</span><span><i style="background:var(--fill2)"></i>3–6 days</span><span><i style="background:var(--s3)"></i>7+ days or never</span></div>
      ${Object.entries(MUSCLES).filter(([g]) => g !== "Cardio").map(([g, list]) => `<div class="sec">${g}</div><div class="list">${list.map(m => `<button class="row" data-mus="${m}" style="--ind:28px"><span class="dot" style="background:${["var(--s3)", "var(--fill2)", "var(--fill)"][heat(ms[m])]}"></span><div class="main"><div class="nm">${m}</div><div class="meta num">${ms[m].week ? ms[m].week + " set" + (ms[m].week > 1 ? "s" : "") + " this week" : "No sets this week"}</div></div><span class="rt">${when(m)}</span>${I.chev}</button>`).join("")}</div>`).join("")}`;
    else {
      const G = bodyGrowth();
      s.body.innerHTML = `<h1 class="large">Muscles</h1>${seg}
      <div style="margin:12px 0 4px"><div class="big num">${G.up}<small> of ${ALL_MUSCLES.length}</small></div><div class="sub num">muscles improving · ${G.off} untrained${G.down ? ` · ${G.down} declining` : ""}</div></div>
      <div class="figs"><figure><svg viewBox="16 2 68 186" role="img" aria-label="Front">${G.paint(FIG.front)}</svg><figcaption>Front</figcaption></figure><figure><svg viewBox="16 2 68 186" role="img" aria-label="Back">${G.paint(FIG.back)}</svg><figcaption>Back</figcaption></figure></div>
      <div class="keyrow">${[["improving", "Improving"], ["flat", "Flat"], ["declining", "Declining"], ["untrained", `Untrained ${LIFT_DAY_GAP}+ days`], ["new", "New"]].map(([k, l]) => `<span>${stDot(k)}${l}</span>`).join("")}</div>
      ${G.need.length ? `<div class="sec">Needs attention<small class="num">${G.need.length}</small></div><div class="list" id="need">${G.need.slice(0, 6).map(G.row).join("")}</div>` : `<div class="sec">Nothing neglected</div><p class="sub" style="margin:0 4px">Every muscle was trained in the last ${LIFT_DAY_GAP} days and none is slipping.</p>`}
      ${Object.entries(MUSCLES).filter(([g]) => g !== "Cardio").map(([g, list]) => `<div class="sec">${g}</div><div class="list">${list.map(m => G.row(areaStatus(m))).join("")}</div>`).join("")}`;
      bindAreas(s.body);
    }
    s.body.querySelectorAll("[data-bm]").forEach(b => b.onclick = () => { UI.bodyMode = b.dataset.bm; saveUI(); haptic(5); renderScreen(s) });
    s.body.querySelectorAll("[data-mus]").forEach(b => b.onclick = () => push(MuscleScreen(b.dataset.mus)));
    s.body.querySelectorAll("svg [data-m]").forEach(p => p.addEventListener("click", () => { haptic(5); push(MuscleScreen(p.dataset.m)) }));
  }
});
function MuscleScreen(m) {
  return {
    title: m, back: backLabel(), render(s) {
      const xs = searchList({ q: "", group: "All", equip: "Any", muscle: m }).filter(e => e.kind === "w");
      const ms = muscleState()[m];
      s.body.innerHTML = `<h1 class="large">${esc(m)}</h1><div class="sub">${ms && ms.last ? `Last trained ${daysAgo(ms.last) === 0 ? "today" : relDay(ms.last)}` : "Not trained yet"} · ${xs.length} exercises</div>
        ${areaPanel(m)}${areaStatus(m).lifts.length ? '<div class="sec">Exercises</div>' : ""}
        <div class="list" style="margin-top:14px">${xs.slice(0, 60).map(e => exRow(e)).join("")}</div>${xs.length > 60 ? `<button class="btn ghost" id="all" style="margin-top:12px">See all ${xs.length} in Exercises</button>` : ""}`;
      bindExRows(s.body); bindProg(s.body);
      const a = s.body.querySelector("#all"); if (a) a.onclick = () => openLibrary(false, m);
    }
  };
}

// ---------------------------------------------------------------- History
const HistoryScreen = () => ({
  title: "History", back: backLabel(), render(s) {
    const ks = trainedDays().sort().reverse(), days = new Set(ks), now = today().slice(0, 7), first = ks.length ? ks[ks.length - 1].slice(0, 7) : now;
    if (!ks.length) { s.body.innerHTML = `<h1 class="large">History</h1><div class="card empty"><b>No workouts yet</b><p>Every day you log shows up here.</p><button class="btn" id="go">Log an exercise</button></div>`; s.body.querySelector("#go").onclick = () => openLibrary(); return }
    const m = s.month = s.month || now, d0 = kdate(m + "-01"), pad = (d0.getDay() + 6) % 7, n = new Date(d0.getFullYear(), d0.getMonth() + 1, 0).getDate(), step = d => { const x = new Date(d0); x.setMonth(x.getMonth() + d); s.month = dkey(x).slice(0, 7); haptic(5); renderScreen(s) };
    const thisMonth = ks.filter(k => k.startsWith(m)).length; let html = "", cur = "";
    ks.forEach(k => { const mm = kdate(k).toLocaleDateString(undefined, { month: "long", year: "numeric" }); if (mm !== cur) { html += (cur ? "</div>" : "") + `<div class="sec">${mm}</div><div class="list">`; cur = mm } html += dayRow(k) });
    s.body.innerHTML = `<h1 class="large">History</h1><p class="sub num">${thisMonth} training day${thisMonth === 1 ? "" : "s"} in ${d0.toLocaleDateString(undefined, { month: "long" })}, ${ks.length} in total</p>
      <div class="calh"><b>${d0.toLocaleDateString(undefined, { month: "long", year: "numeric" })}</b><button id="mp" aria-label="Earlier month" ${m <= first ? "disabled" : ""}>${I.back}</button><button id="mn" aria-label="Later month" ${m >= now ? "disabled" : ""}>${I.back.replace("<svg", '<svg style="transform:scaleX(-1)"')}</button></div>
      <div class="cal">${"MTWTFSS".split("").map(x => `<span class="h">${x}</span>`).join("")}${"<span></span>".repeat(pad)}${Array.from({ length: n }, (_, i) => { const k = `${m}-${pad2(i + 1)}`, c = (days.has(k) ? "y " : "") + (k === today() ? "td" : ""); return days.has(k) ? `<button class="${c}" data-day="${k}" aria-label="${shortDate(k)}, trained"><i>${i + 1}</i></button>` : `<span class="${c}"><i>${i + 1}</i></span>` }).join("")}</div>${html}</div>`;
    bindDays(s.body); s.body.querySelector("#mp").onclick = () => step(-1); s.body.querySelector("#mn").onclick = () => step(1);
  }
});
function DayScreen(k) {
  const label = k === today() ? "Today" : kdate(k).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
  return {
    title: label, back: backLabel(), render(s) {
      const st = dayStats(k), ents = (S.log[k] || []).filter(e => e.sets.length), ses = S.sessions.filter(x => x.k === k);
      s.body.innerHTML = `<h1 class="large">${esc(label)}</h1>${xpOn(k) && inBlock(k) ? `<p class="sub num">${xpOn(k)} XP</p>` : ""}${ses.map(x => `<div class="sesline"><b>${esc(x.name)}</b><span class="num">${durText(x.dur)} · ${x.sets} set${x.sets === 1 ? "" : "s"} · ${new Date(x.start).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}</span></div>`).join("")}
        <div class="card hero" style="margin-top:12px">${ringsSVG(st, 110)}<div class="legend"><div><div class="v num" style="color:var(--sets);font-size:22px">${st.sets}<small>/${S.goals.sets}</small></div><div class="l">Sets</div></div><div><div class="v num" style="color:var(--fill);font-size:22px">${st.groups}<small>/${S.goals.groups}</small></div><div class="l">Muscle groups</div></div><div><div class="v num" style="color:var(--cardio);font-size:22px">${st.cardio}<small>/${S.goals.cardio} min</small></div><div class="l">Cardio</div></div></div></div>
        ${ents.length ? ents.map(en => { const e = exOf(en.ex); return `<div class="list dayex">${exRow(e, "", "", true)}<div class="mute num daysets">${en.sets.map((x, i) => isTimed(e) ? fmt(x.min) + " min" : (x.w ? "W " : "") + (+x.kg ? wt(x.kg) + " × " : "") + fmt(x.reps) + (prOf(x) ? ' <span class="pr">Record</span>' : "")).join("  ·  ")}</div></div>` }).join("") : `<div class="card empty"><b>${k === today() ? "Nothing logged yet today" : "Rest day"}</b><p>${k === today() ? "Log a set and your rings start to fill." : "Nothing logged on this day."}</p></div>`}`;
      bindExRows(s.body);
    }
  };
}

// ---------------------------------------------------------------- Routines (v4)
// S.routines = [{id, name, items:[{ex, sets?, reps?, repsMax?, kg?, ss?}], plan?, day?}]; ss = superset with the next item.
// repsMax makes the target a range (reps–repsMax). plan/day mark routines that came from a starter plan (PLANS).
// S.live = {start, name, rid, q:[item…], cur, base:{ex: sets already logged today before this workout}} while a workout runs.
// S.sessions = [{id, k, start, end, dur, name, rid, ex:[names], sets}] once finished. Sets themselves always go in S.log as before.
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const rById = id => S.routines.find(r => r.id === id);
const repsText = it => it.reps ? it.reps + (+it.repsMax > +it.reps ? "–" + it.repsMax : "") : "";
function targetText(it) {
  const e = exOf(it.ex);
  if (isTimed(e)) return it.min ? fmt(it.min) + " min" : "";
  return [it.sets ? `${it.sets} × ${repsText(it) || "–"}` : it.reps ? `${repsText(it)} reps` : "", +it.kg ? wt(it.kg) : ""].filter(Boolean).join(" · ");
}
function ssGroup(q, i) { let a = i, b = i; while (a > 0 && q[a - 1].ss) a--; while (b < q.length - 1 && q[b].ss) b++; return [a, b] }
function ssLabels(q) { // "A1", "A2" for supersets, "" otherwise
  const out = q.map(() => ""); let letter = 0;
  for (let i = 0; i < q.length;) { const [a, b] = ssGroup(q, i); if (b > a) { const L = "ABCDEFGHIJ"[letter++ % 10]; for (let j = a; j <= b; j++) out[j] = L + (j - a + 1) } i = b + 1 }
  return out;
}
function routineMeta(r) {
  const n = r.items.length, sets = r.items.reduce((a, it) => a + (+it.sets || 0), 0);
  return n ? `${n} exercise${n > 1 ? "s" : ""}${sets ? ` · ${sets} sets` : ""}` : "No exercises yet";
}
function itemsFromDay(k) {
  return (S.log[k] || []).filter(en => en.sets.length).map(en => {
    const e = exOf(en.ex), ws = work(en.sets);
    if (isTimed(e)) return { ex: en.ex, min: en.sets.reduce((a, x) => a + (+x.min || 0), 0) };
    const t = topSet(en.sets, false);
    return { ex: en.ex, sets: ws.length || en.sets.length, reps: +t.reps || 10, kg: +t.kg || 0 };
  });
}
function newRoutineSheet(items, then) {
  openSheet(`<h3>${items ? "Save as routine" : "New routine"}</h3><label class="field"><input id="rname" type="text" maxlength="40" placeholder="${items ? "e.g. Push day" : "e.g. Push day"}" autocomplete="off" enterkeyhint="done"></label>${items ? `<p class="sub" style="margin:8px 4px 0">${items.length} exercise${items.length > 1 ? "s" : ""}, with today's sets, reps and weights as targets.</p>` : ""}<button class="btn" id="rsave">${items ? "Save routine" : "Create routine"}</button>`, sh => {
    const inp = sh.querySelector("#rname"); setTimeout(() => inp.focus(), 300);
    const go = () => { const name = inp.value.trim().replace(/^./, c => c.toUpperCase()) || "My routine"; const r = { id: uid(), name, items: items || [] }; S.routines.push(r); save(); closeSheet(); haptic(); then ? then(r) : toast(`“${name}” saved`) };
    sh.querySelector("#rsave").onclick = go; inp.onkeydown = ev => { if (ev.key === "Enter") go() };
  });
}
function routineRows(list, opts = {}) {
  return list.map(r => `<div class="row rrow" data-rid="${r.id}">${opts.grip ? `<span class="grip" aria-label="Drag to reorder">${I.grip}</span>` : ""}<button class="main rmain" data-open="${r.id}"><div class="nm">${esc(r.name)}</div><div class="meta">${esc(r.items.map(it => it.ex).join(", ") || routineMeta(r))}</div></button><button class="startpill" data-start="${r.id}" aria-label="Start ${esc(r.name)}">${I.play}<span>Start</span></button></div>`).join("");
}
function bindRoutineRows(el) {
  el.querySelectorAll("[data-open]").forEach(b => b.onclick = () => push(RoutineScreen(b.dataset.open)));
  el.querySelectorAll("[data-start]").forEach(b => b.onclick = () => startWorkout(b.dataset.start));
}
const RoutinesScreen = () => ({
  title: "Routines", back: backLabel(), action: { label: "New routine", icon: I.plus, fn: () => newRoutineSheet(null, r => { push(RoutineScreen(r.id)); push(PickerScreen(r.id)) }) },
  render(s) {
    const rs = S.routines, todayItems = itemsFromDay(today());
    s.body.innerHTML = `<h1 class="large">Routines</h1>` + (rs.length
      ? `<div class="sub" style="margin-bottom:10px">Drag ≡ to reorder. Tap a routine to edit it.</div><div class="list" id="rlist">${routineRows(rs, { grip: true })}</div>`
      : `<div class="card empty"><b>No routines yet</b><p>Save the exercises you repeat, like “Push day”, and start them with one tap.</p><button class="btn" id="rnew">New routine</button></div>`)
      + (todayItems.length ? `<button class="btn ghost" id="rtoday" style="margin-top:12px">Save today's workout as a routine</button>` : "")
      + (S.live ? "" : `<button class="btn ghost" id="wempty" style="margin-top:12px">Start empty workout</button>`)
      + `<div class="sec">Starter plans</div><div class="list">${PLANS.map(planRow).join("")}</div>`;
    bindRoutineRows(s.body); bindPlanRows(s.body);
    const n = s.body.querySelector("#rnew"); if (n) n.onclick = s.def.action.fn; const we = s.body.querySelector("#wempty"); if (we) we.onclick = () => startWorkout(null);
    const t = s.body.querySelector("#rtoday"); if (t) t.onclick = () => newRoutineSheet(itemsFromDay(today()), r => push(RoutineScreen(r.id)));
    const l = s.body.querySelector("#rlist"); if (l) sortable(l, ".rrow", (a, b) => { const [x] = S.routines.splice(a, 1); S.routines.splice(b, 0, x); save() });
  }
});
function RoutineScreen(id) {
  return {
    title: (rById(id) || {}).name || "Routine", back: backLabel(), dock: true,
    action: { label: "More", icon: I.more, fn: () => routineMenu(id) },
    render(s) {
      const r = rById(id); if (!r) { s.body.innerHTML = `<div class="card empty"><b>Routine deleted</b></div>`; s.dock.innerHTML = ""; return }
      s.nav.querySelector(".t").textContent = r.name;
      const lab = ssLabels(r.items), plan = PLANS.find(p => p.id === r.plan);
      s.body.innerHTML = `<h1 class="large">${esc(r.name)}</h1><div class="sub">${esc(routineMeta(r))}</div>${plan ? `<button class="link" id="pguide">${esc(plan.when)} · Plan guide ${I.chev}</button>` : ""}
        ${r.items.length ? `<div class="list" id="ilist" style="margin-top:14px">${r.items.map((it, i) => { const e = exOf(it.ex); return `<div class="row irow${lab[i] ? " ss" : ""}" data-i="${i}">${thumbHTML(e)}<button class="main" data-item="${i}"><div class="nm">${lab[i] ? `<span class="sstag">${lab[i]}</span>` : ""}${esc(nick(it.ex))}</div><div class="meta num">${esc(targetText(it) || "Tap to set a target")}</div></button><span class="grip" aria-label="Drag to reorder">${I.grip}</span></div>` }).join("")}</div>` : `<div class="card empty" style="margin-top:14px"><b>No exercises yet</b><p>Add them in the order you do them.</p></div>`}
        <button class="btn ghost" id="iadd" style="margin-top:12px">${I.plus.replace("<svg", '<svg width="18" height="18"')} Add exercises</button>`;
      if (plan) s.body.querySelector("#pguide").onclick = () => push(PlanScreen(plan));
      s.body.querySelector("#iadd").onclick = () => push(PickerScreen(id));
      s.body.querySelectorAll("[data-item]").forEach(b => b.onclick = () => itemSheet(r.items, +b.dataset.item, save));
      const l = s.body.querySelector("#ilist"); if (l) sortable(l, ".irow", (a, b) => { const [x] = r.items.splice(a, 1); r.items.splice(b, 0, x); save() });
      s.dock.innerHTML = `<button class="btn" id="rstart" ${r.items.length ? "" : "disabled"}>${I.play} Start routine</button>`;
      s.dock.querySelector("#rstart").onclick = () => startWorkout(id);
    }
  };
}
// ---------------------------------------------------------------- Starter plans
// Ready-made sets of routines. Adding one appends ordinary routines tagged plan/day; only days not already there are added.
// "Squat 3x6-10@180" = 3 sets of 6–10, 180 s rest; "Jump rope 15min" = cardio
const planEx = str => str.split("; ").map(x => { const c = x.match(/^(.+) (\d+)min$/); if (c) return { ex: c[1], min: +c[2] }; const [, ex, sets, lo, hi, rs] = x.match(/^(.+) (\d+)x(\d+)-(\d+)(?:@(\d+))?$/); return Object.assign({ ex, sets: +sets, reps: +lo, repsMax: +hi }, rs ? { rest: +rs } : {}) });
const PLANS = [{
  id: "greek-god-3-jan", name: "Greek God 3-Day (Jan)", when: "Mon / Wed / Fri", run: 1,
  days: [
    { name: "Day 1 · Chest, Shoulders, Triceps", items: planEx("Incline dumbbell press 3x5-8; Machine bench press 3x6-10; Cable crossover 3x8-12; Overhead press 3x8-12; Lateral raise 4x10-15; Tricep pushdown 3x10-15; Triceps overhead extension with rope 3x10-15") },
    { name: "Day 2 · Back, Rear Delts, Biceps", items: planEx("Barbell row 3x5-8; Lat pulldown 3x6-10; Seated cable row 3x8-12; Straight-arm pulldown 3x8-12; Rear delt fly 3x10-15; Preacher curl 3x10-15; Hammer curl 3x10-15") },
    { name: "Day 3 · Legs, Abs", items: planEx("Squat 3x5-8; Romanian deadlift 3x6-10; Leg press 3x8-12; Leg extension 3x10-15; Leg curl 3x10-15; Calf raise 3x10-15; Cable crunch 3x10-15") }
  ],
  guide: [
    ["Progress", "When every set hits the top of its rep range, add the smallest weight and start again at the bottom."],
    ["Effort", "Stop 1–3 reps short of failure on big lifts, 0–1 on isolation."],
    ["Rest", "2–3 min on compounds, 60–90 s on isolation."],
    ["Lighter week", "Around week 6–7, if lifts stall."],
    ["Cardio", "20 min easy incline walk after each session. On off days, walk 10–15 min after meals. Aim for about 10k steps a day."],
    ["Food", "Protein about 1.6–2.2 g per kg of bodyweight a day. Weigh in weekly."]
  ],
  credit: "Adapted from a 3-day split by @carter_stockman, with coaching tweaks. General guidance, not medical advice."
}, {
  // the default weekly plan (plan.js): recomp, with side delts and lats trained three and two times a week. run = most days in a row before a rest
  id: "vtaper-4", name: "V-Taper 4-Day", when: "4 days a week, fits around missed days", run: 2, recomp: true, focus: ["Side delts", "Lats", "Upper back", "Upper chest"],
  days: [
    { name: "Day 1 · Upper push", short: "Push", items: planEx("Barbell incline bench press - medium grip 4x6-10@150; Machine shoulder (military) press 3x8-12@120; Standing low-pulley deltoid raise 4x12-20@60; Lat pulldown 3x8-12@120; Dips 3x6-12@120; Tricep pushdown 3x10-15@75; Jump rope 15min") },
    { name: "Day 2 · Lower and abs", short: "Lower", items: planEx("Squat 3x6-10@180; Romanian deadlift 3x8-12@150; Leg extension 3x10-15@75; Seated leg curl 3x10-15@75; Calf press on the leg press machine 4x10-15@60; Cable crunch 3x10-15@60; Hanging leg raise 2x8-15@60") },
    { name: "Day 3 · Upper pull", short: "Pull", items: planEx("Lat pulldown 4x8-12@120; Seated cable row 3x8-12@120; Standing low-pulley deltoid raise 4x12-20@60; Face pull 3x12-20@60; EZ-bar curl 3x8-12@75; Hammer curl 3x8-12@75") },
    { name: "Day 4 · Lower, delts and cardio", short: "Lower 2", items: planEx("Deadlift 3x5-8@180; Leg press 3x8-12@150; Seated leg curl 3x10-15@75; Lateral raise 3x15-20@60; Calf raise 4x10-15@60; Hanging leg raise 3x8-15@60; Walking, treadmill 20min") }
  ],
  guide: [
    ["Your week", "Train any 4 days. Miss one and the rest move to your next gym days. If they can't all fit, the most important go first and the others lead next week."],
    ["Progress", "Hit the top of the range on every set and the weight goes up. Fall short and you add a rep. Stall for 4 sessions and you go 10% lighter once."],
    ["Effort", "Stop 1–2 reps short of failure on big lifts, 0–1 on isolation."],
    ["Pull-ups", "Once you can do 6 clean ones, swap them in for the first lat pulldown on Day 3."],
    ["Cardio", "Twice a week. Jump rope: 30 s on, 30 s off. Treadmill: 8–12% incline, easy pace, no holding on."],
    ["Fat loss", "Calories around maintenance, protein at every meal, and your daily steps. Food and steps do most of the work."]
  ],
  credit: "General guidance, not medical advice."
}];
const planDays = p => p.days.map((d, i) => S.routines.find(r => r.plan === p.id && r.day === i + 1)).filter(Boolean);
function addPlan(p) {
  const add = p.days.map((d, i) => ({ id: uid(), name: d.name, plan: p.id, day: i + 1, items: d.items.map(it => ({ ...it })) }))
    .filter(r => !S.routines.some(x => x.plan === p.id && x.day === r.day));
  if (!add.length) { toast("Already in your routines"); return }
  S.routines.push(...add);
  UI.plans = [...new Set([...(UI.plans || []), p.id])]; saveUI(); // once added, Today stops offering it
  haptic(15); save(); toast(`${add.length} routine${add.length > 1 ? "s" : ""} added`);
}
function planRow(p) {
  const n = planDays(p).length, all = n === p.days.length;
  return `<div class="row rrow"><button class="main rmain" data-plan="${p.id}"><div class="nm">${esc(p.name)}</div><div class="meta">${n && !all ? `${n} of ${p.days.length} days in your routines` : `${p.days.length} routines · ${esc(p.when)}`}</div></button>${p === activePlan() ? `<span class="padded">${I.check} Active</span>` : all ? `<span class="padded">${I.check} Added</span>` : `<button class="startpill" data-addplan="${p.id}" aria-label="Add ${esc(p.name)}">${I.plus.replace("<svg", '<svg width="14" height="14"')}<span>Add</span></button>`}</div>`;
}
function bindPlanRows(el) {
  const of = id => PLANS.find(p => p.id === id);
  el.querySelectorAll("[data-plan]").forEach(b => b.onclick = () => push(PlanScreen(of(b.dataset.plan))));
  el.querySelectorAll("[data-addplan]").forEach(b => b.onclick = () => addPlan(of(b.dataset.addplan)));
}
function PlanScreen(p) {
  return {
    title: p.name, short: "Plan", back: backLabel(), dock: true, render(s) {
      const open = s.body.querySelector("#pinfo") ? s.body.querySelector("#pinfo").open : false, left = p.days.length - planDays(p).length;
      s.body.innerHTML = `<h1 class="large">${esc(p.name)}</h1><div class="sub">${p.days.length} routines · ${esc(p.when)}</div>
        <details class="how card pinfo" id="pinfo"${open ? " open" : ""}><summary>How to run this plan <svg viewBox="0 0 8 14"><path d="M1 1l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2"/></svg></summary><dl>${p.guide.map(([a, b]) => `<dt>${esc(a)}</dt><dd>${esc(b)}</dd>`).join("")}</dl></details>
        ${p.days.map(d => `<div class="sec">${esc(d.name)}</div><div class="list">${d.items.map(it => `<div class="row">${thumbHTML(exOf(it.ex))}<div class="main"><div class="nm">${esc(nick(it.ex))}</div><div class="meta num">${esc(targetText(it))}</div></div></div>`).join("")}</div>`).join("")}
        <p class="foot">${esc(p.credit)}</p>`;
      if (p === activePlan()) { s.dock.innerHTML = `<div class="padded big">${I.check} Your weekly plan</div>`; return }
      s.dock.innerHTML = left ? `<button class="btn" id="padd">${left === p.days.length ? "Add plan to my routines" : `Add the missing ${left === 1 ? "day" : left + " days"}`}</button>` : `<div class="padded big">${I.check} In your routines</div>`;
      const b = s.dock.querySelector("#padd"); if (b) b.onclick = () => addPlan(p);
    }
  };
}
function routineMenu(id) {
  const r = rById(id); if (!r) return;
  openSheet(`<h3>${esc(r.name)}</h3><div class="list"><button class="opt" id="rren">Rename</button><button class="opt" id="rdup">Duplicate</button><button class="opt red" id="rdel">Delete routine</button></div><button class="btn ghost" id="rkeep">Cancel</button>`, sh => {
    sh.querySelector("#rkeep").onclick = closeSheet;
    sh.querySelector("#rren").onclick = () => openSheet(`<h3>Rename</h3><label class="field"><input id="rname" type="text" maxlength="40" value="${esc(r.name)}" autocomplete="off" enterkeyhint="done"></label><button class="btn" id="rsave">Save</button>`, sh2 => {
      const inp = sh2.querySelector("#rname"); const go = () => { r.name = inp.value.trim() || r.name; closeSheet(); save() };
      sh2.querySelector("#rsave").onclick = go; inp.onkeydown = ev => { if (ev.key === "Enter") go() };
    });
    sh.querySelector("#rdup").onclick = () => { const c = JSON.parse(JSON.stringify(r)); c.id = uid(); delete c.plan; delete c.day; c.name = r.name + " copy"; S.routines.splice(S.routines.indexOf(r) + 1, 0, c); closeSheet(); save(); pop(); push(RoutineScreen(c.id)); toast("Duplicated") };
    sh.querySelector("#rdel").onclick = () => {
      const i = S.routines.indexOf(r); S.routines.splice(i, 1); closeSheet(); pop(); save();
      toast(`“${r.name}” deleted`, ["Undo", () => { S.routines.splice(i, 0, r); save() }]);
    };
  });
}
// one exercise in a routine (or in the live workout's queue): targets, superset, move, remove
function itemSheet(items, i, done) {
  const it = items[i], e = exOf(it.ex), timed = isTimed(e), t = Object.assign({}, it), range = +it.repsMax > 0;
  const step = (k, label, unit, st) => `<div class="stp"><div class="lab">${label}</div><div class="ctl"><button class="pm" data-k="${k}" data-d="${-st}" aria-label="Less ${label}">${I.minus}</button><div style="flex:1;min-width:0"><input class="num" data-k="${k}" inputmode="decimal" value="${t[k] ? fmt(k === "kg" ? toU(t.kg) : t[k]) : ""}" placeholder="–" aria-label="${label}"><div class="unit">${unit}</div></div><button class="pm" data-k="${k}" data-d="${st}" aria-label="More ${label}">${I.plus}</button></div></div>`;
  const canSS = !timed && i < items.length - 1 && !isTimed(exOf(items[i + 1].ex));
  openSheet(`<h3>${esc(it.ex)}</h3><p class="sub" style="margin:-6px 4px 10px">Target (optional)</p>
    ${timed ? `<div class="steppers one">${step("min", "Time", "minutes", 5)}</div>` : range ? `<div class="steppers">${step("sets", "Sets", "sets", 1)}${step("kg", "Weight", unit(), wStep())}${step("reps", "Reps from", "reps", 1)}${step("repsMax", "Reps to", "reps", 1)}</div>`
      : `<div class="steppers three">${step("sets", "Sets", "sets", 1)}${step("reps", "Reps", "reps", 1)}${step("kg", "Weight", unit(), wStep())}</div>`}
    <div class="list">${canSS ? `<button class="opt" id="iss">Superset with ${esc(items[i + 1].ex)}${it.ss ? I.check : ""}</button>` : ""}${i > 0 ? '<button class="opt" id="iup">Move up</button>' : ""}${i < items.length - 1 ? '<button class="opt" id="idn">Move down</button>' : ""}<button class="opt red" id="irm">Remove</button></div>
    <button class="btn" id="isave">Save</button>`, sh => {
    sh.querySelectorAll(".pm").forEach(b => b.onclick = () => { const k = b.dataset.k, cur = k === "kg" ? toU(t.kg) : +t[k] || 0, nv = Math.max(0, Math.round((cur + +b.dataset.d) * 100) / 100); t[k] = k === "kg" ? fromU(nv) : nv; const inp = sh.querySelector(`input[data-k=${k}]`); inp.value = nv ? fmt(nv) : ""; fitNum(inp); haptic(5) });
    sh.querySelectorAll("input").forEach(inp => { fitNum(inp); inp.onfocus = () => setTimeout(() => inp.select(), 0); inp.oninput = () => { const n = parseFloat(inp.value.replace(",", ".")); t[inp.dataset.k] = isNaN(n) ? 0 : Math.max(0, inp.dataset.k === "kg" ? fromU(n) : n); fitNum(inp) } });
    const apply = () => { ["sets", "reps", "repsMax", "kg", "min"].forEach(k => { if (+t[k]) it[k] = k === "kg" ? Math.round(+t[k] * 1e4) / 1e4 : k === "min" ? +t[k] : Math.round(+t[k]); else delete it[k] }); if (it.repsMax && !(it.repsMax > +it.reps)) delete it.repsMax };
    sh.querySelector("#isave").onclick = () => { apply(); closeSheet(); done() };
    const q = id => sh.querySelector(id);
    if (q("#iss")) q("#iss").onclick = () => { apply(); if (it.ss) delete it.ss; else it.ss = 1; closeSheet(); done(); toast(it.ss ? "Superset: you'll alternate these two" : "Superset removed") };
    if (q("#iup")) q("#iup").onclick = () => { apply(); items.splice(i - 1, 0, items.splice(i, 1)[0]); closeSheet(); done() };
    if (q("#idn")) q("#idn").onclick = () => { apply(); items.splice(i + 1, 0, items.splice(i, 1)[0]); closeSheet(); done() };
    q("#irm").onclick = () => { if (i > 0 && items[i - 1].ss && !it.ss) delete items[i - 1].ss; items.splice(i, 1); closeSheet(); done(); toast(`${it.ex} removed`, ["Undo", () => { items.splice(i, 0, it); done() }]) };
  });
}
// drag ≡ to reorder rows of a list
function sortable(list, sel, onMove) {
  list.querySelectorAll(".grip").forEach(g => {
    g.addEventListener("pointerdown", ev => {
      ev.preventDefault(); const row = g.closest(sel), rows = [...list.querySelectorAll(sel)], from = rows.indexOf(row);
      const h = row.offsetHeight, y0 = ev.clientY; let to = from; row.classList.add("lift"); g.setPointerCapture(ev.pointerId); haptic(6);
      const move = e2 => { const dy = e2.clientY - y0; to = Math.max(0, Math.min(rows.length - 1, from + Math.round(dy / h))); row.style.transform = `translateY(${dy}px)`;
        rows.forEach((r, j) => { if (r === row) return; r.style.transform = j > from && j <= to ? `translateY(${-h}px)` : j < from && j >= to ? `translateY(${h}px)` : "" }) };
      const up = () => { g.removeEventListener("pointermove", move); rows.forEach(r => { r.style.transform = "" }); row.classList.remove("lift"); if (to !== from) { haptic(8); onMove(from, to) } };
      g.addEventListener("pointermove", move); g.addEventListener("pointerup", up, { once: true }); g.addEventListener("pointercancel", up, { once: true });
    });
  });
}
// pick exercises for a routine (id) or for the live workout ("live")
function PickerScreen(target) {
  const items = () => target === "live" ? (S.live ? S.live.q : []) : (rById(target) || { items: [] }).items;
  return {
    title: "Add exercises", back: "Done", alwaysTitle: true, live: false, render(s) {
      if (!s.built) {
        s.built = true; s.q = "";
        s.body.innerHTML = `<div class="toolbar"><label class="search">${I.search}<input id="pq" type="search" placeholder="Search exercises" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="search"></label></div><div id="pres"></div>`;
        const q = s.body.querySelector("#pq"); q.oninput = () => { s.q = q.value; paint() }; q.onkeydown = e => { if (e.key === "Enter") q.blur() };
      }
      const paint = () => {
        const have = new Set(items().map(it => it.ex));
        const xs = searchList({ q: s.q, group: "All", equip: "Any", muscle: "" }).slice(0, 60);
        const res = s.body.querySelector("#pres");
        res.innerHTML = `<div class="count">${s.q ? xs.length + (xs.length === 60 ? "+" : "") + " results" : "Recent and popular"}${have.size ? ` · ${have.size} added` : ""}</div><div class="list">${xs.map(e => exRow(e, have.has(e.name) ? `<span class="added">${I.check}</span>` : `<span class="addp">${I.plus}</span>`, null, true)).join("")}</div>`;
        res.querySelectorAll("[data-ex]").forEach(b => b.onclick = () => {
          const n = b.dataset.ex, list = items(), j = list.findIndex(it => it.ex === n);
          if (j >= 0) list.splice(j, 1); else { const it = { ex: n }; if (target === "live" && S.live.coach) it.add = 1; // extra to the plan: logged, but earns no XP
            const e = exOf(n); if (!isTimed(e)) { it.sets = 3; it.reps = e.iso ? 12 : 10 } list.push(it); if (target === "live") { liveBase(n); if (S.live.q.length === 1) S.live.cur = 0 } }
          haptic(6); save(); paint();
        });
      };
      paint();
    }
  };
}

// ---------------------------------------------------------------- Live workout (v4)
function liveBase(ex) { const en = (S.log[today()] || []).find(x => x.ex === ex); S.live.base = S.live.base || {}; if (!(ex in S.live.base)) S.live.base[ex] = en ? en.sets.length : 0 }
function liveSets(ex) { const en = (S.log[today()] || []).find(x => x.ex === ex); return en ? en.sets.slice(Math.min(en.sets.length, (S.live.base || {})[ex] || 0)) : [] }
const liveDone = it => { const ss = liveSets(it.ex); return isTimed(exOf(it.ex)) ? ss.length : work(ss).length };
const itemDone = it => { const n = liveDone(it); return it.sets ? n >= it.sets : isTimed(exOf(it.ex)) ? n > 0 : false };
function clockText(ms) { const t = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, sec = t % 60; return h ? `${h}:${pad2(m)}:${pad2(sec)}` : `${m}:${pad2(sec)}` }
function durText(sec) { if (sec < 60) return Math.max(1, Math.round(sec)) + " s"; const m = Math.round(sec / 60); return m < 60 ? m + " min" : Math.floor(m / 60) + " h " + (m % 60 ? m % 60 + " min" : "") }
setInterval(() => { if (!S.live) return; const t = clockText(Date.now() - S.live.start); document.querySelectorAll(".clock").forEach(c => { if (c.textContent !== t) c.textContent = t }) }, 250);
function startWorkout(rid) {
  const r = rid ? rById(rid) : null;
  const go = () => {
    S.live = { start: Date.now(), name: r ? r.name : "Workout", coach: r && r.plan && r.plan === (activePlan() || {}).id ? 1 : 0, rid: r ? r.id : null, q: r ? JSON.parse(JSON.stringify(r.items)) : [], cur: 0, base: {} };
    S.live.q.forEach(it => liveBase(it.ex));
    rest && clearInterval(rest.t); rest = null;
    save(); haptic(15); openWorkout();
    if (!r) push(PickerScreen("live"));
  };
  if (S.live) {
    openSheet(`<h3>${esc(S.live.name)} is still running</h3><p class="sub" style="margin:-6px 4px 12px"><span class="clock num">${clockText(Date.now() - S.live.start)}</span> so far. Sets you logged stay in your log either way.</p><button class="btn" id="wres">Resume ${esc(S.live.name)}</button><button class="btn ghost" id="wfin">Finish it and start ${r ? esc(r.name) : "a new one"}</button>`, sh => {
      sh.querySelector("#wres").onclick = () => { closeSheet(); openWorkout() };
      sh.querySelector("#wfin").onclick = () => { closeSheet(); finishWorkout(true); go() };
    });
    return;
  }
  go();
}
const itemNeed = it => isTimed(exOf(it.ex)) ? 1 : +it.sets || 0;
const liveXP = () => !S.live || !S.live.coach ? 0 : S.live.q.filter(it => !it.add).reduce((a, it) => a + (isTimed(exOf(it.ex)) ? Math.min(+it.min || 0, liveSets(it.ex).reduce((t, x) => t + (+x.min || 0), 0)) : setsXP(it, liveSets(it.ex))), 0);
const allDone = () => S.live.q.length > 0 && S.live.q.every(itemDone);
function openWorkout() {
  const st = stacks[tab]; const open = st.list.find(x => x.def.session); if (open) { while (topS() !== open) pop(); return }
  push({ title: S.live.name, short: "Workout", back: "Leave", dock: true, hideTabs: true, live: true, session: true, alwaysTitle: true, cls: "wkscr", render: renderWorkout, leave: () => { } });
}
function workoutNav(s) {
  const L = S.live;
  s.nav.innerHTML = `<button class="ib" id="wmin" aria-label="Leave the workout running">${G.down}</button><div class="segs">${L.q.map((it, i) => { const n = itemNeed(it), d = liveDone(it); return `<button class="${i === L.cur ? "on" : ""}" data-q="${i}" aria-label="${esc(nick(it.ex))}, ${d}${n ? " of " + n : ""} done"><i><u style="width:${n ? Math.min(1, d / n) * 100 : d ? 100 : 0}%"></u></i></button>` }).join("")}</div>${L.coach ? `<span class="wxp num" id="wxp" aria-label="${liveXP()} XP so far"><b>${liveXP()}</b> XP</span>` : `<button class="fin" id="wend">Finish</button>`}<button class="ib act" id="wmenu" aria-label="More options">${G.dots}</button>`;
  s.nav.querySelector("#wmin").onclick = () => pop(); s.nav.querySelector("#wmenu").onclick = () => workoutMenu(s);
  s.nav.querySelectorAll("[data-q]").forEach(b => b.onclick = () => goTo(s, +b.dataset.q)); const f = s.nav.querySelector("#wend"); if (f) f.onclick = finishSheet;
}
function goTo(s, i) { const L = S.live; if (!L || i < 0 || i >= L.q.length || i === L.cur) return; L.cur = i; haptic(5); s.edit = null; save(); s.scroll.scrollTop = 0 }
function renderWorkout(s) {
  const L = S.live;
  if (!L) { s.nav.innerHTML = `<button class="back" aria-label="Back">${I.back}<span>Back</span></button>`; s.nav.querySelector(".back").onclick = () => pop(); s.body.innerHTML = `<div class="card empty" style="margin-top:20px"><b>Workout finished</b></div>`; s.dock.innerHTML = ""; s.ex = null; return }
  if (L.cur >= L.q.length) L.cur = Math.max(0, L.q.length - 1);
  const it = L.q[L.cur]; workoutNav(s); bindSwipe(s);
  if (!it) { s.ex = null; s.body.innerHTML = `<div class="card empty"><b>Empty workout</b><p>Add exercises as you go. The clock is already running.</p><button class="btn" id="wadd">Add exercises</button></div>`; s.dock.innerHTML = ""; s.body.querySelector("#wadd").onclick = () => push(PickerScreen("live")); return }
  const e = exOf(it.ex), timed = isTimed(e), dir = s.ex != null && (s.ex !== it.ex || s.at !== L.cur) ? (L.cur >= s.at ? "fwd" : "bck") : "";
  if (s.ex !== it.ex || s.at !== L.cur) { s.ex = it.ex; s.at = L.cur; s.vals = null; s.wu = false; s.justLogged = null; s.guided = ""; s.edit = null }
  const ss = liveSets(it.ex), n = liveDone(it), need = itemNeed(it); if (s.edit != null && !ss[s.edit]) s.edit = null;
  const m = timed ? null : L.coach ? guide(e, it, ss) : nextSet(e, it, ss), gk = n + "/" + it.sets;
  // coached: every set comes pre-filled with its target; editing it isn't overwritten until a set is logged
  if (L.coach && !timed && s.guided !== gk && s.edit == null && !s.wu) { s.guided = gk; if (m) s.vals = { kg: m.kg, reps: m.reps } }
  if (!s.vals) { s.vals = Object.assign({}, lastValues(e)); if (!timed) { if (+it.reps) s.vals.reps = +it.repsMax && lastIdx().has(it.ex) ? Math.min(it.repsMax, Math.max(it.reps, +s.vals.reps || 0)) : it.reps; if (+it.kg) s.vals.kg = it.kg } else if (+it.min && !ss.length) s.vals.min = it.min }
  const v = s.vals, body = e.eq === "body" || e.eq === "none", noLoad = timed || (body && !v.kg), done = itemDone(it), fin = allDone(), nx = nextIdx(), ed = s.edit, lab = ssLabels(L.q)[L.cur];
  const prev = exHist(e.name).find(x => x.k !== today()), last = prev && topSet(prev.en.sets, timed), pop1 = s.justLogged != null ? ss.length - 1 : -1; s.justLogged = null;
  const total = Math.max(need + ss.length - n, ss.length + (need ? 0 : 1)), no = j => work(ss.slice(0, j + 1)).length;
  const chips = timed ? "" : `<div class="sets">${Array.from({ length: total }, (_, j) => ss[j] ? `<button class="done${ss[j].w ? " wu" : ""}${ed === j ? " now" : ""}${pop1 === j ? " pop" : ""}" data-set="${j}" aria-label="Fix ${ss[j].w ? "warm-up" : "set " + no(j)}: ${esc(setText(ss[j], false))}">${ss[j].w ? "<small>Warm-up</small>" : prOf(ss[j]) ? `<i class="prk" title="Record">${G.star}</i>` : G.check}<span class="num">${+ss[j].kg ? fmt(toU(ss[j].kg)) + " × " + fmt(ss[j].reps) : fmt(ss[j].reps)}</span></button>` : `<span class="${j === ss.length && ed == null ? "now" : ""}" role="img" aria-label="Set ${n + 1 + j - ss.length}, to do">${n + 1 + j - ss.length}</span>`).join("")}</div>`;
  const step = (key, label, u, st, mode, val) => `<div class="step"><button class="pm" data-k="${key}" data-d="${-st}" aria-label="Decrease ${label}">${I.minus}</button><label class="val"><input class="num" id="in-${key}" data-k="${key}" type="text" inputmode="${mode}" enterkeyhint="done" value="${fmt(val)}" aria-label="${label}" autocomplete="off"><span>${u}</span></label><button class="pm" data-k="${key}" data-d="${st}" aria-label="Increase ${label}">${I.plus}</button></div>`;
  const why = ed != null ? "" : timed ? (it.note || (/jump rope/i.test(e.name) ? "30 seconds on, 30 seconds off." : /treadmill/i.test(e.name) ? "8–12% incline, easy pace, no holding on." : "Steady pace. You should still be able to talk.")) : done ? "" : m ? m.why : "";
  s.body.innerHTML = `<div class="wkb ${dir}"><div class="ex"><div class="m"><h1>${lab ? `<span class="sstag">${lab}</span>` : ""}${esc(nick(e.name))}</h1>${why ? `<p class="why">${esc(why)}</p>` : ""}</div>${noLoad ? "" : `<button id="whow" aria-label="How to do ${esc(nick(e.name))}">${thumbHTML(e)}</button>`}</div>${chips}
    <div class="load" id="load">${noLoad ? (e.img && e.id ? `<button class="bigph" id="whow" aria-label="How to do ${esc(nick(e.name))}"><img src="thumbs/${encodeURIComponent(e.id)}.jpg" alt=""></button>` : "") : loadArt(e, v.kg, m && m.kg)}</div>
    <div id="steps">${timed ? step("min", "Time", "min", e.kind === "c" ? 5 : 1, "numeric", v.min) : (e.eq === "none" ? "" : body && !v.kg && !s.addkg ? `<button class="link addkg" id="addkg">Add weight</button>` : step("kg", body ? "Added weight" : "Weight", unit(), stepOf(e), "decimal", toU(v.kg))) + step("reps", "Reps", "reps", 1, "numeric", v.reps)}</div></div>`;
  const sg = !L.coach && !ss.length && !m && !timed ? suggestFor(e, +it.repsMax) : null;
  const idle = ed != null ? `<div class="rest idle"><span class="m">${ss[ed].w ? "Warm-up, kept out of your records" : "Fixing set " + no(ed)}</span>${timed ? "" : `<button id="wuit">${ss[ed].w ? "Count it" : "It was a warm-up"}</button>`}</div>`
    : s.wu ? `<div class="rest idle"><span class="m">Warm-up, kept out of your records</span><button id="wuoff">Cancel</button></div>`
      : fin && L.coach ? `<div class="rest idle"><b class="num">+${XP_FULL} XP</b><span class="m">for the full session</span></div>` : done ? `<div class="rest idle"><b>Done</b><span class="m">All sets logged</span></div>`
        : sg ? `<button class="rest idle" id="sugg"><span class="m num">Try about <b class="num">${wt(sg.kg)} × ${sg.reps}</b>, from your ${esc(nick(sg.from.name))}</span><span class="use">Use</span></button>`
          : !L.coach && m && (Math.abs(v.kg - m.kg) > .01 || +v.reps !== m.reps) ? `<button class="rest idle" id="target"><span class="m num">Aim for <b class="num">${esc(aim(m))}</b></span><span class="use">Use</span></button>`
            : `<div class="rest idle"><span class="m num">${last ? `Last time <b class="num">${esc(setText(last, timed))}</b>` : "First time. Start light and adjust."}</span>${timed ? "" : `<span class="rs num">Rest ${restText(L.coach ? restFor(e, it) : UI.rest || 90)}</span>`}</div>`;
  const logT = timed ? `Log ${fmt(v.min)} minutes` : s.wu ? "Log warm-up" : L.coach && need ? `Log set ${n + 1} of ${need}` : `Log set ${n + 1}`;
  s.dock.innerHTML = `${rest && ed == null ? restHTML() : idle}${ed != null ? `<div class="duo2"><button class="btn danger" id="delset">Delete</button><button class="btn" id="saveset">Save set</button></div>`
    : done && !s.wu && (fin || nx >= 0) ? `<div class="duo2"><button class="btn ghost" id="logbtn" aria-label="Log an extra ${timed ? "entry" : "set"}">${I.plus} ${timed ? "Time" : "Set"}</button>${fin ? `<button class="btn" id="wdone">Finish workout</button>` : `<button class="btn" id="wnext"><span class="el">Next: ${esc(nick(L.q[nx].ex))}</span></button>`}</div>`
      : `<button class="btn num" id="logbtn">${logT}</button>`}`;
  const q = x => s.body.querySelector(x) || s.dock.querySelector(x), on = (x, f) => { const b = q(x); if (b) b.onclick = f }, fresh = () => renderScreen(s);
  bindSteppers(s, e, s.body.querySelector("#steps"), () => { if (!noLoad) s.body.querySelector("#load").innerHTML = loadArt(e, s.vals.kg, m && m.kg); if (timed && ed == null && !done) q("#logbtn").textContent = `Log ${fmt(s.vals.min)} minutes` });
  if (rest && ed == null) bindRest(s);
  on("#whow", () => howSheet(e)); on("#addkg", () => { s.addkg = 1; fresh() });
  on("#sugg", () => { s.vals = { kg: sg.kg, reps: sg.reps }; haptic(8); fresh() }); on("#target", () => { s.vals = { kg: m.kg, reps: m.reps }; haptic(8); fresh() }); on("#wuoff", () => { s.wu = false; s.guided = ""; s.vals = s.work || s.vals; fresh() });
  s.body.querySelectorAll("[data-set]").forEach(b => b.onclick = () => { const j = +b.dataset.set; haptic(5); if (s.edit === j) { s.edit = null; s.vals = s.keep } else { if (s.edit == null) s.keep = { ...s.vals }; s.edit = j; s.vals = { kg: +ss[j].kg || 0, reps: +ss[j].reps || 0 } } fresh() });
  const entry = () => (S.log[today()] || []).find(x => x.ex === it.ex), shut = () => { s.edit = null; s.vals = s.keep };
  on("#saveset", () => { if (!+s.vals.reps) { toast("Set the reps first"); return } ss[ed].kg = Math.round((+s.vals.kg || 0) * 1e4) / 1e4; ss[ed].reps = Math.round(+s.vals.reps); shut(); haptic(10); save(); toast("Set updated") });
  on("#wuit", () => { if (ss[ed].w) delete ss[ed].w; else ss[ed].w = 1; shut(); s.guided = ""; save() });
  on("#delset", () => { const en = entry(), x = ss[ed], i = en.sets.indexOf(x), k = today(); en.sets.splice(i, 1); const at = S.log[k].indexOf(en); if (!en.sets.length) S.log[k].splice(at, 1); shut(); s.guided = ""; save(); toast("Set deleted", ["Undo", () => { if (!S.log[k].includes(en)) S.log[k].splice(at, 0, en); en.sets.splice(i, 0, x); s.guided = ""; save() }]) });
  on("#wnext", () => goTo(s, nx)); on("#wdone", () => finishWorkout());
  on("#logbtn", () => { const b = q("#logbtn").getBoundingClientRect(), x0 = liveXP(), warm = s.wu && s.work; logSet(s, e); if (warm && !s.wu && s.ex === it.ex) { s.vals = { ...warm }; fresh() } // the working weight comes back after the warm-up
    const got = liveXP() - x0, to = s.nav.querySelector("#wxp"); if (got > 0 && to && !calm()) flyXP(got, b, to) });
}
function flyXP(got, b, to) {
  const q = to.getBoundingClientRect(), e = document.createElement("div"); e.className = "fly num"; e.textContent = "+" + got; e.style.cssText = `left:${b.left + b.width / 2}px;top:${b.top}px`; document.body.append(e);
  e.animate([{ transform: "translate(-50%,0) scale(.7)", opacity: 0 }, { transform: "translate(-50%,-46px) scale(1.15)", opacity: 1, offset: .3 }, { transform: `translate(calc(-50% + ${q.left + q.width / 2 - b.left - b.width / 2}px),${q.top - b.top}px) scale(.6)`, opacity: .2 }], { duration: 560, easing: "cubic-bezier(.3,.6,.3,1)" }).onfinish = () => e.remove();
  to.animate([{ transform: "scale(1)" }, { transform: "scale(1.22)" }, { transform: "scale(1)" }], { duration: 260, delay: 480 });
}
function bindSwipe(s) { // swipe between exercises; the left edge stays the back gesture
  if (s.swipe) return; s.swipe = 1; let x = 0, y = 0, ok = false;
  s.scroll.addEventListener("touchstart", e => { const t = e.touches[0]; ok = e.touches.length === 1 && t.clientX > 30 && !e.target.closest(".pm,input"); x = t.clientX; y = t.clientY }, { passive: true });
  s.scroll.addEventListener("touchend", e => { if (!ok || !S.live) return; const t = e.changedTouches[0], dx = t.clientX - x; if (Math.abs(dx) > 60 && Math.abs(t.clientY - y) < 45) goTo(s, S.live.cur + (dx < 0 ? 1 : -1)) }, { passive: true });
}
function warmUp(e, w) { // about 60% of the working set, on a weight you can load, and always lighter than it. Bodyweight: half the reps
  const kg = toU(+w.kg || 0), st = stepOf(e), bar = e.eq === "barbell" ? barOf() : 0; if (!kg) return { kg: 0, reps: Math.max(1, Math.floor((+w.reps || 2) / 2)) };
  let x = Math.round(kg * .6 / st) * st; if (kg > bar) x = Math.max(x, bar); if (x >= kg) x = Math.max(0, kg - st);
  return { kg: fromU(x), reps: +w.reps || 8 };
}
function workoutMenu(s) {
  const L = S.live, it = L.q[L.cur], e = it && exOf(it.ex), rows = [];
  if (it) { if (!isTimed(e)) rows.push(["mwu", "Log a warm-up set"]); rows.push(["mswap", "Swap this exercise"], ["mtar", "Change the target"], ["mhow", "How to do it"], ["mprog", "History and progress"]) }
  openSheet(`<h3>${esc(L.name.replace(/^Day \d+ · /, ""))}</h3><p class="sub">Workout time <span class="clock num">${clockText(Date.now() - L.start)}</span></p>${it ? `<div class="count">${esc(nick(it.ex))}</div>` : ""}<div class="list">${rows.map(([id, t]) => `<button class="opt" id="${id}">${t}</button>`).join("")}</div>
    ${L.q.length > 1 ? `<div class="count">All exercises</div><div class="list">${L.q.map((x, i) => `<button class="opt" data-go="${i}">${itemDone(x) ? `<span class="okc">${G.check}</span>` : ""}${esc(nick(x.ex))}<span class="val2 num">${i === L.cur ? "Now" : isTimed(exOf(x.ex)) ? `${fmt(x.min || 0)} min` : `${liveDone(x)}${x.sets ? " of " + x.sets : ""}`}</span></button>`).join("")}</div>` : ""}<button class="btn ghost" id="madd">Add exercises</button><button class="btn" id="mfin">Finish workout</button>`, sh => {
    const on = (id, f) => { const b = sh.querySelector("#" + id); if (b) b.onclick = () => { closeSheet(); f() } };
    on("mwu", () => { if (s.wu) return; const w = s.edit != null && s.keep ? s.keep : s.vals; s.edit = null; s.wu = true; s.work = { ...w }; s.vals = warmUp(e, w); renderScreen(s) });
    on("mswap", () => swapSheet(s)); on("mtar", () => itemSheet(L.q, L.cur, () => { L.q.forEach(x => liveBase(x.ex)); s.guided = ""; s.vals = null; save() })); on("mhow", () => howSheet(e)); on("mprog", () => push(ExProgressScreen(e.name)));
    on("madd", () => push(PickerScreen("live"))); on("mfin", finishSheet); sh.querySelectorAll("[data-go]").forEach(b => b.onclick = () => { closeSheet(); goTo(s, +b.dataset.go) });
  });
}
function swapSheet(s) { // same main muscle; lifts you already do first
  const L = S.live, it = L.q[L.cur], e = exOf(it.ex), have = new Set(L.q.map(x => x.ex)), xs = searchList({ q: "", group: "All", equip: "Any", muscle: isTimed(e) ? "" : e.m[0] || "" }).filter(x => x.kind === e.kind && !have.has(x.name) && (isTimed(e) || x.m[0] === e.m[0])).slice(0, 8);
  openSheet(`<h3>Swap ${esc(nick(it.ex))}</h3><p class="sub">${isTimed(e) ? "Any of these counts the same." : `These train ${esc((e.m[0] || "the same muscle").toLowerCase())} too. Only today changes.`}</p><div class="list">${xs.map(x => exRow(x)).join("")}</div><button class="btn ghost" id="skeep">Keep ${esc(nick(it.ex))}</button>`, sh => {
    sh.querySelector("#skeep").onclick = closeSheet;
    sh.querySelectorAll("[data-ex]").forEach(b => b.onclick = () => {
      const was = JSON.stringify(L.q), n = liveDone(it), nw = Object.assign({}, it, { ex: b.dataset.ex }); delete nw.kg; delete nw.ss;
      if (n) { if (+it.sets) { nw.sets = Math.max(1, it.sets - n); it.sets = n } L.q.splice(L.cur + 1, 0, nw); L.cur++ } else L.q[L.cur] = nw; // sets already done stay with the lift they were done on
      liveBase(nw.ex); closeSheet(); haptic(10); save(); toast(`Swapped to ${nick(nw.ex)}`, ["Undo", () => { if (S.live) { S.live.q = JSON.parse(was); save() } }]);
    });
  });
}
async function howSheet(e) {
  openSheet(`<h3>${esc(nick(e.name))}</h3>${e.img && e.id ? `<div class="howimg"><img src="thumbs/${encodeURIComponent(e.id)}.jpg" alt=""></div>` : ""}<p class="sub">${e.m.length ? `<b class="tx">${esc(e.m.join(", "))}</b>${e.sec && e.sec.length ? ", also " + esc(e.sec.slice(0, 4).join(", ").toLowerCase()) : ""}` : ""}${e.eq && EQUIP_LABEL[e.eq] && e.kind !== "c" ? ` · ${EQUIP_LABEL[e.eq]}` : ""}</p><ol class="howl" id="howl"><li class="mute">Loading…</li></ol><button class="btn ghost" id="hclose">Close</button>`, sh => {
    sh.querySelector("#hclose").onclick = closeSheet; const im = sh.querySelector(".howimg img"); if (im) { const b = new Image(); b.crossOrigin = "anonymous"; b.onload = () => im.src = b.src; b.src = IMG_CDN + e.id + "/0.jpg" }
  });
  const l = (await loadHow())[e.id] || [], ol = sheet.querySelector("#howl"); if (ol) ol.innerHTML = l.length ? l.map(x => `<li>${esc(x)}</li>`).join("") : '<li class="mute">No written steps for this one.</li>';
}
function nextIdx() { // first unfinished exercise after the current one (wrapping), or -1
  const L = S.live, n = L.q.length;
  for (let d = 1; d < n; d++) { const j = (L.cur + d) % n; if (!itemDone(L.q[j])) return j }
  return -1;
}

// after a set in a workout: supersets alternate (no rest between partners), rest after the last of the group
function afterSessionSet(s, e, set) {
  const L = S.live; if (!L || set.w) return true;
  const [a, b] = ssGroup(L.q, L.cur);
  if (b === a) {
    const it = L.q[L.cur]; if (!L.coach || !itemDone(it) || (+it.sets && liveDone(it) > it.sets)) return true;
    const j = nextIdx(); if (j < 0) return false; // that was the last set of the day
    L.cur = j; s.scroll.scrollTop = 0; return true;
  }
  if (L.cur < b) { L.cur++; toast(`Superset: ${nick(L.q[L.cur].ex)}`); return false }
  L.cur = a; return true;
}
function finishSheet() {
  const L = S.live; if (!L) return;
  const done = L.q.concat(Object.keys(L.base || {}).filter(x => !L.q.some(it => it.ex === x)).map(ex => ({ ex }))).filter(it => liveSets(it.ex).length);
  const sets = done.reduce((a, it) => a + liveDone(it), 0), plan = L.q.filter(it => !it.add && !isTimed(exOf(it.ex))), some = plan.filter(it => liveDone(it)).length, short = L.coach && sets && some * 2 < plan.length;
  openSheet(`<h3>Finish workout?</h3><div class="finsum"><div><b class="clock num">${clockText(Date.now() - L.start)}</b><span>Time</span></div><div><b class="num">${done.length}</b><span>Exercises</span></div><div><b class="num">${sets}</b><span>Sets</span></div></div>${short ? `<p class="sub">Under half the lifts: you keep the XP, and the streak holds instead of growing.</p>` : ""}
    <button class="btn" id="wfin">Finish and save</button><button class="btn ghost" id="wkeep">Keep going</button><div class="list" style="margin-top:12px"><button class="opt red" id="wdis">Discard workout</button></div>`, sh => {
    sh.querySelector("#wfin").onclick = () => { closeSheet(); finishWorkout() };
    sh.querySelector("#wkeep").onclick = closeSheet;
    sh.querySelector("#wdis").onclick = () => { const was = S.live; S.live = null; if (rest) { clearInterval(rest.t); rest = null } closeSheet(); save(); leaveWorkout(); toast("Workout discarded. Logged sets stay in your log", ["Undo", () => { S.live = was; save() }]) };
  });
}
function leaveWorkout(toRoot) { Object.keys(stacks).forEach(t => { const st = stacks[t]; const i = st.list.findIndex(x => x.def.session); if (i > 0) { const keep = toRoot ? 2 : i + 1; while (st.list.length > keep) { const x = st.list.splice(st.list.length - 2, 1)[0]; x.def.leave && x.def.leave(x); x.el.remove() } pop(t) } }) }
function finishWorkout(quiet) {
  const L = S.live; if (!L) return;
  const names = [...new Set(L.q.map(it => it.ex).concat(Object.keys(L.base || {})))].filter(ex => liveSets(ex).length);
  const end = Date.now(), dur = Math.round((end - L.start) / 1000);
  const got = {}, x0 = totalXP(), r = rById(L.rid); names.forEach(ex => got[ex] = liveSets(ex));
  S.live = null; if (rest) { clearInterval(rest.t); rest = null }
  if (!names.length) { save(); if (!quiet) { leaveWorkout(); toast("Nothing logged, so nothing saved") } return }
  const ses = { id: uid(), k: dkey(new Date(L.start)), start: L.start, end, dur, name: L.name, rid: L.rid, ex: names, sets: names.reduce((a, ex) => a + (isTimed(exOf(ex)) ? got[ex].length : work(got[ex]).length), 0) };
  if (r && r.plan && r.day) Object.assign(ses, { plan: r.plan, day: r.day, items: L.q.filter(it => !it.add).map(it => { const o = { ex: it.ex };["sets", "reps", "min"].forEach(k => { if (+it[k]) o[k] = +it[k] }); return o }) }); // what was planned, so editing the routine later doesn't change this day
  S.sessions.push(ses); save(); haptic(30);
  if (quiet) return;
  const p = activePlan(), dn = p && ses.plan === p.id ? planDone(p, monday(ses.k)).done[ses.day - 1] : null;
  const prs = names.map(ex => got[ex].map(prOf).filter(Boolean).pop()).filter(Boolean), vol = names.reduce((a, ex) => a + (isTimed(exOf(ex)) ? 0 : work(got[ex]).reduce((t, x) => t + (+x.kg || 0) * (+x.reps || 0), 0)), 0);
  const items = L.rid ? null : names.map(ex => { const e = exOf(ex), ss = got[ex]; if (isTimed(e)) return { ex, min: ss.reduce((a, x) => a + (+x.min || 0), 0) }; const t = topSet(ss, false); return { ex, sets: work(ss).length || ss.length, reps: +t.reps || 10, kg: +t.kg || 0 } });
  push(FinishScreen({ ses, x0, day: ses.plan ? ses.day - 1 : null, counted: p ? !!(dn && dn.k === ses.k) : true, prs, vol, items }));
  setTimeout(() => Object.values(stacks).forEach(st => { for (let i = st.list.length - 1; i > 0; i--) if (st.list[i].def.session || (st === stacks[tab] && i < st.list.length - 1)) { const x = st.list.splice(i, 1)[0]; x.def.leave && x.def.leave(x); x.el.remove() } }), 320); // clear the workout from under it
}

// ---------------------------------------------------------------- Progress (v4): charts, streak, records. Plain SVG, offline.
const e1rm = x => { const kg = +x.kg || 0, r = +x.reps || 0; return !kg || !r ? 0 : r <= 1 ? kg : kg * (1 + Math.min(r, 30) / 30) }; // Epley
const r1 = n => Math.round(n * 10) / 10;
const kgs = n => Math.round(n).toLocaleString("en") + " " + unit(); // n already in the display unit
function exSeries(name) { // one point per session, oldest → newest
  const timed = isTimed(exOf(name));
  return exHist(name).slice().reverse().map(({ k, en }) => {
    if (timed) return { k, min: en.sets.reduce((a, x) => a + (+x.min || 0), 0) };
    const ws = work(en.sets).length ? work(en.sets) : en.sets, t = topSet(en.sets, false);
    const f = uf(); // chart values in the display unit
    return { k, kg: (+t.kg || 0) * f, reps: +t.reps || 0, top: t, vol: ws.reduce((a, x) => a + (+x.kg || 0) * (+x.reps || 0), 0) * f, e1: Math.max(0, ...ws.map(e1rm)) * f, treps: ws.reduce((a, x) => a + (+x.reps || 0), 0) };
  });
}
function metricsFor(name, pts) {
  if (isTimed(exOf(name))) return [["min", "Minutes", v => fmt(v) + " min"]];
  if (pts.some(p => p.kg)) return [["kg", "Weight", v => fmt(r1(v)) + " " + unit()], ["vol", "Volume", kgs], ["e1", "Est. 1RM", v => fmt(r1(v)) + " " + unit()]];
  return [["reps", "Reps", v => fmt(v) + " reps"], ["treps", "Total reps", v => fmt(v) + " reps"]];
}
const monday = k => { const d = kdate(k); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return dkey(d) };
const addDays = (k, n) => { const d = kdate(k); d.setDate(d.getDate() + n); return dkey(d) };
const trainedDays = () => Object.keys(S.log).filter(k => (S.log[k] || []).some(en => en.sets.length));
function weeks(n) { // last n weeks, oldest → newest: {wk, vol, sets, days, g:{group:{vol, sets}}}
  const w0 = monday(today()), out = [];
  for (let i = n - 1; i >= 0; i--) out.push({ wk: addDays(w0, -7 * i), vol: 0, sets: 0, days: 0, g: {} });
  const idx = new Map(out.map((w, i) => [w.wk, i]));
  Object.keys(S.log).forEach(k => {
    const i = idx.get(monday(k)); if (i == null) return; const w = out[i]; let any = false;
    (S.log[k] || []).forEach(en => {
      if (!en.sets.length) return; any = true; const e = exOf(en.ex); if (e.kind !== "w") return;
      const ws = work(en.sets), v = ws.reduce((a, x) => a + (+x.kg || 0) * (+x.reps || 0), 0) * uf(), g = GROUP_OF[e.m[0]];
      w.vol += v; w.sets += ws.length;
      if (g && g !== "Cardio") { w.g[g] = w.g[g] || { vol: 0, sets: 0 }; w.g[g].vol += v; w.g[g].sets += ws.length }
    });
    if (any) w.days++;
  });
  return out;
}
function streakInfo() { // Apple-Fitness style: weeks in a row that met the training-days goal; this week counts once it's met
  const goal = S.goals.days, days = new Set(trainedDays()), w0 = monday(today());
  const count = wk => { let n = 0; for (let i = 0; i < 7; i++) if (days.has(addDays(wk, i))) n++; return n };
  const thisWeek = count(w0); let n = thisWeek >= goal ? 1 : 0, wk = addDays(w0, -7);
  while (count(wk) >= goal) { n++; wk = addDays(wk, -7) }
  return { n, thisWeek, goal, w0, days };
}
function niceMax(v) { if (v <= 0) return 1; const p = Math.pow(10, Math.floor(Math.log10(v))), f = v / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p }
const shortNum = v => v >= 10000 ? Math.round(v / 1000) + "k" : v >= 1000 ? r1(v / 1000) + "k" : fmt(r1(v));
const shortDate = k => kdate(k).toLocaleDateString(undefined, { day: "numeric", month: "short" });
function lineChart(pts, key, id) { // pts oldest → newest; x by date
  const W = 340, H = 170, L = 34, R = 10, T = 12, B = 24;
  const vals = pts.map(p => p[key]), hi0 = Math.max(...vals), lo0 = Math.min(...vals);
  let lo = Math.max(0, lo0 - (hi0 - lo0) * .25), hi = hi0 + (hi0 - lo0) * .15 || hi0 * 1.1 || 1; if (hi - lo < 1e-9) { lo = 0; hi = hi0 * 1.2 || 1 }
  const step = niceMax((hi - lo) / 3); lo = Math.floor(lo / step) * step; hi = Math.max(lo + step, Math.ceil(hi / step) * step);
  const t0 = kdate(pts[0].k).getTime(), t1 = kdate(pts[pts.length - 1].k).getTime(), span = t1 - t0 || 1;
  const X = p => pts.length === 1 ? (L + W - R) / 2 : L + (kdate(p.k).getTime() - t0) / span * (W - L - R), Y = v => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
  let grid = ""; for (let v = lo; v <= hi + 1e-9; v += step) grid += `<line x1="${L}" x2="${W - R}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" stroke="var(--line)"/><text x="${L - 6}" y="${(Y(v) + 4).toFixed(1)}" text-anchor="end">${shortNum(v)}</text>`;
  const d = pts.map((p, i) => (i ? "L" : "M") + X(p).toFixed(1) + " " + Y(p[key]).toFixed(1)).join("");
  const area = pts.length > 1 ? `<path d="${d}L${X(pts[pts.length - 1]).toFixed(1)} ${H - B}L${X(pts[0]).toFixed(1)} ${H - B}Z" fill="url(#g${id})"/>` : "";
  const dots = pts.map((p, i) => `<circle cx="${X(p).toFixed(1)}" cy="${Y(p[key]).toFixed(1)}" r="${i === pts.length - 1 ? 4.5 : 3}" fill="${i === pts.length - 1 ? "var(--fill)" : "var(--bg)"}" stroke="var(--fill)" stroke-width="2" data-pi="${i}"/>`).join("");
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Chart"><defs><linearGradient id="g${id}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="var(--fill)" stop-opacity=".28"/><stop offset="1" stop-color="var(--fill)" stop-opacity="0"/></linearGradient></defs>${grid}${area}<path d="${d}" fill="none" stroke="var(--fill)" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>${dots}<line class="cursor" x1="0" x2="0" y1="${T}" y2="${H - B}" stroke="var(--mu)" stroke-dasharray="3 3" style="display:none"/><text x="${L}" y="${H - 6}">${shortDate(pts[0].k)}</text>${pts.length > 1 ? `<text x="${W - R}" y="${H - 6}" text-anchor="end">${shortDate(pts[pts.length - 1].k)}</text>` : ""}</svg>`;
}
function barChart(vals, labels, fmtV) {
  const W = 340, H = 150, L = 34, R = 4, T = 10, B = 22, n = vals.length, hi = niceMax(Math.max(...vals, 1)), bw = (W - L - R) / n;
  const Y = v => T + (1 - v / hi) * (H - T - B);
  let g = ""; [0, hi / 2, hi].forEach(v => g += `<line x1="${L}" x2="${W - R}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" stroke="var(--line)"/><text x="${L - 6}" y="${(Y(v) + 4).toFixed(1)}" text-anchor="end">${shortNum(v)}</text>`);
  const bars = vals.map((v, i) => `<rect x="${(L + i * bw + bw * .18).toFixed(1)}" y="${Y(v).toFixed(1)}" width="${(bw * .64).toFixed(1)}" height="${Math.max(0, H - B - Y(v)).toFixed(1)}" rx="3" fill="${i === n - 1 ? "var(--fill)" : "var(--fill2)"}"><title>${esc(labels[i])}: ${esc(fmtV(v))}</title></rect>`).join("");
  const lab = labels.map((l, i) => i % 3 === (n - 1) % 3 ? `<text x="${(L + i * bw + bw / 2).toFixed(1)}" y="${H - 6}" text-anchor="middle">${esc(l)}</text>` : "").join("");
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Weekly volume chart">${g}${bars}${lab}</svg>`;
}
const miniBars = vals => { const hi = Math.max(...vals, 1); return `<svg class="minibars" viewBox="0 0 ${vals.length * 7} 24" width="${vals.length * 7}" height="24" aria-hidden="true">${vals.map((v, i) => `<rect x="${i * 7}" y="${(24 - Math.max(v ? 2 : 1, v / hi * 24)).toFixed(1)}" width="5" height="${Math.max(v ? 2 : 1, v / hi * 24).toFixed(1)}" rx="1.5" fill="${i === vals.length - 1 ? "var(--fill)" : v ? "var(--fill2)" : "var(--s2)"}"/>`).join("")}</svg>` };
function liftList() { // exercises with history, most recent first
  return [...lastIdx().entries()].sort((a, b) => b[1].k.localeCompare(a[1].k)).map(([name]) => name);
}
const ProgressScreen = {
  title: "Progress", render(s) {
    const lifts = liftList();
    if (!lifts.length) { s.body.innerHTML = `<h1 class="large">Lifts and volume</h1><div class="card empty"><b>Nothing to chart yet</b><p>Log a few workouts and your trends, streak and records show up here.</p><button class="btn" id="go">Log an exercise</button></div>`; s.body.querySelector("#go").onclick = () => openLibrary(); return }
    const st = streakInfo(), W = weeks(12), cur = W[W.length - 1], prev4 = W.slice(-5, -1), avg = prev4.reduce((a, w) => a + w.vol, 0) / 4;
    const dots = "MTWTFSS".split("").map((c, i) => { const k = addDays(st.w0, i); return `<span class="wd${st.days.has(k) ? " on" : ""}${k === today() ? " now" : ""}">${c}</span>` }).join("");
    const groups = Object.keys(MUSCLES).filter(g => g !== "Cardio").map(g => ({ g, vals: W.slice(-8).map(w => (w.g[g] || { vol: 0 }).vol), sets: W.slice(-8).map(w => (w.g[g] || { sets: 0 }).sets), now: cur.g[g] || { vol: 0, sets: 0 } }));
    s.body.innerHTML = `<h1 class="large">Lifts and volume</h1>
      <button class="streak" id="streak"><div class="big num">${st.n}<small> week${st.n === 1 ? "" : "s"} streak</small></div><div class="sub num">${st.thisWeek >= st.goal ? "This week's goal met" : `${st.thisWeek} of ${st.goal} training days this week`} · goal ${st.goal} a week</div><div class="wdays">${dots}</div></button>
      <div class="sec">Weekly volume<small class="num">${kgs(cur.vol)} this week</small></div>
      <div class="chartbox">${barChart(W.map(w => w.vol), W.map(w => shortDate(w.wk)), kgs)}<div class="cap num">Working sets, ${unit()} × reps. 4-week average ${kgs(avg)}.</div></div>
      <div class="sec">By muscle group<small>last 8 weeks</small></div>
      <div class="list">${groups.map(x => `<div class="row grow"><div class="main"><div class="nm">${x.g}</div><div class="meta num">This week ${x.now.sets} set${x.now.sets === 1 ? "" : "s"}${x.now.vol ? " · " + kgs(x.now.vol) : ""}</div></div>${miniBars(x.vals.some(Boolean) ? x.vals : x.sets)}</div>`).join("")}</div>
      <div class="list" style="margin-top:20px"><button class="row" id="recap"><div class="main"><div class="nm">Weekly recap</div><div class="meta">Every record, week by week</div></div>${I.chev}</button><button class="row" id="recs"><div class="main"><div class="nm">Records</div><div class="meta">Best sets, estimated 1RM, most improved</div></div>${I.chev}</button></div>
      <div class="sec">Your lifts<small class="num">${lifts.length}</small></div>
      <div class="list">${lifts.slice(0, 40).map(n => { const e = exOf(n), p = exSeries(n), m = metricsFor(n, p)[metricsFor(n, p).length - 1], key = m[0]; const vals = p.slice(-10).map(x => x[key]); return `<button class="row" data-prog="${esc(n)}">${thumbHTML(e)}<div class="main"><div class="nm">${esc(nick(n))}</div><div class="meta num">${m[1]} ${esc(m[2](p[p.length - 1][key]))} · ${p.length} session${p.length > 1 ? "s" : ""}</div></div>${vals.length >= 2 && vals.some(Boolean) ? sparkSVG(vals).replace('class="spark"', 'class="spark sm"') : ""}${I.chev}</button>` }).join("")}</div>`;
    s.body.querySelectorAll("[data-prog]").forEach(b => b.onclick = () => push(ExProgressScreen(b.dataset.prog)));
    s.body.querySelector("#recs").onclick = () => push(RecordsScreen()); s.body.querySelector("#recap").onclick = () => push(RecapScreen());
    s.body.querySelector("#streak").onclick = goalsSheet;
  }
};
function ExProgressScreen(name) {
  return {
    title: name, back: backLabel(), render(s) {
      const e = exOf(name), pts = exSeries(name), ms = metricsFor(name, pts);
      if (!pts.length) { s.body.innerHTML = `<h1 class="large">${esc(nick(name))}</h1><div class="card empty"><b>No sessions yet</b></div>`; return }
      if (!s.m || !ms.some(m => m[0] === s.m)) s.m = ms[ms.length - 1][0];
      const m = ms.find(x => x[0] === s.m), shown = pts.slice(-30);
      const best = !isTimed(e) && pts.some(p => p.kg) ? pts.reduce((b, p) => (+p.kg > +b.kg || (+p.kg === +b.kg && p.reps > b.reps)) ? p : b) : null;
      const be1 = best ? pts.reduce((b, p) => p.e1 > b.e1 ? p : b) : null;
      const first = shown[0][m[0]], lastV = shown[shown.length - 1][m[0]], ch = first ? (lastV / first - 1) * 100 : 0;
      s.body.innerHTML = `<h1 class="large">${esc(nick(name))}</h1>
        ${ms.length > 1 ? `<div class="seg" role="tablist">${ms.map(x => `<button role="tab" data-m="${x[0]}" class="${x[0] === s.m ? "on" : ""}" aria-selected="${x[0] === s.m}">${x[1]}</button>`).join("")}</div>` : ""}
        <div class="chead"><b class="num" id="cv">${esc(m[2](lastV))}</b><span class="mute num" id="cd">${esc(dayLabel(shown[shown.length - 1].k))}${shown.length > 1 && ch ? ` · <span class="${ch > 0 ? "up" : "down"}">${ch > 0 ? "+" : ""}${Math.round(ch)}%</span> over ${shown.length} sessions` : ""}</span></div>
        <div class="chartbox" id="cbox">${lineChart(shown, m[0], "x")}${s.m === "e1" ? '<div class="cap">Estimated 1-rep max per session (Epley: weight × (1 + reps ÷ 30)), from working sets.</div>' : s.m === "vol" ? '<div class="cap">Working sets, weight × reps per session.</div>' : s.m === "kg" ? '<div class="cap">Heaviest working set per session. Tap the chart for any point.</div>' : ""}</div>
        ${best ? `<div class="list"><div class="row hrow"><div class="main"><div class="nm">Best set</div></div><span class="rt num">${esc(setText(best.top, false))} · ${esc(shortDate(best.k))}</span></div><div class="row hrow"><div class="main"><div class="nm">Best est. 1RM</div></div><span class="rt num">${fmt(r1(be1.e1))} ${unit()} · ${esc(shortDate(be1.k))}</span></div><div class="row hrow"><div class="main"><div class="nm">Sessions</div></div><span class="rt num">${pts.length} since ${esc(shortDate(pts[0].k))}</span></div></div>` : ""}
        ${liftCoach(name)}
        <button class="btn ghost" id="openlog" style="margin-top:16px">Log ${esc(name)}</button>`;
      s.body.querySelectorAll(".seg [data-m]").forEach(b => b.onclick = () => { s.m = b.dataset.m; haptic(5); renderScreen(s) });
      s.body.querySelector("#openlog").onclick = () => openLogger(name);
      const svg = s.body.querySelector("svg.chart"), cur = svg.querySelector(".cursor");
      const pick = ev => { const r = svg.getBoundingClientRect(), x = (ev.clientX - r.left) / r.width * 340; let bi = 0, bd = 1e9; svg.querySelectorAll("[data-pi]").forEach(c => { const d = Math.abs(+c.getAttribute("cx") - x); if (d < bd) { bd = d; bi = +c.dataset.pi } });
        const c = svg.querySelector(`[data-pi="${bi}"]`), p = shown[bi]; cur.setAttribute("x1", c.getAttribute("cx")); cur.setAttribute("x2", c.getAttribute("cx")); cur.style.display = "";
        s.body.querySelector("#cv").textContent = m[2](p[m[0]]); s.body.querySelector("#cd").textContent = (p.top ? setText(p.top, false) + " · " : "") + dayLabel(p.k) };
      svg.addEventListener("pointerdown", pick); svg.addEventListener("pointermove", ev => { if (ev.buttons || ev.pointerType === "touch") pick(ev) });
    }
  };
}
function RecordsScreen() {
  return {
    title: "Records", back: backLabel(), render(s) {
      const cut = addDays(today(), -28), rows = [];
      liftList().forEach(n => { const e = exOf(n); if (isTimed(e)) return; const p = exSeries(n).filter(x => x.kg); if (!p.length) return;
        const best = p.reduce((b, x) => (x.kg > b.kg || (x.kg === b.kg && x.reps > b.reps)) ? x : b), be1 = p.reduce((b, x) => x.e1 > b.e1 ? x : b);
        const recent = p.filter(x => x.k >= cut), older = p.filter(x => x.k < cut);
        // vs the best before the window; with no older history, vs the first session in it (at least a week earlier)
        const base = older.length ? Math.max(...older.map(x => x.e1)) : recent.length >= 2 && daysAgo(recent[0].k) - daysAgo(recent[recent.length - 1].k) >= 7 ? recent[0].e1 : 0;
        const to = recent.length ? Math.max(...recent.map(x => x.e1)) : 0, gain = base && to ? to / base - 1 : null;
        rows.push({ n, best, be1, gain, from: base, to });
      });
      const imp = rows.filter(r => r.gain > 0.0001).sort((a, b) => b.gain - a.gain).slice(0, 5);
      const all = rows.slice().sort((a, b) => b.be1.e1 - a.be1.e1);
      s.body.innerHTML = `<h1 class="large">Records</h1>
        <div class="sec">Most improved<small>est. 1RM, last 4 weeks</small></div>
        ${imp.length ? `<div class="list">${imp.map(r => `<button class="row" data-prog="${esc(r.n)}"><div class="main"><div class="nm">${esc(nick(r.n))}</div><div class="meta num">${fmt(r1(r.from))} → ${fmt(r1(r.to))} ${unit()}</div></div><span class="gain num">+${Math.round(r.gain * 100)}%</span>${I.chev}</button>`).join("")}</div>` : `<p class="sub" style="margin:0 4px">Log the same lifts across a few weeks to see what's improving.</p>`}
        <div class="sec">Best lifts<small class="num">${all.length}</small></div>
        ${all.length ? `<div class="list">${all.map(r => `<button class="row" data-prog="${esc(r.n)}"><div class="main"><div class="nm">${esc(nick(r.n))}</div><div class="meta num">Best ${esc(setText(r.best.top, false))} · ${esc(shortDate(r.best.k))}</div></div><span class="rt num"><b>${fmt(Math.round(r.be1.e1))} ${unit()}</b><small>est. 1RM</small></span>${I.chev}</button>`).join("")}</div>` : `<p class="sub" style="margin:0 4px">Weighted lifts show up here once logged.</p>`}`;
      s.body.querySelectorAll("[data-prog]").forEach(b => b.onclick = () => push(ExProgressScreen(b.dataset.prog)));
    }
  };
}

// ---------------------------------------------------------------- Plates & units (v4)
const PLATES = { kg: [25, 20, 15, 10, 5, 2.5, 1.25], lb: [45, 35, 25, 10, 5, 2.5] };
const BARS = { kg: [20, 15, 10], lb: [45, 35, 25, 15] };
const PLATE_COL = { 25: "#e5383b", 20: "#2f6fe4", 15: "#f2c230", 10: "#3aa655", 5: "#e8e8ea", 2.5: "#c93a3a", 1.25: "#9a9aa2", 45: "#2f6fe4", 35: "#f2c230" };
function platesFor(total, bar, u) { // greedy, per side, in the display unit
  let side = (total - bar) / 2; const out = [];
  if (side < -1e-9) return { out, load: bar, under: true };
  PLATES[u].forEach(p => { while (side >= p - 1e-9) { out.push(p); side -= p } });
  return { out, load: bar + 2 * out.reduce((a, b) => a + b, 0) };
}
function barOf() { UI.bar = UI.bar || {}; const u = unit(); return UI.bar[u] || BARS[u][0] }
function plateSheet(kg, onUse) {
  const u = unit(); let target = Math.max(0, toU(kg || (u === "lb" ? 135 / LB : 60)));
  openSheet(`<h3>Plate calculator</h3>
    <div class="stp"><div class="lab">Target</div><div class="ctl"><button class="pm" data-d="${-wStep()}" aria-label="Less">${I.minus}</button><div style="flex:1;min-width:0"><input class="num" id="ptg" inputmode="decimal" value="${fmt(target)}" aria-label="Target weight"><div class="unit">${u} total</div></div><button class="pm" data-d="${wStep()}" aria-label="More">${I.plus}</button></div></div>
    <div class="count">Bar</div><div class="chips" style="padding:0">${BARS[u].map(b => `<button class="chip" data-bar="${b}">${b} ${u}</button>`).join("")}</div>
    <div id="pout"></div>${onUse ? '<button class="btn" id="puse"></button>' : ""}`, sh => {
    const inp = sh.querySelector("#ptg");
    const paint = () => {
      const bar = barOf(), r = platesFor(target, bar, u);
      sh.querySelectorAll("[data-bar]").forEach(b => b.classList.toggle("on", +b.dataset.bar === bar));
      const groups = []; r.out.forEach(p => { const g = groups.find(x => x.p === p); g ? g.n++ : groups.push({ p, n: 1 }) });
      const maxP = PLATES[u][0];
      sh.querySelector("#pout").innerHTML = `<div class="platevis" aria-hidden="true"><i class="sleeve"></i>${r.out.map(p => `<i class="plate" style="height:${Math.round(34 + 76 * Math.sqrt(p / maxP))}px;background:${PLATE_COL[p] || "#888"};${p <= 5 ? "width:12px" : ""}"></i>`).join("")}<i class="collar"></i></div>
        <p class="pline num">${r.under ? `Less than the ${bar} ${u} bar` : r.out.length ? `Each side: <b>${groups.map(g => (g.n > 1 ? g.n + " × " : "") + fmt(g.p)).join(" + ")}</b>` : "Just the bar"}</p>
        ${!r.under && Math.abs(r.load - target) > 1e-6 ? `<p class="sub" style="margin:0 4px">Closest you can load: ${fmt(r.load)} ${u}</p>` : ""}`;
      const ub = sh.querySelector("#puse"); if (ub) ub.textContent = `Use ${fmt(r.under ? target : r.load)} ${u}`;
    };
    sh.querySelectorAll(".pm").forEach(b => b.onclick = () => { target = Math.max(0, Math.round((target + +b.dataset.d) * 100) / 100); inp.value = fmt(target); haptic(5); paint() });
    inp.oninput = () => { const n = parseFloat(inp.value.replace(",", ".")); if (!isNaN(n)) { target = Math.max(0, n); paint() } };
    inp.onfocus = () => setTimeout(() => inp.select(), 0);
    sh.querySelectorAll("[data-bar]").forEach(b => b.onclick = () => { UI.bar = UI.bar || {}; UI.bar[u] = +b.dataset.bar; saveUI(); haptic(5); paint() });
    const ub = sh.querySelector("#puse"); if (ub) ub.onclick = () => { const r = platesFor(target, barOf(), u); closeSheet(); onUse(fromU(r.under ? target : r.load)) };
    paint();
  });
}
function unitSheet() {
  openSheet(`<h3>Units</h3><div class="list">${[["kg", "Kilograms (kg)"], ["lb", "Pounds (lb)"]].map(([k, l]) => `<button class="opt" data-u="${k}">${l}${unit() === k ? I.check : ""}</button>`).join("")}</div><p class="sub" style="margin:10px 4px 0">Your log is kept in kilograms either way, so switching back and forth never changes it.</p>`, sh => {
    sh.querySelectorAll("[data-u]").forEach(b => b.onclick = () => { S.unit = b.dataset.u; closeSheet(); Object.values(stacks).forEach(st => st.list.forEach(x => { if (x.dock) x.built = false; x.ex = null })); save(); toast(`Showing ${b.dataset.u === "lb" ? "pounds" : "kilograms"}`) });
  });
}

// ---------------------------------------------------------------- boot
async function boot() {
  if (/[?&]sim=1/.test(location.search)) document.documentElement.classList.add("sim");
  applyTheme(); matchMedia("(prefers-color-scheme: light)").addEventListener("change", applyTheme);
  try { CAT = (await (await fetch("data/ex.json")).json()).map(exRec) } catch (e) { CAT = [] }
  rebuildIndex(); renameOld();
  document.body.append(hap, scrim, sheet, toastEl);
  const tb = document.createElement("nav"); tb.className = "tabbar"; tb.setAttribute("aria-label", "Main");
  tb.innerHTML = `<div class="in">${TABS.map(([k, l]) => `<button data-t="${k}" aria-label="${l}">${G[k]}<span>${l}</span></button>`).join("")}</div>`;
  shell.appendChild(tb);
  tb.querySelectorAll("button").forEach(b => b.onclick = () => { haptic(4); switchTab(b.dataset.t) });
  const defs = { path: PathScreen, progress: ProgressHome, coach: CoachScreen, you: YouScreen };
  Object.entries(defs).forEach(([k, def]) => { const el = document.createElement("section"); el.className = "stack"; root.appendChild(el); stacks[k] = { el, list: [] }; const s = makeScreen(def); stacks[k].list.push(s); el.appendChild(s.el) });
  tab = "";
  initSync();
  switchTab("path"); // the first thing you see: today, on the path
  if (loadNote) setTimeout(() => toast(loadNote), 400);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { if (rest) tickRest(); if (lastDay !== today()) { lastDay = today(); pathS().recenter = true; dirty() } } });
  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    const had = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register("sw.js").catch(() => { });
    navigator.serviceWorker.ready.then(r => setTimeout(() => r.active && r.active.postMessage("warm-thumbs"), 3000)).catch(() => { });
    // a new version took over: reload quietly, but never in the middle of logging
    // otherwise wait until the app is in the background with no workout running (everything is saved, so a reload loses nothing)
    navigator.serviceWorker.addEventListener("controllerchange", () => { if (!had) return; if (!rest && !S.live && !sheet.classList.contains("on") && Object.values(stacks).every(st => st.list.length === 1)) location.reload(); else updateWaiting = true });
    document.addEventListener("visibilitychange", () => { if (document.hidden && updateWaiting && !S.live) location.reload() });
  }
}
let lastDay = today(), updateWaiting = false;
boot();
