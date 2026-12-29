"use strict";
/* Lift Log weekly coach (v6): the plan for this week, today's exact prescription, recomp targets and check-ins.
   Schedule and prescriptions are worked out from the log every time; nothing here rewrites a logged set.
   Stored, all optional: S.plan {id, gym:[weekdays], start, steps, marks:{monday:{day:1|0}}}, S.body [{k, kg?, waist?}], S.habits {day:{steps,protein}}.
   Loaded before app.js, so nothing here may touch app.js names at load time. */

const DEF_PLAN = "vtaper-4", DEF_GYM = [1, 2, 3, 4, 5, 6], DEF_STEPS = 9000;
// what gym-goers call a few exercises the database names awkwardly (the saved name never changes)
const NICK = { "Barbell incline bench press - medium grip": "Incline barbell press", "Machine shoulder (military) press": "Machine shoulder press",
  "Standing low-pulley deltoid raise": "Cable lateral raise", "Calf press on the leg press machine": "Leg press calf press", "Walking, treadmill": "Incline treadmill walk" };
const nick = n => NICK[n] || n;

// ---------------------------------------------------------------- which plan, which days
const splitOf = () => { const used = new Set(S.sessions.map(x => x.rid)); return S.routines.filter(r => !r.plan && r.items.length && used.has(r.id)).length >= 2 }; // already runs a split of their own
function activePlan() { // the V-Taper split unless another plan (or none) was chosen
  if (S.plan ? !S.plan.id : splitOf()) return null;
  return PLANS.find(p => p.id === (S.plan ? S.plan.id : DEF_PLAN)) || null;
}
const gymDays = () => S.plan && Array.isArray(S.plan.gym) && S.plan.gym.length ? S.plan.gym : DEF_GYM;
const stepsGoal = () => S.plan && +S.plan.steps || DEF_STEPS;
function setPlan(o) { S.plan = Object.assign({ id: (activePlan() || {}).id || "" }, S.plan, o); save() }
const planRoutineOf = (p, i) => S.routines.find(r => r.plan === p.id && r.day === i + 1 && r.items.length);
// a plan day is the routine once it exists (so edits count), and the built-in template until then
const dayOf = (p, i) => planRoutineOf(p, i) || { id: null, name: p.days[i].name, items: p.days[i].items, plan: p.id, day: i + 1 };
const dayName = i => "Day " + (i + 1);
const dayTitle = r => r.name.replace(/^Day \d+ · /, "");
const wdName = (k, w = "short") => kdate(k).toLocaleDateString(undefined, { weekday: w });
const whenText = k => k === today() ? "today" : k === addDays(today(), 1) ? "tomorrow" : daysAgo(k) > -7 ? wdName(k, "long") : shortDate(k);
const listText = xs => xs.length < 2 ? xs.join("") : xs.slice(0, -1).join(", ") + " and " + xs[xs.length - 1];

// ---------------------------------------------------------------- what's done this week
function matchDay(r, names) { // which lifts of this plan day were logged: the exact lift, or the same movement for the same muscle
  const lifts = r.items.filter(it => exOf(it.ex).kind === "w"), used = new Set(), left = [];
  lifts.forEach(it => { if (names.includes(it.ex) && !used.has(it.ex)) used.add(it.ex); else left.push(exOf(it.ex)) });
  left.forEach(e => { const p = pattern(e), n = p && names.find(n => !used.has(n) && pattern(exOf(n)) === p && exOf(n).m[0] === e.m[0]); if (n) used.add(n) });
  return { used, n: used.size, of: lifts.length };
}
function planDone(p, mon) { // {done:{day:{k}}, part:{day:{k,n,of}}}: a day counts once at least half its lifts are logged on one date
  const C = coach(), key = "plan:" + p.id + mon; if (C.cache.has(key)) return C.cache.get(key);
  const days = p.days.map((d, i) => dayOf(p, i)), done = {}, part = {}, marks = S.plan && S.plan.marks && S.plan.marks[mon] || {};
  for (let d = 0; d < 7; d++) {
    const k = addDays(mon, d); if (k > today()) break;
    let names = [...new Set((S.log[k] || []).filter(en => en.sets.length && exOf(en.ex).kind === "w").map(en => en.ex))];
    if (S.live && k === today()) { const q = new Set(S.live.q.map(it => it.ex)); names = names.filter(n => !q.has(n)) } // still being done
    const rids = new Set(S.sessions.filter(x => x.k === k).map(x => x.rid));
    for (;;) {
      let best = null;
      days.forEach((r, i) => {
        if (done[i] || marks[i] === 0) return;
        const m = matchDay(r, names), own = r.id && rids.has(r.id);
        if (m.n * 2 < m.of || !m.n) { if (own && m.n) part[i] = { k, n: m.n, of: m.of }; return }
        const rank = (own ? 10 : 0) + m.n / m.of; if (!best || rank > best.rank) best = { i, rank, m };
      });
      if (!best) break;
      done[best.i] = { k }; names = names.filter(n => !best.m.used.has(n));
    }
  }
  days.forEach((r, i) => { if (marks[i] && !done[i]) done[i] = { k: null }; if (done[i]) delete part[i] });
  const out = { done, part }; C.cache.set(key, out); return out;
}
const planStarted = p => !!S.plan || S.routines.some(r => r.plan === p.id);
function planOrder(p, mon) { // the plan's own order; sessions that didn't fit last week go first, so none is ever lost
  const all = p.days.map((d, i) => i); if (!planStarted(p)) return all;
  const last = planDone(p, addDays(mon, -7)).done, n = Object.keys(last).length;
  return n && n < all.length ? [...all.filter(i => !last[i]), ...all.filter(i => last[i])] : all;
}

// ---------------------------------------------------------------- fitting the sessions into the week
function layout(n, slots, run, maxRun) { // dates for n sessions: as early as possible, with a rest after maxRun days in a row while there's room
  const out = [];
  slots.forEach((k, j) => {
    if (out.length === n) return; if (j && dayDiff(k, slots[j - 1]) > 1) run = 0;
    if (run >= maxRun && slots.length - j - 1 >= n - out.length) { run = 0; return }
    out.push(k); run++;
  });
  return out;
}
function dayPriority(p, i) { // how much this day matters now: time since its muscles were trained, more for the plan's focus and for anything slipping
  const C = coach(); let sum = 0, n = 0, top = null;
  dayOf(p, i).items.forEach(it => {
    const e = exOf(it.ex), m = e.m[0]; if (e.kind !== "w" || !m || GROUP_OF[m] === "Core") return;
    const gap = C.direct[m] ? Math.min(14, daysAgo(C.direct[m])) : 14, focus = (p.focus || []).includes(m), v = gap * (focus ? 1.6 : 1) * (areaStatus(m).st === "declining" ? 1.25 : 1);
    sum += v; n++; if (!top || v > top.v) top = { m, gap: C.direct[m] ? daysAgo(C.direct[m]) : null, v, focus };
  });
  return { v: n ? sum / n : 0, top };
}
function planWeek() { // everything the screens need to know about this week
  const p = activePlan(); if (!p) return null;
  const C = coach(); if (C.cache.has("week")) return C.cache.get("week");
  const t = today(), mon = monday(t), { done, part } = planDone(p, mon), order = planOrder(p, mon), gym = new Set(gymDays()), maxRun = p.run || 2;
  const doneOn = new Set(Object.values(done).map(d => d.k).filter(Boolean));
  const week = Array.from({ length: 7 }, (_, d) => addDays(mon, d)), open = week.filter(k => gym.has(kdate(k).getDay()));
  const slots = open.filter(k => k > t || (k === t && !doneOn.has(t))), rem = order.filter(i => !done[i]);
  let run = 0; if (slots.length) for (let k = addDays(slots[0], -1); doneOn.has(k); k = addDays(k, -1)) run++;
  let keep = rem, lost = [], why = "";
  if (rem.length > slots.length) { // too few days left: the most important sessions get them, the rest lead next week
    const pr = rem.map(i => ({ i, ...dayPriority(p, i) })).sort((a, b) => b.v - a.v || a.i - b.i), top = pr.slice(0, slots.length).map(x => x.i);
    keep = rem.filter(i => top.includes(i)); lost = rem.filter(i => !top.includes(i));
    const x = pr[0] && pr[0].top; if (x && slots.length) { const s = /s$/.test(x.m); why = `${x.m.toLowerCase()} ${s ? "have" : "has"} ${x.gap == null ? "no direct work yet" : `waited ${x.gap} day${x.gap === 1 ? "" : "s"}`}${x.focus ? ` and ${s ? "matter" : "matters"} most for this plan` : ""}.` }
  }
  const dates = layout(keep.length, slots, run, maxRun), at = {}; keep.forEach((i, j) => at[i] = dates[j]);
  // what the week looked like before anything was missed
  const from = S.plan && S.plan.start && S.plan.start > mon ? S.plan.start : mon, ideal = {};
  const first = open.filter(k => k >= from), i0 = layout(Math.min(order.length, first.length), first, 0, maxRun); order.forEach((i, j) => ideal[i] = i0[j]);
  const moved = planStarted(p) ? rem.filter(i => ideal[i] && ideal[i] < t) : [];
  const W = { p, order, done, part, slots, rem, keep, lost, why, at, moved, ideal, n: p.days.length, nDone: p.days.length - rem.length, doneToday: Object.keys(done).map(Number).find(i => done[i].k === t) };
  if (keep.length) { W.next = keep[0]; W.nextK = at[keep[0]] }
  else { // week finished, or no gym days left
    const m2 = addDays(mon, 7), last = rem.length && rem.length < W.n ? [...rem.slice().sort((a, b) => a - b), ...order.filter(i => done[i])] : p.days.map((d, i) => i);
    W.next = last[0]; W.nextK = Array.from({ length: 7 }, (_, d) => addDays(m2, d)).find(k => gym.has(kdate(k).getDay())); W.nextWeek = true;
  }
  W.isToday = W.nextK === t; W.rest = !W.isToday && W.doneToday == null;
  C.cache.set("week", W); return W;
}
function weekNote(W) { // one plain sentence: what changed and what it means
  const nm = is => listText(is.map(dayName)), s = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
  if (!W.rem.length) return `All ${W.n} sessions done this week. Recover until ${wdName(W.nextK, "long")}.`;
  if (!W.slots.length) return `No gym days left this week. ${nm(W.lost)} ${W.lost.length === 1 ? "leads" : "lead"} next week, so nothing is lost.`;
  if (W.lost.length) return `${s(W.slots.length, "gym day")} left for ${s(W.rem.length, "session")}. ${nm(W.keep)} first: ${W.why} ${nm(W.lost)} ${W.lost.length === 1 ? "leads" : "lead"} next week.`;
  const last = W.at[W.keep[W.keep.length - 1]];
  if (W.moved.length) { const i = W.moved[0]; return `${dayName(i)} moved from ${wdName(W.ideal[i], "long")} to ${whenText(W.at[i])}. ${W.nDone ? `All ${W.n} sessions still fit` : `All ${W.n} still fit`}, last one ${whenText(last)}.` }
  if (W.rest && W.nDone) return `Rest today. ${dayName(W.next)} is ${whenText(W.nextK)}, and ${W.rem.length === 1 ? "it fits" : "everything fits"} by ${whenText(last)}.`;
  return `${s(W.rem.length, "session")} to go, ${s(W.slots.length, "gym day")} left. Last one ${whenText(last)}.`;
}

// ---------------------------------------------------------------- the prescription: exact weight, reps, sets, rest
const restFor = (e, it) => it && +it.rest || (e.iso ? 75 : GROUP_OF[e.m[0]] === "Legs" ? 180 : 150);
const restText = s => Math.floor(s / 60) + ":" + pad2(s % 60);
function firstMove(e, it) { // no history for this lift: estimate from related lifts, or a light standard start
  const lo = +it.reps || 8, hi = +it.repsMax || lo, body = EQF[e.eq] == null, mk = (kg, reps, why) => ({ kind: "first", kg, reps, lo, hi, why, stall: null, last: null, topSets: [], body, sets: +it.sets || 3 });
  if (+it.kg) return mk(+it.kg, lo, "The weight you set for this lift.");
  if (body) return mk(0, lo, "First time. Stop 2 reps short of failure.");
  const sg = suggestFor(e, hi); if (sg) return mk(sg.kg, sg.reps, `Estimated from your ${nick(sg.from.name)}. Adjust after set 1.`);
  const st = { barbell: 20, "ez bar": 10, dumbbell: 5, cable: 10, machine: 20, kettlebell: 8 }[e.eq] || 10;
  return mk(S.unit === "lb" ? Math.max(5, Math.round(st * LB / 5) * 5) / LB : st, lo, "First time. Start light, adjust after set 1.");
}
function rx(it) { // one exercise of a plan day → exactly what to do
  const e = exOf(it.ex); if (isTimed(e)) return { e, it, timed: true, min: +it.min || 15, sets: 1, kind: "cardio", why: it.note || "Steady pace. You should still be able to talk." };
  const m = nextMove(it.ex, it) || firstMove(e, it);
  return Object.assign({}, m, { e, it, sets: +it.sets || 3, rest: restFor(e, it) });
}
const rxText = r => r.timed ? `${fmt(r.min)} min` : aim(r);
function rxTag(r) { // what changed since last time, in two or three words
  if (r.timed) return ""; const d = r.last ? toU(r.kg) - toU(r.last.kg) : 0, kg = `${d > 0 ? "+" : "−"}${fmt(r1(Math.abs(d)))} ${unit()}`;
  return r.kind === "first" ? "Starting point" : r.kind === "deload" ? "Deload" : r.kind === "back" ? "Ease back in" : Math.abs(d) > .01 ? kg : r.last && r.reps > (+r.topSets[0].reps || 0) ? `+${r.reps - r.topSets[0].reps} rep${r.reps - r.topSets[0].reps === 1 ? "" : "s"}` : "Same again";
}
const rxMinutes = rs => Math.round(rs.reduce((a, r) => a + (r.timed ? r.min * 60 : r.sets * (45 + r.rest)), 300) / 300) * 5;
function rxMeta(items) { const rs = items.map(rx), lifts = rs.filter(r => !r.timed), c = rs.filter(r => r.timed).reduce((a, r) => a + r.min, 0); return `${lifts.length} lifts · ${lifts.reduce((a, r) => a + r.sets, 0)} sets${c ? ` · ${fmt(c)} min cardio` : ""} · about ${rxMinutes(rs)} min` }
function rxRows(items, long) {
  return items.map(it => { const r = rx(it), tag = rxTag(r);
    return `<button class="row rxrow" data-ex="${esc(it.ex)}">${thumbHTML(r.e)}<div class="main"><div class="nm">${esc(nick(it.ex))}</div><div class="meta num${long ? " wrap" : ""}">${r.timed ? esc(long ? r.why : "Cardio") : `${r.sets} sets · rest ${restText(r.rest)}${long ? `<br>${esc(r.why)}` : ""}`}</div></div><span class="rt num"><b>${esc(rxText(r))}</b><small class="k-${r.kind}">${esc(tag)}</small></span></button>` }).join("");
}
function guide(e, it, sets) { return nextSet(e, it, sets, firstMove) } // live target for the next set, also for lifts with no history

// ---------------------------------------------------------------- starting and marking a plan day
function startPlanDay(i) {
  const p = activePlan(); if (!p) return;
  if (S.live) { startWorkout((planRoutineOf(p, i) || {}).id); return }
  if (!planRoutineOf(p, i)) { // first start: the plan's days become ordinary, editable routines
    p.days.forEach((d, j) => { if (!planRoutineOf(p, j)) S.routines.push({ id: uid(), name: d.name, plan: p.id, day: j + 1, items: d.items.map(it => ({ ...it })) }) });
    UI.plans = [...new Set([...(UI.plans || []), p.id])]; saveUI();
  }
  if (!S.plan || !S.plan.start) S.plan = Object.assign({ id: p.id }, S.plan, { start: today() });
  startWorkout(planRoutineOf(p, i).id);
}
function markDay(i, on) {
  const mon = monday(today()), was = JSON.stringify(S.plan || null), m = Object.assign({}, S.plan && S.plan.marks), w = Object.assign({}, m[mon]);
  w[i] = on ? 1 : 0; m[mon] = w; haptic(12); setPlan({ marks: m });
  toast(`${dayName(i)} marked ${on ? "done" : "not done"}`, ["Undo", () => { const o = JSON.parse(was); if (o) S.plan = o; else delete S.plan; save() }]);
}
function tracker(W) { // Day 1 ✓ · Day 2 today · Day 3 Thu · Day 4 Sat
  return `<div class="wk4" id="tracker">${W.order.map(i => { const d = W.done[i], k = W.at[i], now = !d && k === today(), lost = W.lost.includes(i);
    const when = d ? (d.k ? wdName(d.k) : "Done") : now ? "Today" : lost ? "Next week" : wdName(k);
    return `<button data-pday="${i}" class="${d ? "done" : now ? "now" : lost ? "lost" : ""}" aria-label="${dayName(i)}, ${esc(dayTitle(dayOf(W.p, i)))}: ${d ? "done " : ""}${when}"><i class="num">${d ? I.check : i + 1}</i><b>${esc(W.p.days[i].short || dayName(i))}</b><span>${when}</span></button>` }).join("")}</div>`;
}
const bindTracker = el => el.querySelectorAll("[data-pday]").forEach(b => b.onclick = () => push(PlanDayScreen(+b.dataset.pday)));
function weekHTML(W) { return `<div class="sec">This week<button class="link" id="pset">Edit</button></div>${tracker(W)}<p class="sub num" id="wnote" style="margin:10px 0 0">${esc(weekNote(W))}</p>` }
function sessionHTML(W) { // the one raised card on Today: what to do now
  const i = W.next, r = dayOf(W.p, i), part = W.part[i];
  const kick = W.isToday ? `Today · ${dayName(i)} of ${W.n}` : W.doneToday != null ? `${dayName(W.doneToday)} done. Next: ${dayName(i)}, ${whenText(W.nextK)}` : `Rest day. Next: ${dayName(i)}, ${whenText(W.nextK)}`;
  return `<div class="card action" id="session"><div class="kick">${esc(kick)}</div><div class="at">${esc(dayTitle(r))}</div><p class="num">${esc(part ? `Started ${whenText(part.k) === "today" ? "today" : relDay(part.k)}: ${part.n} of ${part.of} lifts done. ` : "")}${esc(rxMeta(r.items))}</p><button class="btn${W.isToday ? "" : " ghost"}" id="pstart">${W.isToday ? `Start ${dayName(i)}` : `Do ${dayName(i)} now`}</button></div>
    <div class="list" id="rxlist">${rxRows(r.items)}</div>`;
}
function planTop() { const W = planWeek(); return !W ? "" : weekHTML(W) + (S.live ? "" : sessionHTML(W)) + habitsHTML() }
function bindPlanTop(el) {
  const W = planWeek(); if (!W) return; const q = id => el.querySelector(id);
  bindTracker(el); q("#pset").onclick = planSheet; if (q("#pstart")) q("#pstart").onclick = () => startPlanDay(W.next); bindHabits(el);
}
function planAction() { // "This week's move" on Grow, when a plan runs the week
  const W = planWeek(); if (!W) return null; const i = W.next, r = dayOf(W.p, i), see = { cta: `See ${dayName(i)}`, run: () => push(PlanDayScreen(i)) };
  if (W.isToday) return { id: "plan", title: `Today: ${dayTitle(r)}`, why: `${weekNote(W)}`, cta: `Start ${dayName(i)}`, run: () => startPlanDay(i) };
  return { id: "plan", title: W.nextWeek && !W.rem.length ? "Week done. Recover well." : W.doneToday != null ? `${dayName(W.doneToday)} done. ${dayName(i)} is ${whenText(W.nextK)}.` : `Rest day. ${dayName(i)} is ${whenText(W.nextK)}.`, why: weekNote(W), ...see };
}
function PlanDayScreen(i) {
  const p = activePlan();
  return { title: dayName(i), back: backLabel(), dock: true, action: { label: "More", icon: I.more, fn: () => planDayMenu(i) }, render(s) {
    const W = planWeek(); if (!W || W.p !== p) { s.body.innerHTML = '<div class="card empty"><b>This plan is no longer active</b></div>'; s.dock.innerHTML = ""; return }
    const r = dayOf(p, i), d = W.done[i], k = W.at[i];
    s.body.innerHTML = `<h1 class="large">${esc(dayTitle(r))}</h1><div class="sub num">${dayName(i)} · ${d ? "Done" + (d.k ? " " + (d.k === today() ? "today" : relDay(d.k)) : "") : W.lost.includes(i) ? "Leads next week" : "Planned " + whenText(k)}</div><div class="sub num">${esc(rxMeta(r.items))}</div>
      <div class="list" id="rxlist" style="margin-top:14px">${rxRows(r.items, true)}</div><p class="cap">Targets come from your last session of each lift. They update as you log.</p>`;
    s.dock.innerHTML = `<button class="btn" id="pstart">${S.live ? "Resume workout" : d ? `Do ${dayName(i)} again` : `Start ${dayName(i)}`}</button>`;
    s.dock.querySelector("#pstart").onclick = () => S.live ? openWorkout() : startPlanDay(i); bindExRows(s.body);
  } };
}
function planDayMenu(i) {
  const W = planWeek(); if (!W) return; const d = W.done[i];
  openSheet(`<h3>${dayName(i)} · ${esc(dayTitle(dayOf(W.p, i)))}</h3><div class="list"><button class="opt" id="pmark">${d ? "Mark as not done" : "Mark as done this week"}</button><button class="opt" id="pedit">Edit exercises</button></div><button class="btn ghost" id="pkeep">Close</button>`, sh => {
    sh.querySelector("#pkeep").onclick = closeSheet;
    sh.querySelector("#pmark").onclick = () => { closeSheet(); markDay(i, !d) };
    sh.querySelector("#pedit").onclick = () => { closeSheet(); if (!planRoutineOf(W.p, i)) { S.routines.push({ id: uid(), name: W.p.days[i].name, plan: W.p.id, day: i + 1, items: W.p.days[i].items.map(it => ({ ...it })) }); save() } push(RoutineScreen(planRoutineOf(W.p, i).id)) };
  });
}
function planSheet() { // plan, gym days, steps
  let id = (activePlan() || {}).id || "", gym = new Set(gymDays()), steps = stepsGoal();
  openSheet(`<h3>Your week</h3><div class="count">Plan · choose 1</div><div class="list" role="radiogroup">${[...PLANS].reverse().map(p => `<button class="opt two" role="radio" data-pl="${p.id}"><i class="radio"></i><span><b>${esc(p.name)}</b><small>${esc(p.when)}</small></span></button>`).join("")}<button class="opt two" role="radio" data-pl=""><i class="radio"></i><span><b>No plan</b><small>Just log, or use your own routines</small></span></button></div>
    <div class="count">Days you can train · choose all that fit</div><div class="gymdays">${[1, 2, 3, 4, 5, 6, 0].map(d => `<button role="checkbox" data-gd="${d}" aria-label="${["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][d]}">${"SMTWTFS"[d]}</button>`).join("")}</div><p class="sub" id="gerr" role="status" style="margin:8px 4px 0"></p>
    <div class="count">Daily steps</div><div class="stp"><div class="ctl"><button class="pm" data-st="-500" aria-label="Fewer steps">${I.minus}</button><div><div class="stpv num" id="stv"></div><div class="unit">steps a day</div></div><button class="pm" data-st="500" aria-label="More steps">${I.plus}</button></div></div>
    <button class="btn" id="psave">Save week</button>`, sh => {
    const paint = () => { sh.querySelectorAll("[data-pl]").forEach(b => b.setAttribute("aria-checked", String(b.dataset.pl === id))); sh.querySelectorAll("[data-gd]").forEach(b => b.setAttribute("aria-checked", String(gym.has(+b.dataset.gd)))); sh.querySelector("#stv").textContent = steps.toLocaleString("en");
      const p = PLANS.find(x => x.id === id); sh.querySelector("#gerr").textContent = !gym.size ? "Choose at least one day." : p && gym.size < p.days.length ? `This plan has ${p.days.length} sessions, so ${p.days.length - gym.size} will roll into the next week.` : ""; sh.querySelector("#psave").disabled = !gym.size };
    paint();
    sh.querySelectorAll("[data-pl]").forEach(b => b.onclick = () => { id = b.dataset.pl; haptic(5); paint() });
    sh.querySelectorAll("[data-gd]").forEach(b => b.onclick = () => { const d = +b.dataset.gd; gym.has(d) ? gym.delete(d) : gym.add(d); haptic(5); paint() });
    sh.querySelectorAll("[data-st]").forEach(b => b.onclick = () => { steps = Math.max(2000, Math.min(25000, steps + +b.dataset.st)); haptic(5); paint() });
    sh.querySelector("#psave").onclick = () => { closeSheet(); haptic(12); setPlan({ id, gym: [...gym].sort(), steps }); toast("Week saved") };
  });
}

// ---------------------------------------------------------------- recomp: food, steps, check-ins
const isRecomp = () => !!(activePlan() && activePlan().recomp) || !!(S.physique && S.physique.id === "vtaper");
const checkins = () => (Array.isArray(S.body) ? S.body : []).slice().sort((a, b) => a.k.localeCompare(b.k));
function recompTargets() { // from the latest weigh-in; 70 kg until there is one
  const w = checkins().filter(c => +c.kg).pop(), kg = w ? +w.kg : 70, r = (n, s) => Math.round(n / s) * s;
  return { kg, known: !!w, kcal: r(kg * 33, 50), lo: r(kg * 1.7, 5), hi: r(kg * 2.15, 5), steps: stepsGoal() };
}
function habitsHTML() {
  if (!isRecomp()) return ""; const t = recompTargets(), h = S.habits && S.habits[today()] || {};
  const row = (k, a, b) => `<button class="opt two" role="checkbox" aria-checked="${!!h[k]}" data-habit="${k}"><i class="tick">${I.check}</i><span><b class="num">${a}</b><small>${b}</small></span></button>`;
  return `<div class="sec">Fat loss today<small>tick when done</small></div><div class="list">${row("steps", `${t.steps.toLocaleString("en")} steps`, "The biggest lever after food")}${row("protein", `${t.lo}–${t.hi} g protein`, `Food around ${t.kcal.toLocaleString("en")} kcal, about maintenance`)}</div>`;
}
function bindHabits(el) { el.querySelectorAll("[data-habit]").forEach(b => b.onclick = () => { const k = today(), h = S.habits = S.habits || {}, d = h[k] = h[k] || {}; if (d[b.dataset.habit]) delete d[b.dataset.habit]; else d[b.dataset.habit] = 1; if (!Object.keys(d).length) delete h[k]; haptic(10); save() }) }
function bodyTrend(key) { // {now, first, d, perWeek|null}: change since the first check-in, and the pace once there are 3 over 2+ weeks
  const c = checkins().filter(x => +x[key]); if (!c.length) return null; const a = c[0], b = c[c.length - 1], r = c.filter(x => daysAgo(x.k) <= 56);
  let pw = null; if (r.length >= 3 && dayDiff(r[r.length - 1].k, r[0].k) >= 14) { const xs = r.map(x => -daysAgo(x.k) / 7), ys = r.map(x => +x[key]), mx = xs.reduce((p, q) => p + q) / xs.length, my = ys.reduce((p, q) => p + q) / ys.length; pw = xs.reduce((p, x, i) => p + (x - mx) * (ys[i] - my), 0) / xs.reduce((p, x) => p + (x - mx) ** 2, 0) }
  return { now: +b[key], first: +a[key], since: a.k, last: b.k, d: +b[key] - +a[key], n: c.length, perWeek: pw };
}
const signed = (v, u) => Math.abs(v) < .05 ? "no change" : `${v > 0 ? "+" : "−"}${fmt(r1(Math.abs(v)))} ${u}`;
function recompAdvice() { // one honest line from the check-ins
  const w = bodyTrend("waist"), b = bodyTrend("kg");
  if (!w || w.perWeek == null) return "Check in once a week, same morning. Three check-ins show whether it's working.";
  if (b && b.perWeek != null && b.perWeek < -.7) return "Weight is dropping fast. Eat about 200 kcal more so you keep the muscle.";
  if (w.perWeek <= -.1) return "Waist is coming down. Keep food and steps exactly as they are.";
  return w.perWeek >= .1 ? "Waist is going up. Eat about 250 kcal less a day." : "Waist is flat. Add 2,000 steps a day or eat about 200 kcal less.";
}
function recompHTML() {
  if (!isRecomp()) return ""; const w = bodyTrend("waist"), b = bodyTrend("kg"), t = recompTargets(), last = checkins().pop(), due = !last || daysAgo(last.k) >= 7;
  const row = (nm, x, f, u, goal) => `<button class="row" data-checkin style="--indent:14px"><div class="main"><div class="nm">${nm}</div><div class="meta num">${goal}</div></div><span class="rt num"><b>${x ? f(x.now) : "Add"}</b><small>${x ? (x.n > 1 ? `${signed(x.d * u[1], u[0])} since ${esc(shortDate(x.since))}` : "First check-in") : "not measured yet"}</small></span></button>`;
  return `<div class="sec">Recomp<small>${last ? "checked in " + esc(agoLong(last.k)) : ""}</small></div><p class="sub" style="margin:0 0 8px">Lose the belly fat, build shoulders and back, weight about level.</p>
    <div class="list" id="recomp">${row("Waist", w, v => fmt(v) + " cm", ["cm", 1], "Goal: down")}${row("Body weight", b, v => wt(v), [unit(), uf()], "Goal: about level")}</div>
    <p class="sub num" id="radvice" style="margin:10px 0 0">${esc(recompAdvice())}</p>${due ? `<button class="btn ghost" id="checkin" style="margin-top:12px">${last ? "Do this week's check-in" : "Do your first check-in"}</button>` : ""}
    <div class="trio" id="rtargets" style="margin-top:18px"><div><b class="num">${t.kcal.toLocaleString("en")}</b><span>kcal a day</span></div><div><b class="num">${t.lo}–${t.hi}</b><span>g protein</span></div><div><b class="num">${shortNum(t.steps)}</b><span>steps a day</span></div></div>
    <p class="cap" style="color:var(--mute);margin-left:0">Belly fat comes off mostly through food and steps, and nobody can choose where it goes first. This app guides the training. Calories are an estimate of maintenance for ${wt(t.kg)}${t.known ? "" : ", until you check in"}. Not medical advice.</p>`;
}
function bindRecomp(el) { el.querySelectorAll("[data-checkin],#checkin").forEach(b => b.onclick = checkinSheet) }
function recompProjection() { // rows above the lifts under "In 3 months"
  if (!isRecomp()) return ""; const w = bodyTrend("waist"), own = w && w.perWeek != null, d = own ? Math.max(-6, Math.min(6, w.perWeek * WEEKS_OUT * TAPER)) : 0;
  const row = (nm, meta, v, sm) => `<div class="row hrow"><div class="main"><div class="nm">${nm}</div><div class="meta wrap num">${meta}</div></div><span class="rt num"><b>${v}</b>${sm ? `<small>${sm}</small>` : ""}</span></div>`;
  return `<div class="list histlist" id="rproj">${own ? row("Waist", `At your pace of ${signed(w.perWeek, "cm")} a week`, `${fmt(Math.round(w.now + d))} cm`, signed(d, "cm")) : row("Waist", "If food and steps are on target", "−2 to −4 cm", "typical")}${row("Fat", "If food and steps are on target", "−2 to −3 kg", "typical")}${row("Muscle", "If you train 4 times a week", "+1 to +1.5 kg", "typical")}</div>`;
}
function checkinSheet() {
  const b = bodyTrend("kg"), w = bodyTrend("waist"), v = { kg: b ? toU(b.now) : "", waist: w ? w.now : "" };
  const f = (k, lab, u, ph) => `<label class="cfield"><span>${lab}</span><span class="field"><input id="ci-${k}" class="num" type="text" inputmode="decimal" autocomplete="off" value="${v[k] === "" ? "" : fmt(v[k])}" placeholder="${ph}"><i>${u}</i></span></label>`;
  openSheet(`<h3>Weekly check-in</h3><p class="sub" style="margin:-6px 4px 12px">Same morning each week, before food. Fill in one or both.</p>${f("waist", "Waist at the belly button", "cm", "e.g. 84")}${f("kg", "Body weight", unit(), "e.g. " + (unit() === "lb" ? "154" : "70"))}<p class="ferr" id="cierr" role="alert"></p><button class="btn" id="cisave">Save check-in</button>`, sh => {
    const num = k => { const s = sh.querySelector("#ci-" + k).value.trim().replace(",", "."); return s === "" ? null : +s }, err = sh.querySelector("#cierr");
    const check = () => { const w = num("waist"), kg = num("kg"); err.textContent = w != null && !(w >= 40 && w <= 200) ? "Waist should be between 40 and 200 cm." : kg != null && !(fromU(kg) >= 30 && fromU(kg) <= 300) ? "That body weight doesn't look right. Check the number." : ""; return !err.textContent };
    sh.querySelectorAll("input").forEach(i => { i.onblur = check; i.oninput = () => { if (err.textContent) check() } });
    sh.querySelector("#cisave").onclick = () => {
      if (!check()) return; const w = num("waist"), kg = num("kg"); if (w == null && kg == null) { err.textContent = "Enter your waist, your weight, or both."; return }
      const was = S.body, k = today(), c = { k }; if (kg != null) c.kg = Math.round(fromU(kg) * 100) / 100; if (w != null) c.waist = Math.round(w * 10) / 10;
      S.body = [...(Array.isArray(S.body) ? S.body : []).filter(x => x.k !== k), c]; closeSheet(); haptic(15); save(); toast("Checked in. Next one in a week", ["Undo", () => { if (was) S.body = was; else delete S.body; save() }]);
    };
  });
}
