"use strict";
/* Lift Log coach (v5): turns the log into trends, PRs, plateaus, next-set targets, routine nudges, levels and a projection.
   Everything is computed from S.log / S.sessions / S.routines on the fly. The only thing it stores is S.physique (the goal, optional)
   and UI.coachOff (suggestions put away). Loaded before app.js, so nothing here may touch app.js names at load time. */

const LIFT_DAY_GAP = 10;      // no direct sets for this many days = untrained
const QUIET_DAYS = 5;         // no training at all for this many days = gone quiet
const UP_AT = .02, DOWN_AT = -.03; // 4-week change that counts as improving / declining
const LEVEL_STEP = Math.log(1.025); // one level = 2.5% stronger than your first weeks
const ORDER = { untrained: 0, declining: 1, flat: 2, new: 3, improving: 4 };
let COACH = null;

// ---------------------------------------------------------------- engine
const dayDiff = (a, b) => Math.round((kdate(a) - kdate(b)) / 864e5);
function coach() {
  if (COACH && COACH.day === today() && COACH.log === S.log) return COACH;
  const C = { day: today(), log: S.log, lifts: new Map(), pr: new Map(), prs: [], days: [], direct: {}, any: {}, cache: new Map() };
  const raw = new Map();
  Object.keys(S.log).sort().forEach(k => {
    if (k > C.day) return;
    let trained = false;
    (S.log[k] || []).forEach(en => {
      if (!en || !en.sets || !en.sets.length) return; trained = true;
      const e = exOf(en.ex); if (e.kind !== "w" || (e.unknown && en.sets[0].min != null)) return;
      e.m.forEach(m => { C.direct[m] = k; C.any[m] = k }); e.sec.forEach(m => C.any[m] = k);
      const ws = work(en.sets); if (!ws.length) return;
      let L = raw.get(en.ex); if (!L) raw.set(en.ex, L = { name: en.ex, e, days: [] });
      const d = L.days[L.days.length - 1];
      if (d && d.k === k) d.sets.push(...ws); else L.days.push({ k, sets: ws.slice() });
    });
    if (trained) C.days.push(k);
  });
  raw.forEach(L => {
    const loaded = L.days.filter(d => d.sets.some(x => +x.kg > 0)).length;
    L.mode = loaded * 2 >= L.days.length ? "kg" : "reps"; // bodyweight lifts are scored on reps
    const score = x => L.mode === "kg" ? e1rm(x) : +x.reps || 0;
    L.ses = []; let best = 0;
    L.days.forEach(d => {
      const before = best; let hit = null;
      d.sets.forEach(x => { const v = score(x); if (before > 0 && v > best * 1.0005) { hit = { x, v, prev: before, k: d.k, name: L.name, mode: L.mode }; C.pr.set(x, hit) } if (v > best) best = v });
      if (hit) C.prs.push(hit);
      const top = topSet(d.sets, false), sc = Math.max(...d.sets.map(score));
      if (sc > 0) L.ses.push({ k: d.k, sets: d.sets, top, kg: +top.kg || 0, score: sc });
    });
    L.best = best; if (L.ses.length) C.lifts.set(L.name, L);
  });
  C.last = C.days[C.days.length - 1] || null; C.first = C.days[0] || null;
  return COACH = C;
}
const prOf = x => coach().pr.get(x) || null;
// PRs between two day keys, newest first, best one per lift per day
const prsBetween = (a, b) => coach().prs.filter(p => p.k >= a && p.k <= b).sort((x, y) => y.k.localeCompare(x.k) || y.v / y.prev - x.v / x.prev);
const prText = p => p.mode === "kg" ? `+${fmt(r1(toU(p.v) - toU(p.prev)))} ${unit()} est. 1RM` : `+${p.v - p.prev} rep${p.v - p.prev === 1 ? "" : "s"}`;

// Bodyweight lifts count as Epley at a constant load: one more rep is about 3%, not a tenth.
const idxScore = (L, s) => L.mode === "kg" ? s.score : 1 + Math.min(s.score, 30) / 30;
// Strength index of a set of lifts, one point per 7-day bucket ending on endKey (oldest → newest, starts at 1).
// Lifts have different absolute loads, so what's averaged is each lift's relative change. A lift counts until it's been out for
// 6 weeks, and a bucket looks at the best of itself and the one before, so one light week or deload doesn't read as decline.
function strengthIndex(lifts, endKey) {
  const at = lifts.map(L => { const m = new Map(); L.ses.forEach(s => { const b = Math.floor(dayDiff(endKey, s.k) / 7); if (b >= 0) m.set(b, Math.max(m.get(b) || 0, idxScore(L, s))) }); return { m, prev: 0, seen: 1e9, n: 0 } });
  const maxB = Math.max(-1, ...at.map(x => Math.max(-1, ...x.m.keys()))), out = []; let log = 0;
  for (let b = maxB; b >= 0; b--) {
    let num = 0, den = 0;
    at.forEach(x => {
      const now = Math.max(x.m.get(b) || 0, x.m.get(b + 1) || 0) || x.prev;
      if (x.prev && x.seen - b <= 6) { const w = Math.min(x.n, 12); num += w * Math.log(Math.max(.6, Math.min(1.6, now / x.prev))); den += w }
      if (x.m.has(b)) { x.seen = b; x.n++ } // after use: weights come from earlier weeks only, so training more this week can't lower a level
      x.prev = now;
    });
    log += den ? num / den : 0;
    out.push({ k: addDays(endKey, -7 * b), v: Math.exp(log) });
  }
  return out;
}
function liftsFor(ms) { // the lifts that speak for these muscles: main muscle first, then any direct work, then indirect
  const all = [...coach().lifts.values()], pick = f => all.filter(f);
  for (const f of [L => ms.includes(L.e.m[0]), L => L.e.m.some(m => ms.includes(m)), L => L.e.sec.some(m => ms.includes(m))]) { const r = pick(f); if (r.length) return r }
  return [];
}
function trendOf(lifts) { // {st, pct, wks, flat, pts}
  const pts = strengthIndex(lifts, today()), n = pts.length;
  const enough = lifts.some(L => L.ses.length > 1 && dayDiff(L.ses[L.ses.length - 1].k, L.ses[0].k) >= 10);
  if (!enough || n < 3) return { st: "new", pct: 0, wks: Math.max(0, n - 1), flat: 0, pts };
  const wks = Math.min(4, n - 1), now = pts[n - 1].v, pct = now / pts[n - 1 - wks].v - 1;
  let hi = 0, at = 0; pts.forEach((p, i) => { if (p.v > hi * 1.005) { hi = p.v; at = i } });
  return { st: pct >= UP_AT ? "improving" : pct <= DOWN_AT ? "declining" : "flat", pct, wks, flat: n - 1 - at, pts };
}
function areaStatus(key) { // key: a muscle ("Lats") or a group ("Back")
  const C = coach(); if (C.cache.has(key)) return C.cache.get(key);
  const ms = MUSCLES[key] || [key], lifts = MUSCLES[key] ? groupLifts(key) : liftsFor(ms), t = trendOf(lifts);
  const newest = o => ms.map(m => o[m]).filter(Boolean).sort().pop() || null;
  const last = newest(C.direct), any = newest(C.any), gap = last ? daysAgo(last) : null;
  if (gap == null || gap >= LIFT_DAY_GAP) t.st = "untrained";
  const label = t.st === "untrained" ? (gap != null ? `Untrained ${gap} days` : any && daysAgo(any) < LIFT_DAY_GAP ? "Indirect work only" : "Never trained")
    : t.st === "new" ? "Building baseline" : t.st === "flat" ? (t.flat >= 2 ? `Flat ${t.flat} weeks` : "Flat") : t.st[0].toUpperCase() + t.st.slice(1);
  const r = Object.assign(t, { key, last, gap, lifts, label, level: levelOf(lifts) });
  C.cache.set(key, r); return r;
}
function groupLifts(g) { const all = [...coach().lifts.values()], own = all.filter(L => GROUP_OF[L.e.m[0]] === g); return own.length ? own : liftsFor(MUSCLES[g]) }
const pctText = v => { const n = Math.round(v * 100); return (n > 0 ? "+" : n < 0 ? "−" : "") + Math.abs(n) + "%" };
// Levels use fixed Monday weeks and the best index so far, so a level is never taken away.
function levelOf(lifts) {
  const pts = strengthIndex(lifts, addDays(monday(today()), 6)), peak = Math.max(1, ...pts.map(p => p.v));
  const x = 1 + Math.log(peak) / LEVEL_STEP + 1e-9, n = Math.floor(x);
  return { x, n, to: x - n, on: lifts.length > 0 };
}
const GROUPS6 = () => Object.keys(MUSCLES).filter(g => g !== "Cardio");
const overall = () => { const C = coach(); if (!C.cache.has("*")) C.cache.set("*", trendOf([...C.lifts.values()])); return C.cache.get("*") };

function span7(from) { // totals for the 7 days ending `from` days ago
  const a = addDays(today(), -from - 6), b = addDays(today(), -from); let sets = 0, vol = 0, days = 0;
  coach().days.forEach(k => { if (k >= a && k <= b) { days++; (S.log[k] || []).forEach(en => { if (exOf(en.ex).kind !== "w") return; const ws = work(en.sets); sets += ws.length; vol += ws.reduce((t, x) => t + (+x.kg || 0) * (+x.reps || 0), 0) }) } });
  return { a, b, sets, vol, days, prs: prsBetween(a, b) };
}

// ---------------------------------------------------------------- plateaus and the next set
function stallOf(ses) { // not a new best in the last 3+ sessions
  const n = ses.length; if (n < 4) return null;
  const best = Math.max(...ses.map(s => s.score)), before = Math.max(...ses.slice(0, -3).map(s => s.score)), last3 = Math.max(...ses.slice(-3).map(s => s.score));
  if (last3 > before * 1.005) return null;
  const at = ses.findIndex(s => s.score >= best * .995);
  return { n: n - 1 - at, since: ses[at].k, slipping: ses[n - 1].score < before * .95 };
}
function repRange(e, it, ses) { // the routine's range if there is one, otherwise what this person actually does
  const P = !it && activePlan(); if (P) it = P.days.flatMap((d, i) => dayOf(P, i).items).find(i => i.ex === e.name && +i.reps);
  if (!it) for (const r of S.routines) { const x = r.items.find(i => i.ex === e.name && +i.reps); if (x) { it = x; break } }
  if (it && +it.reps) return [+it.reps, Math.max(+it.reps, +it.repsMax || 0), 1];
  const r = ses.slice(-3).map(s => +s.top.reps || 0).sort((a, b) => a - b), mid = r[r.length >> 1] || 10;
  const [lo, hi] = e.iso ? [10, 15] : [6, 10];
  return mid < lo ? [mid, mid + 3] : mid > hi ? [mid - 2, mid + 2] : [lo, hi];
}
function stepOf(e) { // dumbbell racks often go up in 2 kg: use that when this person's own dumbbell weights do
  if (e.eq !== "dumbbell" || S.unit === "lb") return wStep();
  const C = coach(); if (!C.cache.has("db")) { const w = [...C.lifts.values()].filter(L => L.e.eq === "dumbbell").flatMap(L => L.ses.map(s => s.kg)).filter(Boolean); C.cache.set("db", w.some(x => x % 2.5) && w.every(x => x % 2 === 0) ? 2 : 2.5) }
  return C.cache.get("db");
}
function stepFrom(kg, dir, e) { // one loadable step up or down, in the unit on screen
  const big = dir > 0 && e.eq === "barbell" && GROUP_OF[e.m[0]] === "Legs" && kg >= 60 ? 2 : 1, st = stepOf(e), u = toU(kg) / st;
  return Math.max(0, fromU((dir > 0 ? Math.floor(u + 1e-6) + big : Math.ceil(u - 1e-6) - 1) * st));
}
const lighter = (kg, e) => { const st = stepOf(e); return fromU(Math.floor(toU(kg) * .9 / st + 1e-9) * st) };
function nextMove(name, it, incl) { // what to aim for next, from sessions before today (incl: today counts too, for "next time"): {kind, kg, reps, lo, hi, title, why, stall}
  const L = coach().lifts.get(name); if (!L) return null;
  const ses = L.ses.filter(s => incl || s.k < today()); if (!ses.length) return null;
  const last = ses[ses.length - 1], [lo, hi, fixed] = repRange(L.e, it, ses), st = stallOf(ses), kg = last.kg, body = L.mode === "reps" || !kg;
  const topSets = last.sets.filter(x => (+x.kg || 0) === kg), low = Math.min(...topSets.map(x => +x.reps || 0)), hit = low >= hi, off = daysAgo(last.k);
  const mk = (kind, w, reps, why) => ({ kind, kg: w, reps, lo, hi, why, stall: st, last, topSets, body, sets: last.sets.length });
  const first = +topSets[0].reps || 0, up1 = () => Math.min(Math.max(hi, first), first + 1); // set 1 aims to beat last time's set 1
  if (body) return st ? mk("stall", kg, first + 1, `No new best in ${st.n} sessions. Add one rep, or one extra set.`) : mk("rep", kg, first + 1, "One more rep than last time.");
  if (off >= 21) return mk("back", lighter(kg, L.e), lo, `${agoLong(last.k).replace(/^./, c => c.toUpperCase())} since this lift. Start about 10% lighter.`);
  if (st) {
    const w = ses.slice(-5), peak = Math.max(...w.map(s => s.kg)), eased = w.some((s, i) => i && s.kg <= Math.max(...w.slice(0, i).map(p => p.kg)) * .93);
    if (kg <= peak * .93) return mk("rebuild", peak, lo, "Lighter session done. Go back to your top weight, fresh.");
    if (hit) return mk("weight", stepFrom(kg, 1, L.e), lo, `Stalled ${st.n} sessions, but you hit ${hi} reps. Add weight.`);
    if ((st.n >= 4 || st.slipping) && !eased) return mk("deload", lighter(kg, L.e), hi, `Stalled ${st.n} sessions. Go 10% lighter once, then build back.`);
    return mk("stall", kg, up1(), `No new best in ${st.n} sessions. Same weight, win one more rep.`);
  }
  if (hit) return mk("weight", stepFrom(kg, 1, L.e), lo, `You hit ${low} reps on every top set. Add weight.`);
  if (fixed && first < lo - 1) { // the plan asks for more reps than last time's weight allowed: a slightly lighter weight that fits, if there is one
    const u = stepOf(L.e), w = fromU(Math.floor(toU(last.score / (1 + lo / 30)) / u + 1e-6) * u);
    if (w < kg - .01 && w >= kg * .75) { const did = Math.max(0, ...last.sets.filter(x => Math.abs((+x.kg || 0) - w) < .01).map(x => +x.reps || 0)); return mk("fit", w, Math.max(lo, Math.min(hi, did + 1)), `This plan works in ${lo}–${hi} reps. This weight fits that.`) }
    return mk("rep", kg, first + 1, `Same weight. Build up to ${lo} reps, then ${hi}.`);
  }
  return mk("rep", kg, up1(), first >= hi ? `Same weight. Get every set to ${hi}, then add weight.` : `Same weight, one more rep. Add weight at ${hi}.`);
}
function nextSet(e, it, todaySets, orElse) { // target for the set about to be done; null when there's nothing useful to say (orElse: what to use for a first-timer)
  const m = nextMove(e.name, it) || (orElse ? orElse(e, it) : null); if (!m) return null;
  const done = work(todaySets || []), n = done.length; if (n >= ((it && +it.sets) || Math.max(m.sets, 3))) return null;
  if (!n) return m;
  const x = done[n - 1], kg = +x.kg || 0, reps = +x.reps || 0;
  if (!m.body && kg && reps < m.lo) return Object.assign({}, m, { kind: "ease", kg: stepFrom(kg, -1, e), reps: m.lo, why: `Under ${m.lo} reps last set. Drop a step and keep them clean.` });
  if (!m.body && kg && reps >= m.hi + 2 && m.kind !== "deload") return Object.assign({}, m, { kind: "weight", kg: stepFrom(kg, 1, e), reps: m.lo, why: `${reps} reps is above your range. Go up a step.` });
  if (Math.abs(kg - m.kg) > .01) return Object.assign({}, m, { kind: "hold", kg, reps: Math.max(m.lo, Math.min(m.hi, reps)), why: "Match your last set." });
  const p = (m.kind === "rep" || m.kind === "stall") && m.topSets[n] ? +m.topSets[n].reps : 0;
  if (p) return Object.assign({}, m, { reps: m.body ? p + 1 : Math.min(Math.max(m.hi, p), p + 1), why: `Set ${n + 1} was ${p} reps last time.` });
  if (m.kind === "first" || reps < m.lo) return Object.assign({}, m, { kind: "hold", reps: Math.max(1, reps), why: "Match your last set." });
  return Object.assign({}, m, { reps: m.kind === "deload" ? m.hi : m.lo, why: m.kind === "deload" ? "Lighter today. Keep it easy." : `Same weight. Stay at ${m.lo} reps or more.` });
}
const aim = m => m.body && !m.kg ? `${m.reps} reps` : `${wt(m.kg)} × ${m.reps}`;
const MOVE_TITLE = { weight: "Add weight", rep: "Add a rep", stall: "Win one more rep", deload: "Go 10% lighter", rebuild: "Back to top weight", back: "Ease back in", ease: "Drop a step", hold: "Hold", fit: "Fit the rep range" };
function stalledLifts() { // current lifts only, worst first
  return [...coach().lifts.values()].map(L => ({ L, st: stallOf(L.ses) })).filter(x => x.st && daysAgo(x.L.ses[x.L.ses.length - 1].k) <= 21)
    .map(x => Object.assign(x, { mv: nextMove(x.L.name, null, !S.live) })).filter(x => x.mv).sort((a, b) => b.L.ses.length * b.st.n - a.L.ses.length * a.st.n);
}

// ---------------------------------------------------------------- suggestions: one action for the week, routine changes
const WATCH = [["Chest", ["Upper chest", "Mid chest", "Lower chest"]], ["Back", ["Lats", "Upper back"]], ["Quads", ["Quads"]], ["Hamstrings", ["Hamstrings"]], ["Side delts", ["Side delts"]],
  ["Triceps", ["Triceps"]], ["Biceps", ["Biceps"]], ["Calves", ["Calves"]], ["Abs", ["Abs"]], ["Rear delts", ["Rear delts"]]]; // what a balanced week should hit directly
function neglected() { // [{name, ms, gap}] longest gap first; only once there's enough history to judge
  const C = coach(); if (C.days.length < 4 || dayDiff(today(), C.first) < 13) return [];
  return WATCH.map(([name, ms]) => { const last = ms.map(m => C.direct[m]).filter(Boolean).sort().pop(); return { name, ms, gap: last ? daysAgo(last) : null } })
    .filter(x => x.gap == null || x.gap >= LIFT_DAY_GAP);
}
function pickExercise(ms, skip) { // their own lift for that muscle first, then a popular one on equipment they use
  const own = [...coach().lifts.values()].filter(L => ms.includes(L.e.m[0]) && !skip.has(L.name)).sort((a, b) => b.ses.length - a.ses.length)[0];
  if (own) return own.e;
  const eqs = new Set([...coach().lifts.values()].map(L => L.e.eq));
  return CAT_ALL.filter(e => e.kind === "w" && ms.includes(e.m[0]) && !skip.has(e.name) && (e.pop || e.lvl === "b"))
    .map(e => [(e.pop ? 4 : 0) + (eqs.has(e.eq) ? 2 : 0) + (canSuggest(e) ? 1 : 0), e]).sort((a, b) => b[0] - a[0] || a[1].name.localeCompare(b[1].name)).map(x => x[1])[0] || null;
}
const targetFor = e => ({ ex: e.name, sets: 3, reps: e.iso ? 10 : 6, repsMax: e.iso ? 15 : 10 });
function routineTurns() { // how often each routine was passed over since it was last done
  const rs = S.routines.filter(r => r.items.length), done = S.sessions.filter(x => rs.some(r => r.id === x.rid)).sort((a, b) => a.start - b.start);
  return rs.map(r => { const peers = r.plan ? rs.filter(x => x.plan === r.plan) : rs.filter(x => !x.plan), ids = new Set(peers.map(p => p.id)), mine = done.map(d => d.rid).lastIndexOf(r.id);
    const since = done.slice(mine + 1).filter(d => ids.has(d.rid)).length; return { r, last: mine >= 0 ? done[mine].k : null, skipped: mine >= 0 && peers.length > 1 ? Math.floor(since / (peers.length - 1)) : 0 } });
}
function nextRoutine() { // the one after the last one done, within the same plan
  const done = S.sessions.filter(x => rById(x.rid)).sort((a, b) => a.start - b.start).pop(), rs = S.routines.filter(r => r.items.length); if (!rs.length) return null;
  if (!done) return rs.find(r => r.plan) || rs[0];
  const cur = rById(done.rid), peers = rs.filter(r => (r.plan || "") === (cur.plan || "")); if (!peers.length) return rs[0];
  return peers[(peers.indexOf(cur) + 1) % peers.length];
}
const isOff = id => { const k = (UI.coachOff || {})[id]; return !!k && daysAgo(k) < 14 };
function putOff(id) { UI.coachOff = UI.coachOff || {}; UI.coachOff[id] = today(); saveUI(); dirty() }
function routineNudges() { // changes to the split, each one tap to accept and undoable; nothing already in a routine is touched
  const out = [], miss = neglected().filter(x => !isOff("mus:" + x.name)), rs = S.routines.filter(r => r.items.length);
  const P = activePlan(); if (P) { const has = new Set(P.days.flatMap((d, i) => dayOf(P, i).items).map(it => exOf(it.ex).m[0])); for (let i = miss.length - 1; i >= 0; i--) if (miss[i].ms.some(m => has.has(m))) miss.splice(i, 1) } // the plan already covers it
  const covers = ms => rs.find(r => r.items.some(it => { const e = exOf(it.ex); return e.m.length && ms.includes(e.m[0]) }));
  const gapText = x => x.gap == null ? "no direct sets logged yet" : `no direct sets in ${x.gap} days`;
  const loose = miss.filter(x => !covers(x.ms));
  if (loose.length >= 3 || (loose.length && !rs.length)) {
    const used = new Set(), items = loose.slice(0, 5).map(x => pickExercise(x.ms, used)).filter(Boolean).map(e => (used.add(e.name), targetFor(e)));
    const names = loose.slice(0, 5).map(x => x.name);
    if (items.length) out.push({ id: "mus:" + names[0], kind: "split", names, title: `Add a catch-up day: ${names.slice(0, 3).join(", ")}`, why: `${items.map(i => i.ex).join(", ")}. Your other routines stay as they are.`, cta: "Add routine",
      run: () => { const r = { id: uid(), name: "Catch-up day", items: items.map(i => ({ ...i })) }; S.routines.push(r); haptic(15); save(); toast("Catch-up day added", ["Undo", () => { S.routines = S.routines.filter(x => x !== r); save() }]) } });
  } else loose.forEach(x => {
    const gs = new Set(x.ms.map(m => GROUP_OF[m]));
    const r = rs.filter(r => r.items.length < 10).map(r => [r.items.filter(it => gs.has(GROUP_OF[exOf(it.ex).m[0]])).length * 10 - r.items.length, r]).sort((a, b) => b[0] - a[0]).map(y => y[1])[0]; if (!r) return;
    const e = pickExercise(x.ms, new Set(r.items.map(i => i.ex))); if (!e) return;
    out.push({ id: "mus:" + x.name, kind: "add", names: [x.name], rid: r.id, ex: e.name, title: `Add ${e.name} to ${r.name}`, why: `${x.name}: ${gapText(x)}. 3 sets at the end is enough to start.`, cta: "Add to routine",
      run: () => { const it = targetFor(e); r.items.push(it); haptic(15); save(); toast(`${e.name} added`, ["Undo", () => { const i = r.items.indexOf(it); if (i >= 0) r.items.splice(i, 1); save() }]) } });
  });
  // weak and under-trained: the muscle is trained, but on few sets and not moving
  if (!out.length && rs.length) for (const [name, ms] of WATCH) {
    const a = name in MUSCLES ? areaStatus(name) : areaStatus(ms[0]); if (!["flat", "declining"].includes(a.st) || a.flat < 3 || isOff("more:" + name)) continue;
    let sets = 0; coach().days.forEach(k => { if (daysAgo(k) < 28) (S.log[k] || []).forEach(en => { if (exOf(en.ex).m.some(m => ms.includes(m))) sets += work(en.sets).length }) });
    const r = covers(ms), it = r && r.items.find(i => ms.includes(exOf(i.ex).m[0]) && +i.sets); if (sets / 4 >= 9 || !it || +it.sets >= 5) continue;
    out.push({ id: "more:" + name, kind: "sets", names: [name], rid: r.id, ex: it.ex, title: `Add a set of ${it.ex}`, why: `${name}: ${a.label.toLowerCase()} on about ${Math.round(sets / 4)} sets a week. More sets is the usual fix.`, cta: "Add a set",
      run: () => { it.sets = +it.sets + 1; haptic(15); save(); toast(`${it.ex}: now ${it.sets} sets`, ["Undo", () => { it.sets--; save() }]) } });
    break;
  }
  return out;
}
function weekAction() { // the single most useful thing to do now
  const plan = planAction(); if (plan) return plan; // a weekly plan decides what's next
  const C = coach(), st = streakInfo(), gap = C.last ? daysAgo(C.last) : 0, nr = nextRoutine();
  const go = nr ? { cta: `Start ${nr.plan ? nr.name.split(" · ")[0] : nr.name}`, run: () => startWorkout(nr.id) } : { cta: "Log an exercise", run: () => switchTab("log", { keep: true }) };
  if (gap >= QUIET_DAYS) return { id: "quiet", title: `${gap} days off. One session restarts it.`, why: nr ? `${nr.name} is next. Your weights are saved, so just start.` : "Pick one lift you know and do three sets.", ...go };
  const left = st.goal - st.thisWeek, days = 7 - dayDiff(today(), st.w0) - (st.days.has(today()) ? 1 : 0);
  if (left > 0 && days > 0 && left >= days) return { id: "risk", title: left === 1 ? "One session saves your week" : `${left} sessions, ${days} days left`, why: `You're at ${st.thisWeek} of ${st.goal} training days${st.n ? ` and on a ${st.n}-week streak` : ""}.`, ...go };
  const skip = routineTurns().filter(x => x.skipped >= 2 && !isOff("skip:" + x.r.id)).sort((a, b) => b.skipped - a.skipped)[0];
  if (skip) return { id: "skip:" + skip.r.id, off: true, title: `Do ${skip.r.name} next`, why: `Skipped ${skip.skipped === 2 ? "twice" : skip.skipped + " times"}. Last done ${agoLong(skip.last)}.`, cta: "Start it now", run: () => startWorkout(skip.r.id) };
  const n = routineNudges()[0]; if (n) return Object.assign({ off: true }, n);
  const s = stalledLifts().find(x => !isOff("stall:" + x.L.name));
  if (s) return { id: "stall:" + s.L.name, off: true, title: `${s.L.name}: ${MOVE_TITLE[s.mv.kind].toLowerCase()}`, why: `${s.mv.why} Aim for ${aim(s.mv)}.`, cta: "Open lift", run: () => openLogger(s.L.name) };
  const slip = GROUPS6().map(areaStatus).filter(a => a.st === "declining" && !isOff("slip:" + a.key)).sort((a, b) => a.pct - b.pct)[0];
  if (slip) return { id: "slip:" + slip.key, off: true, title: `Put ${slip.key.toLowerCase()} first this week`, why: `Down ${Math.abs(Math.round(slip.pct * 100))}% over ${slip.wks} weeks. Train it first, while you're fresh.`, cta: `See ${slip.key.toLowerCase()}`, run: () => push(AreaScreen(slip.key)) };
  const ready = [...C.lifts.values()].filter(L => daysAgo(L.ses[L.ses.length - 1].k) <= 14).map(L => ({ L, m: nextMove(L.name, null, !S.live) })).filter(x => x.m && x.m.kind === "weight").sort((a, b) => b.L.ses.length - a.L.ses.length)[0];
  if (ready) return { id: "up", title: `${ready.L.name}: go to ${wt(ready.m.kg)}`, why: ready.m.why, cta: "Open lift", run: () => openLogger(ready.L.name) };
  return { id: "next", title: left > 0 ? `${left} more session${left === 1 ? "" : "s"} this week` : "Week done. Recover well.", why: left > 0 ? "Keep the rhythm and add a rep where you can." : `${st.thisWeek} training days, goal met. Extra sessions are a bonus.`, ...go };
}

// ---------------------------------------------------------------- goal and projection
const PHYSIQUES = [
  { id: "vtaper", name: "V-taper recomp", sub: "Lose belly fat, build shoulders, back and chest", g: ["Shoulders", "Back", "Chest"] },
  { id: "upper", name: "Bigger chest and arms", sub: "Chest and arms", g: ["Chest", "Arms"] },
  { id: "legs", name: "Stronger legs and core", sub: "Legs and core", g: ["Legs", "Core"] },
  { id: "all", name: "Balanced all over", sub: "All six muscle groups", g: ["Chest", "Back", "Shoulders", "Arms", "Core", "Legs"] }];
const GOAL_UP = [[3, "First step"], [6, "Clear change"], [10, "Big change"]];
const TAPER = .7, WEEKS_OUT = 13; // projections assume gains slow down
function goalState() {
  const p = S.physique, def = p && PHYSIQUES.find(x => x.id === p.id); if (!def) return null;
  const rows = def.g.map(g => { const a = areaStatus(g), from = (p.from || {})[g] || 1, got = Math.max(0, Math.min(1, (a.level.x - from) / p.up)); return { g, a, from, to: from + p.up, got } });
  const done = rows.reduce((t, r) => t + r.got, 0) / rows.length;
  // pace: levels gained per week over up to 8 weeks, slowed for taper
  const pace = rows.reduce((t, r) => { const q = r.a.pts, n = Math.min(8, q.length - 1); return t + (n >= 3 && r.got < 1 ? Math.max(0, Math.log(q[q.length - 1].v / q[q.length - 1 - n].v) / LEVEL_STEP / n) : 0) }, 0) / rows.length * TAPER;
  const wks = done >= 1 ? 0 : pace > .001 ? (1 - done) * p.up / pace : Infinity;
  return { p, def, rows, done, wks, eta: done >= 1 ? "Reached. Set the next one." : wks <= 52 ? `At this pace: ${kdate(addDays(today(), Math.round(wks * 7))).toLocaleDateString(undefined, { month: "long", year: "numeric" })}` : wks < Infinity ? "At this pace: over a year" : "No recent gains here to project from yet" };
}
function goalSheet() {
  let id = (S.physique || {}).id || "vtaper", up = (S.physique || {}).up || 6;
  openSheet(`<h3>What are you building?</h3><div class="count">Focus · choose 1</div><div class="list" role="radiogroup">${PHYSIQUES.map(p => `<button class="opt two" role="radio" data-p="${p.id}"><i class="radio"></i><span><b>${p.name}</b><small>${p.sub}</small></span></button>`).join("")}</div>
    <div class="count">How far · choose 1</div><div class="list" role="radiogroup">${GOAL_UP.map(([n, l]) => `<button class="opt two" role="radio" data-up="${n}"><i class="radio"></i><span><b>${l}</b><small class="num">Up ${n} levels, about ${Math.round((Math.exp(n * LEVEL_STEP) - 1) * 100)}% stronger</small></span></button>`).join("")}</div>
    <button class="btn" id="psave">${S.physique ? "Save goal" : "Set goal"}</button>${S.physique ? '<div class="list" style="margin-top:20px"><button class="opt red" id="pdel">Remove goal</button></div>' : ""}`, sh => {
    const paint = () => sh.querySelectorAll("[role=radio]").forEach(b => b.setAttribute("aria-checked", String(b.dataset.p ? b.dataset.p === id : +b.dataset.up === up)));
    paint();
    sh.querySelectorAll("[role=radio]").forEach(b => b.onclick = () => { if (b.dataset.p) id = b.dataset.p; else up = +b.dataset.up; haptic(5); paint() });
    sh.querySelector("#psave").onclick = () => {
      const old = S.physique, same = old && old.id === id, from = {}; PHYSIQUES.find(p => p.id === id).g.forEach(g => from[g] = same && old.from[g] || Math.round(areaStatus(g).level.x * 1000) / 1000);
      S.physique = { id, up, from, set: same ? old.set : today() }; closeSheet(); haptic(15); save(); toast("Goal set. Every PR moves the bar");
    };
    const d = sh.querySelector("#pdel"); if (d) d.onclick = () => { const was = S.physique; delete S.physique; closeSheet(); save(); toast("Goal removed", ["Undo", () => { S.physique = was; save() }]) };
  });
}
function projectLift(L) { // straight line through the last 8 weeks, slowed by TAPER, capped at +25%
  if (L.mode !== "kg") return null;
  const p = L.ses.filter(s => daysAgo(s.k) <= 56); if (p.length < 4 || dayDiff(p[p.length - 1].k, p[0].k) < 21 || daysAgo(p[p.length - 1].k) > 21) return null;
  const xs = p.map(s => -daysAgo(s.k) / 7), ys = p.map(s => s.score), mx = xs.reduce((a, b) => a + b) / xs.length, my = ys.reduce((a, b) => a + b) / ys.length;
  const slope = xs.reduce((a, x, i) => a + (x - mx) * (ys[i] - my), 0) / xs.reduce((a, x) => a + (x - mx) ** 2, 0);
  const now = Math.max(...ys.slice(-3)), to = now + Math.max(0, Math.min(now * .25, slope * WEEKS_OUT * TAPER));
  return { L, now, to, gain: to / now - 1 };
}
function projections() { return [...coach().lifts.values()].map(projectLift).filter(Boolean).sort((a, b) => b.L.ses.length * (b.L.e.iso ? 1 : 3) - a.L.ses.length * (a.L.e.iso ? 1 : 3)) }

// ---------------------------------------------------------------- drawing
const ST_COL = { improving: "var(--lime)", flat: "#8b909c", declining: "var(--warn)", untrained: "url(#hatch)", new: "#45454d" };
const HATCH = '<defs><pattern id="hatch" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="4" height="4" fill="#1b1b1e"/><rect width="1.5" height="4" fill="#ff9a3d"/></pattern></defs>';
const stDot = st => `<i class="sdot s-${st}"></i>`;
const pctHTML = a => a.st === "new" || a.st === "untrained" ? "" : `<span class="pc num s-${a.st}">${pctText(a.pct)}</span>`;
const sparkOf = a => { const v = a.pts.slice(-9).map(p => p.v); return v.length > 2 ? sparkSVG(v).replace('class="spark"', 'class="spark sm"').replace(/var\(--lime\)/g, a.st === "untrained" ? "#8b909c" : ST_COL[a.st] || "#8b909c") : "" };
const meter = (v, label) => `<div class="meter" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(v * 100)}" aria-label="${esc(label)}"><i style="width:${Math.max(v > 0 ? 3 : 0, Math.round(v * 1000) / 10)}%"></i></div>`;
function areaRow(a) { return `<button class="row arow" data-area="${esc(a.key)}">${stDot(a.st)}<div class="main"><div class="nm">${esc(a.key)}</div><div class="meta num">${esc(a.label)}${a.level.on && a.st !== "untrained" ? ` · Level ${a.level.n}` : ""}</div></div>${sparkOf(a)}${pctHTML(a)}${I.chev}</button>` }
function bindAreas(el) { el.querySelectorAll("[data-area]").forEach(b => b.onclick = () => push(AreaScreen(b.dataset.area))) }
function indexChart(pts, col) { // one line, baseline only, change from the first point labelled at the end
  const W = 340, H = 130, T = 22, B = 22, R = 44, v = pts.map(p => (p.v / pts[0].v - 1) * 100), lo = Math.min(0, ...v), hi = Math.max(1, ...v), n = pts.length;
  const X = i => 6 + i * (W - 6 - R) / Math.max(1, n - 1), Y = x => T + (1 - (x - lo) / (hi - lo)) * (H - T - B), d = v.map((x, i) => (i ? "L" : "M") + X(i).toFixed(1) + " " + Y(x).toFixed(1)).join("");
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Strength ${pctText(v[n - 1] / 100)} since ${esc(shortDate(pts[0].k))}"><line x1="6" x2="${W - R}" y1="${Y(0).toFixed(1)}" y2="${Y(0).toFixed(1)}" stroke="rgba(255,255,255,.16)"/><path d="${d}" fill="none" stroke="${col}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${X(n - 1).toFixed(1)}" cy="${Y(v[n - 1]).toFixed(1)}" r="4.5" fill="${col}"/><text class="end" x="${(X(n - 1) + 9).toFixed(1)}" y="${(Y(v[n - 1]) + 4).toFixed(1)}">${pctText(v[n - 1] / 100)}</text><text x="6" y="${H - 5}">${shortDate(pts[0].k)}</text><text x="${W - R}" y="${H - 5}" text-anchor="end">Today</text></svg>`;
}

// ---------------------------------------------------------------- Grow (home)
const prRow = p => `<button class="row" data-prog="${esc(p.name)}" style="--indent:14px"><div class="main"><div class="nm">${esc(nick(p.name))}</div><div class="meta num">${esc(setText(p.x, false))} · ${esc(dayLabel(p.k))}</div></div><span class="gain num">${esc(prText(p))}</span>${I.chev}</button>`;
function bindProg(el) { el.querySelectorAll("[data-prog]").forEach(b => b.onclick = () => push(ExProgressScreen(b.dataset.prog))) }
function verdict() { // {big, cls, line, more}
  const C = coach(), o = overall(), gap = daysAgo(C.last), areas = GROUPS6().map(areaStatus), up = areas.filter(a => a.st === "improving").length;
  const groups = `${up} of ${areas.length} muscle groups improving.`, over = `over ${o.wks} weeks`;
  if (o.st === "new") return { big: `${C.days.length} day${C.days.length === 1 ? "" : "s"}`, line: "logged. Building your baseline.", more: "Repeat the same lifts for two weeks and your trend shows here." };
  if (gap >= LIFT_DAY_GAP) return { big: `${gap} days`, line: "since you trained. Growth is on pause.", more: "Strength holds for a few weeks. It comes back fast." };
  if (o.st === "improving") return { big: pctText(o.pct), cls: "up", line: `Yes. You're stronger ${over}.`, more: groups };
  if (o.st === "declining") return { big: pctText(o.pct), cls: "warn", line: `Not right now. Strength slipped ${over}.`, more: groups };
  return { big: pctText(o.pct), line: `Holding steady ${over}.`, more: groups };
}
const GrowScreen = {
  title: "Am I growing?", short: "Grow", render(s) {
    const C = coach(), live = S.live ? `<button class="livebar" id="resume"><span class="pulse"></span><div class="main"><div class="nm">${esc(S.live.name)}</div><div class="meta">In progress · tap to resume</div></div><b class="clock num">${clockText(Date.now() - S.live.start)}</b>${I.chev}</button>` : "";
    const q = id => s.body.querySelector(id), bindTop = () => { if (q("#resume")) q("#resume").onclick = openWorkout; bindHint(s) };
    if (!C.days.length) {
      s.body.innerHTML = `${installHint()}<h1 class="large">Am I growing?</h1>${live}<div class="card empty"><b>Log your first workout to find out</b><p>Your strength trend, records and what to do next show up here, worked out from the sets you log.</p><button class="btn" id="go">Log an exercise</button></div>`;
      q("#go").onclick = () => switchTab("log", { keep: true }); bindTop(); return;
    }
    const v = verdict(), act = weekAction(), now = span7(0), prev = span7(7), st = streakInfo(), areas = GROUPS6().map(areaStatus), g = goalState(), proj = projections();
    const more = routineNudges().filter(n => n.id !== act.id).slice(0, 2), stalls = stalledLifts().filter(x => "stall:" + x.L.name !== act.id).slice(0, 3);
    const mover = GROUPS6().map(k => { const a = areaStatus(k), p = a.pts, n = p.length; return { k, d: n > 2 && a.st !== "new" ? p[n - 1].v / p[n - 2].v - 1 : 0 } }).filter(x => Math.round(x.d * 100) > 0).sort((a, b) => b.d - a.d)[0];
    const delta = (a, b, pct) => { if (!b && !a) return "–"; if (!b && pct) return "new"; const d = pct ? Math.round((a / b - 1) * 100) : a - b; return d ? `${d > 0 ? "+" : "−"}${Math.abs(d)}${pct ? "%" : ""}` : "same" };
    const stat = (val, lab, d) => `<div><b class="num">${val}</b><span>${lab}</span><small class="num">${d}</small></div>`;
    const dots = "MTWTFSS".split("").map((c, i) => { const k = addDays(st.w0, i); return `<span class="wd${st.days.has(k) ? " on" : ""}${k === today() ? " now" : ""}">${c}</span>` }).join("");
    const up = proj.filter(p => p.gain >= .01).slice(0, 3);
    const wins = [];
    if (now.prs.length) wins.push(`${now.prs.length} new record${now.prs.length === 1 ? "" : "s"}`);
    if (prev.vol && now.vol > prev.vol * 1.02) wins.push(`volume up ${Math.round((now.vol / prev.vol - 1) * 100)}%`);
    if (mover) wins.push(`${mover.k.toLowerCase()} up ${Math.round(mover.d * 100)}%`);
    if (st.n) wins.push(`${st.n}-week streak`);
    s.body.innerHTML = `${installHint()}<h1 class="large">Am I growing?</h1>
      <div class="verdict"><div class="big num ${v.cls || ""}">${v.big}</div><div class="vl">${esc(v.line)}</div><div class="sub num">${esc(v.more)}</div></div>
      ${live}
      <div class="card action" id="action"><div class="kick">${act.id === "plan" ? "Your plan" : "This week's move"}</div><div class="at">${esc(act.title)}</div><p>${esc(act.why)}</p><button class="btn${S.live ? " ghost" : ""}" id="actgo">${esc(act.cta)}</button>${act.off ? '<button class="link later" id="actoff">Not now</button>' : ""}</div>
      <div class="sec">Strength by muscle<small>4 weeks</small></div>
      <div class="list" id="areas">${areas.slice().sort((a, b) => (b.st === "improving") - (a.st === "improving") || b.pct - a.pct).map(areaRow).join("")}</div>
      ${neglected().length ? `<button class="link seeprog" id="seebody">See what you're neglecting ${I.chev}</button>` : ""}
      <button class="streak" id="streak"><div class="sec">This week<small class="num">${st.n}-week streak</small></div><div class="adh num"><b>${st.thisWeek} of ${st.goal}</b> training days</div><div class="wdays">${dots}</div></button>
      <div class="sec">Last 7 days<small>vs the 7 before</small></div>
      <div class="trio">${stat(now.sets, "Sets", delta(now.sets, prev.sets))}${stat(shortNum(now.vol * uf()), `Volume, ${unit()}`, delta(now.vol, prev.vol, 1))}${stat(now.prs.length, "Records", delta(now.prs.length, prev.prs.length))}</div>
      <div class="sec">Wins</div>${wins.length ? `<p class="winline num" id="wins">${esc(wins.join(" · ").replace(/^./, c => c.toUpperCase()))}</p>` : `<p class="sub" id="wins" style="margin:0">No records in the last 7 days yet. One extra rep on any lift counts.</p>`}
      <div class="list">${now.prs.slice(0, 3).map(prRow).join("")}<button class="row" id="recap" style="--indent:14px"><div class="main"><div class="nm">Weekly recap</div><div class="meta">Every record, week by week</div></div>${I.chev}</button></div>
      ${stalls.length ? `<div class="sec">Stalled lifts<small class="num">${stalls.length}</small></div><div class="list" id="stalls">${stalls.map(x => `<button class="row" data-prog="${esc(x.L.name)}" style="--indent:14px"><div class="main"><div class="nm">${esc(nick(x.L.name))}</div><div class="meta wrap num">No new best in ${x.st.n} sessions. ${esc(MOVE_TITLE[x.mv.kind])}: <span class="nw">${esc(aim(x.mv))}</span></div></div>${I.chev}</button>`).join("")}</div>` : ""}
      ${more.length ? `<div class="sec">Tune your routines</div><div class="list" id="tune">${more.map((n, i) => `<div class="row trow" style="--indent:14px"><div class="main"><div class="nm">${esc(n.title)}</div><div class="meta wrap num">${esc(n.why)}</div></div><button class="startpill quiet" data-tune="${i}" aria-label="${esc(n.title)}">Add</button></div>`).join("")}</div>` : ""}
      <div class="sec">Your goal${g ? '<button class="link" id="gedit">Edit</button>' : ""}</div>
      ${g ? `<div id="goalbox"><div class="ghead"><b>${esc(g.def.name)}</b><span class="num">${Math.round(g.done * 100)}%</span></div>${meter(g.done, "Goal progress")}<div class="sub num">${esc(g.eta)}</div><div class="glist">${g.rows.map(r => `<button class="grow2" data-area="${r.g}"><span>${r.g}</span>${meter(r.got, r.g)}<span class="num">Level ${r.a.level.n} of ${Math.floor(r.to + 1e-6)}</span></button>`).join("")}</div></div>`
        : `<div class="list"><button class="row" id="gset" style="--indent:14px"><div class="main"><div class="nm">Choose a physique goal</div><div class="meta wrap">Every record then moves a progress bar toward it</div></div>${I.chev}</button></div>`}
      ${recompHTML()}<div class="sec">In 3 months<small>${esc(shortDate(addDays(today(), 91)))}</small></div>
      <div id="proj">${recompProjection()}${up.length ? `<div class="list">${up.map(p => `<button class="row" data-prog="${esc(p.L.name)}" style="--indent:14px"><div class="main"><div class="nm">${esc(nick(p.L.name))}</div><div class="meta num">Est. 1RM ${wt(r1(p.now))} now</div></div><span class="rt num"><b>${fmt(Math.round(toU(p.to)))} ${unit()}</b><small>${pctText(p.gain)}</small></span>${I.chev}</button>`).join("")}</div><p class="cap">If you keep your current pace. Gains slow down, so this assumes 70% of it. An estimate, not a promise.</p>`
        : `<p class="sub" style="margin:0">${proj.length ? "At your current pace, about where you are now. Break one stall and this changes." : "Log a lift 4 times over 3 weeks and this shows where you're heading."}</p>`}</div>
      <div class="list" style="margin-top:24px"><button class="row" id="charts" style="--indent:14px"><div class="main"><div class="nm">Charts and lifts</div><div class="meta">Weekly volume, every lift, best sets</div></div>${I.chev}</button></div>
      <p class="foot">1RM is the most you could lift once, estimated from weight and reps.</p>`;
    bindTop(); bindRecomp(s.body); bindAreas(s.body); bindProg(s.body);
    q("#actgo").onclick = act.run; if (q("#actoff")) q("#actoff").onclick = () => { haptic(5); putOff(act.id); toast("Put away for two weeks", ["Undo", () => { delete UI.coachOff[act.id]; saveUI(); dirty() }]) };
    s.body.querySelectorAll("[data-tune]").forEach(b => b.onclick = () => more[+b.dataset.tune].run());
    q("#streak").onclick = goalsSheet; q("#recap").onclick = () => push(RecapScreen()); q("#charts").onclick = () => push(ChartsScreen());
    if (q("#seebody")) q("#seebody").onclick = () => { UI.bodyMode = "growth"; saveUI(); stacks.body.list[0].dirty = true; switchTab("body", { keep: true }) };
    if (q("#gset")) q("#gset").onclick = goalSheet; if (q("#gedit")) q("#gedit").onclick = goalSheet;
  }
};
const ChartsScreen = () => ({ title: "Progress", short: "Charts", back: backLabel(), render: ProgressScreen.render });

// ---------------------------------------------------------------- one muscle or group: trend, level, lifts
function areaPanel(key) { // shared by the group screen and the muscle screen
  const a = areaStatus(key); if (!a.lifts.length) return "";
  const pts = a.pts.slice(-13), show = pts.length > 2 && a.st !== "new", col = a.st === "untrained" ? "#8b909c" : ST_COL[a.st], lv = a.level;
  const lifts = a.lifts.slice().sort((x, y) => y.ses.length - x.ses.length).slice(0, 5);
  return `<div class="statline">${stDot(a.st)}<b>${esc(a.label)}</b>${a.st !== "new" && a.st !== "untrained" ? `<span class="mute num">${pctText(a.pct)} over ${a.wks} weeks</span>` : ""}</div>
    ${show ? `<div class="chartbox">${indexChart(pts, col)}<div class="cap">Average change in est. 1RM across your ${esc(key.toLowerCase())} lifts.</div></div>` : `<p class="sub">Repeat these lifts for two weeks and the trend shows here.</p>`}
    <div class="lvl"><div class="ghead"><b class="num">Level ${lv.n}</b><span class="mute num">${Math.round(lv.to * 100)}% to level ${lv.n + 1}</span></div>${meter(lv.to, "Progress to next level")}<div class="cap">Each level is 2.5% stronger than your first weeks. Levels never drop.</div></div>
    <div class="sec">Lifts that count<small>est. 1RM</small></div><div class="list">${lifts.map(L => { const t = trendOf([L]), f = L.ses[L.ses.length - 1], st = stallOf(L.ses); return `<button class="row" data-prog="${esc(L.name)}">${thumbHTML(L.e)}<div class="main"><div class="nm">${esc(nick(L.name))}</div><div class="meta num">${L.mode === "kg" ? wt(r1(f.score)) : f.score + " reps"}${st ? ` · Stalled ${st.n} sessions` : ""}</div></div>${t.st === "new" ? "" : `<span class="pc num s-${t.st}">${pctText(t.pct)}</span>`}${I.chev}</button>` }).join("")}</div>`;
}
function AreaScreen(key) {
  if (!MUSCLES[key]) return MuscleScreen(key);
  return { title: key, back: backLabel(), render(s) {
    s.body.innerHTML = `<h1 class="large">${esc(key)}</h1>${areaPanel(key) || `<p class="sub">Nothing logged for ${esc(key.toLowerCase())} yet.</p>`}<div class="sec">Muscles</div><div class="list">${MUSCLES[key].map(m => areaRow(areaStatus(m))).join("")}</div>`;
    bindAreas(s.body); bindProg(s.body);
  } };
}
const RecapScreen = () => ({ title: "Weekly recap", short: "Recap", back: backLabel(), render(s) {
  const w0 = monday(today()), st = streakInfo(), W = weeks(9).reverse(), out = [];
  for (let i = 0; i < 8; i++) { const a = addDays(w0, -7 * i), prs = prsBetween(a, addDays(a, 6)), w = W[i], p = W[i + 1]; if (w && (w.days || prs.length)) out.push({ a, i, prs, w, p }) }
  s.body.innerHTML = `<h1 class="large">Weekly recap</h1><div class="sub num">${st.n}-week streak · goal ${st.goal} training days a week</div>${out.map(x => `<div class="sec">${x.i === 0 ? "This week" : x.i === 1 ? "Last week" : `Week of ${shortDate(x.a)}`}<small class="num">${x.prs.length} record${x.prs.length === 1 ? "" : "s"}</small></div>
    <p class="sub num" style="margin:0 0 8px">${x.w.days} training day${x.w.days === 1 ? "" : "s"} · ${x.w.sets} sets · ${kgs(x.w.vol)}${x.i && x.p && x.p.vol ? ` (${pctText(x.w.vol / x.p.vol - 1)})` : ""}</p>${x.prs.length ? `<div class="list">${x.prs.map(prRow).join("")}</div>` : ""}`).join("") || '<div class="card empty"><b>Nothing in the last 8 weeks</b><p>Your next workout starts the recap again.</p></div>'}`;
  bindProg(s.body);
} });

// ---------------------------------------------------------------- pieces used by the other screens
function bodyGrowth() { // {figure class painter, head, key, attention list} for the Body tab
  const miss = new Set(neglected().flatMap(x => x.ms)), watched = a => miss.has(a.key) ? 1 : 0; // the gaps that matter most come first
  const A = ALL_MUSCLES.map(areaStatus), by = st => A.filter(a => a.st === st), need = A.filter(a => a.st === "untrained" || a.st === "declining").sort((x, y) => ORDER[x.st] - ORDER[y.st] || watched(y) - watched(x) || (y.gap == null ? 1e4 : y.gap) - (x.gap == null ? 1e4 : x.gap));
  return { need, up: by("improving").length, off: by("untrained").length, down: by("declining").length, paint: svg => HATCHED(svg), row: areaRow };
}
const HATCHED = svg => HATCH + svg.replace(/data-m="([^"]+)"/g, (a, m) => { const x = areaStatus(m); return `${a} class="s-${x.st}" aria-label="${m}: ${esc(x.label)}"` });
function targetCard(s, e, sets) { // "Aim for" line in the logger, one tap to fill
  const el = s.body.querySelector("#targetslot"); if (!el) return;
  const it = s.def.session && S.live ? S.live.q[S.live.cur] : null, coached = it && S.live.coach && it.ex === e.name; if (coached) sets = liveSets(e.name);
  const m = isTimed(e) || s.wu ? null : coached ? guide(e, it, sets) : nextSet(e, it && it.ex === e.name ? it : null, sets);
  if (!m) { el.innerHTML = ""; return }
  const n = work(sets).length + 1, same = () => Math.abs((+s.vals.kg || 0) - m.kg) < .01 && +s.vals.reps === m.reps;
  el.innerHTML = `<button class="target${m.stall && n === 1 ? " stalled" : ""}" id="target" aria-label="Fill set ${n} target ${esc(aim(m))}"><div class="main"><div class="kick">${m.stall && n === 1 ? "Stalled · " : ""}Set ${n} target</div><div class="t num">${esc(aim(m))}</div><div class="why num">${esc(m.why)}</div></div><span class="use"></span></button>`;
  const b = el.querySelector("#target"), paint = () => { const on = same(); b.querySelector(".use").textContent = on ? "Filled" : "Use"; b.classList.toggle("used", on) };
  paint(); s.paintTarget = paint;
  b.onclick = () => { s.vals.kg = m.kg; s.vals.reps = m.reps; renderSteppers(s, e); dockLabel(s, e); haptic(8) };
}
function celebrate(e, set, before) { // after a set is saved: one quiet line, only when it's earned
  const p = prOf(set), g = GROUP_OF[e.m[0]], lv = g && before != null ? areaStatus(g).level.n : 0, up = before != null && lv > before;
  if (!p && !up) return false;
  haptic(30); setTimeout(() => { toast(up ? `${p ? "New record. " : ""}${g} is now level ${lv}` : `New record: ${prText(p)}`); toastEl.classList.add("win") }, 250);
  return true;
}
const groupLevel = e => { const g = GROUP_OF[e.m[0]]; return g && g !== "Cardio" && areaStatus(g).level.on ? areaStatus(g).level.n : null };
function liftCoach(name) { // block on a lift's own progress screen
  const L = coach().lifts.get(name); if (!L) return "";
  const m = nextMove(name, null, !S.live), p = projectLift(L), t = trendOf([L]), st = stallOf(L.ses);
  return `<div class="statline">${stDot(st ? "flat" : t.st)}<b>${st ? `Stalled ${st.n} sessions` : t.st === "new" ? "Building baseline" : t.st[0].toUpperCase() + t.st.slice(1)}</b>${t.st !== "new" ? `<span class="mute num">${pctText(t.pct)} over ${t.wks} weeks</span>` : ""}</div>
    ${m ? `<div class="card nextcard"><div class="kick">Next time</div><div class="at num">${esc(aim(m))}</div><p class="num">${esc(m.why)}</p></div>` : ""}${p && p.gain >= .01 ? `<p class="sub num" style="margin:10px 0 0">In 3 months at this pace: about ${fmt(Math.round(toU(p.to)))} ${unit()} est. 1RM.</p>` : ""}`;
}
