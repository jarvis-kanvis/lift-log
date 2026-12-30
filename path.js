"use strict";
/* Lift Log path (v7): the 13-week path, XP, levels, streak and badges, plus the Path, Progress, Coach and You tabs.
   Every number here is worked out from the log; none of it is stored. Extra optional fields other files may save:
   S.plan.skip (today was moved), S.plan.lead (plan day that goes first), S.sessions[].plan/day/items (what was planned that day).
   Loaded before app.js, so nothing here may touch app.js names at load time. */

const BLOCK = 13, XP_SET = 5, XP_SHORT = 3, XP_FULL = 20;
const PI = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const G = {
  path: PI('<circle cx="12" cy="20" r="1.6"/><circle cx="7" cy="13" r="2.2"/><circle cx="15" cy="6" r="3.2"/><path d="M11 18.500L8.300 15M8.700 11.600L12.500 8.500"/>'), vee: PI('<path d="M4 5h16l-6 14h-4z"/>'),
  progress: PI('<path d="M4 5l8 15 8-15M7.500 5l4.500 8.500L16.500 5"/>'), coach: PI('<path d="M5 5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-7l-5 4v-4H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z"/><path d="M8 11.200l2.600 2.300L16 9"/>'),
  you: PI('<circle cx="12" cy="8" r="4"/><path d="M4.500 20c1-4 4-6 7.500-6s6.500 2 7.500 6"/>'), gear: PI('<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.700"/><circle cx="8" cy="17" r="2.700"/>'),
  Push: PI('<path d="M4 5h16M12 20V9.500M7.500 14L12 9.500l4.500 4.500" stroke-width="2.600"/>'), Pull: PI('<path d="M4 5h16M12 9v10.500M7.500 15l4.500 4.500L16.500 15" stroke-width="2.600"/>'), Lower: PI('<path d="M8 3v8l6 3.500L12 20h5" stroke-width="2.600"/>'),
  lift: PI('<path d="M3 12h2M19 12h2M8 12h8"/><rect x="5" y="7" width="3" height="10" rx="1.200"/><rect x="16" y="7" width="3" height="10" rx="1.200"/>'),
  flame: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12.500 2c.6 3.400-1 5-2.600 6.900C8.300 10.800 6 13 6 16a6 6 0 0 0 12 .2c0-2.400-1-4.100-2-5.400-.3 1.300-.9 2.100-1.900 2.700.5-4-.2-8.500-1.600-11.500z"/></svg>',
  ice: PI('<path d="M12 3v18M4.200 7.500l15.600 9M19.800 7.500l-15.600 9M9.500 4.500L12 7l2.500-2.500M9.500 19.500L12 17l2.500 2.500"/>'), tape: PI('<rect x="3" y="8" width="18" height="8" rx="2"/><path d="M7 8v3M11 8v4M15 8v3"/>'),
  star: PI('<path d="M12 4l2.400 5.200 5.600.700-4.100 3.900 1.100 5.600L12 16.600l-5 2.800 1.100-5.600L4 9.900l5.600-.700z"/>'), check: PI('<path d="M5 12.500l4.500 4.500L19 7.500" stroke-width="2.600"/>'), up: PI('<path d="M12 19V6M6 11l6-6 6 6" stroke-width="2.600"/>'),
  move: PI('<path d="M4 8h13M13 4l4 4-4 4M20 16H7M11 12l-4 4 4 4"/>'), plate: PI('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/>'), heart: PI('<path d="M12 20S4 15 4 9.500A4 4 0 0 1 12 8a4 4 0 0 1 8 1.500C20 15 12 20 12 20z"/>'),
  plan: PI('<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M9 3v4M15 3v4"/>'), history: PI('<path d="M4.500 8A8.500 8.500 0 1 1 3.500 12M4 4v4h4M12 8v4.500l3 2"/>'), list: PI('<path d="M9 6h11M9 12h11M9 18h11M4.500 6h.01M4.500 12h.01M4.500 18h.01"/>'),
  body: PI('<circle cx="12" cy="5" r="2.500"/><path d="M5 10.500h14M12 10.500V15M12 15l-3 6M12 15l3 6"/>'), steps: PI('<path d="M4 15.500c0-3 .5-8 3-8 2 0 1.500 3 4 4.500 3 1.800 8 1.500 9 5v1.500H4z"/><path d="M11 12l1.500-1.500M13.500 13.200l1.300-1.400"/>'),
  food: PI('<path d="M12 21c4 0 6.500-3.500 6.500-8C18.500 8 15 3 12 3S5.500 8 5.500 13c0 4.500 2.500 8 6.500 8z"/>'), dots: PI('<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3.200"/>'), down: PI('<path d="M5 9l7 7 7-7"/>')
};
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`, cap1 = s => s.replace(/^./, c => c.toUpperCase()), big = n => Math.round(n).toLocaleString("en");
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

// ---------------------------------------------------------------- the game
const memo = (k, f) => { const c = coach().cache; if (!c.has(k)) c.set(k, f()); return c.get(k) };
const block = () => memo("block", () => { // the 13 weeks we're in; a finished block starts the next one
  const p = activePlan(), t = today(), start = S.plan && S.plan.start && S.plan.start <= t ? S.plan.start : p ? t : coach().first || t, first = monday(start);
  const w = Math.max(0, Math.round(dayDiff(monday(t), first) / 7)), no = Math.floor(w / BLOCK), from = addDays(first, no * 7 * BLOCK);
  return { p, start, first, no, from, end: addDays(from, 7 * BLOCK - 1), wk: w % BLOCK + 1 };
});
const plannedXP = items => items.reduce((a, it) => a + (isTimed(exOf(it.ex)) ? +it.min || 0 : (+it.sets || 3) * XP_SET), XP_FULL);
const levelXP = () => memo("lv", () => { // one level = about one full week, from the plan's own template so editing a routine never moves a level
  const p = activePlan(), g = S.goals; return Math.max(100, Math.floor((p ? p.days.reduce((a, d) => a + plannedXP(d.items), 0) : g.days * (g.sets * XP_SET + g.cardio + XP_FULL)) / 50) * 50);
});
const setsXP = (it, sets) => work(sets).slice(0, +it.sets || 3).reduce((a, x) => a + (+x.reps >= (+it.reps || 1) ? XP_SET : XP_SHORT), 0); // sets beyond the plan and warm-ups earn nothing
const cardioMin = (k, skip) => (S.log[k] || []).reduce((a, en) => { const e = exOf(en.ex); return a + (!(skip && skip.has(en.ex)) && (e.kind === "c" || (e.unknown && en.sets[0] && en.sets[0].min != null)) ? en.sets.reduce((t, x) => t + (+x.min || 0), 0) : 0) }, 0);
const setsOn = (k, ex) => ((S.log[k] || []).find(en => en.ex === ex) || { sets: [] }).sets;
function weekLog(mon) { // {ses:[{i,k,xp,full}], part, need, xp, days:{k:xp}} for one week of the plan (or of the training-days goal)
  return memo("wl:" + mon, () => {
    const p = activePlan(), B = block(), out = { mon, ses: [], part: {}, xp: 0, days: {} }, gym = gymDays(), live = S.live ? new Set(S.live.q.map(it => it.ex)) : null, planCardio = {};
    const from = B.start > mon ? B.start : mon;
    if (p) {
      const D = planDone(p, mon); out.part = D.part;
      out.need = Math.min(p.days.length, Array.from({ length: 7 }, (_, d) => addDays(mon, d)).filter(k => k >= from && gym.includes(kdate(k).getDay())).length);
      Object.entries(D.done).concat(Object.entries(D.part)).forEach(([i, d]) => {
        const items = d.items || dayOf(p, +i).items, map = d.map || new Map(); let xp = 0, full = !!d.k;
        if (d.k) items.forEach(it => { if (isTimed(exOf(it.ex))) { planCardio[d.k] = (planCardio[d.k] || 0) + (+it.min || 0); if (!setsOn(d.k, it.ex).length) full = false; return } const ss = map.has(it.ex) ? setsOn(d.k, map.get(it.ex)) : []; xp += setsXP(it, ss); if (work(ss).length < (+it.sets || 3)) full = false });
        if (full) xp += XP_FULL;
        if (D.done[i]) out.ses.push({ i: +i, k: d.k, xp, full }); if (d.k) out.days[d.k] = (out.days[d.k] || 0) + xp;
      });
    } else out.need = S.goals.days;
    for (let d = 0; d < 7; d++) {
      const k = addDays(mon, d); if (k > today()) break; const ents = (S.log[k] || []).filter(en => en.sets.length); if (!ents.length) continue;
      if (!p) { const skip = k === today() ? live : null, n = ents.filter(en => exOf(en.ex).kind === "w" && !(skip && skip.has(en.ex))).reduce((a, en) => a + work(en.sets).length, 0), g = S.goals.sets; if (!(skip && !n)) { const full = n >= g, xp = Math.min(n, g) * XP_SET + (full ? XP_FULL : 0); out.ses.push({ i: null, k, xp, full }); out.days[k] = xp } }
      const c = Math.min(cardioMin(k, k === today() ? live : null), Math.max(planCardio[k] || 0, S.goals.cardio)); if (c) out.days[k] = (out.days[k] || 0) + c;
    }
    out.ses.sort((a, b) => (a.k || "9").localeCompare(b.k || "9")); out.n = out.ses.length; out.xp = Object.values(out.days).reduce((a, b) => a + b, 0);
    return out;
  });
}
const weeksFrom = (a, b) => Array.from({ length: Math.max(0, Math.min(520, Math.round(dayDiff(b, a) / 7) + 1)) }, (_, i) => addDays(a, 7 * i));
const totalXP = () => memo("xp", () => Math.round(weeksFrom(block().from, monday(today())).reduce((a, w) => a + weekLog(w).xp, 0)));
const xpLevel = (x = totalXP()) => { const L = levelXP(); return { n: Math.min(BLOCK, Math.floor(x / L) + 1), in: x >= BLOCK * L ? L : x % L, x, of: L } };
const streakS = () => memo("streakS", () => { // sessions in a row. Rest and moved days hold it; only a week that ends a session short resets it
  let run = 0, best = 0; const now = monday(today());
  weeksFrom(block().first, now).forEach(w => { const x = weekLog(w); run += x.n; best = Math.max(best, run); if (w < now && x.n < x.need) run = 0 });
  return { run, best };
});
const xpOn = k => Math.round((weekLog(monday(k)).days[k] || 0));
const inBlock = k => k >= block().from && k <= block().end;
const topFor = (name, reps) => Math.max(0, ...exHist(name).flatMap(x => work(x.en.sets).filter(q => +q.reps >= reps).map(q => +q.kg || 0)));
function badges() {
  const C = coach(), B = block(), ws = weeksFrom(B.first, monday(today())).map(weekLog), full = ws.map(w => w.n >= (B.p ? B.p.days.length : S.goals.days)), nFull = full.filter(Boolean).length;
  let pair = 0, r = 0; full.forEach(f => { r = f ? r + 1 : 0; pair = Math.max(pair, r) });
  const p0 = C.prs[0], w = bodyTrend("waist"), sh = areaStatus("Shoulders"), gain = sh.lifts.length ? (Math.exp((sh.level.x - 1) * LEVEL_STEP) - 1) * 100 : 0, l = xpLevel();
  const b = (id, name, ic, cur, max, why, u = "") => ({ id, name, ic, cur: Math.max(0, Math.min(cur, max)), max, got: cur >= max - 1e-6, why, fmt: v => fmt(r1(v)) + u });
  return [b("rec", "First record", "star", C.prs.length ? 1 : 0, 1, p0 ? `${nick(p0.name)}, ${setText(p0.x, false)} on ${shortDate(p0.k)}.` : "Beat your own best on any lift."),
    b("week", "Full week", "check", Math.min(1, nFull), 1, nFull ? `Every session in one week. You've done it ${nFull === 1 ? "once" : nFull + " times"}.` : "Every planned session in one week."),
    b("pair", "Two full weeks", "move", pair, 2, "Two full weeks back to back."), b("run", "8 in a row", "flame", streakS().best, 8, "8 sessions without losing one. Rest days don't break it."),
    b("s25", "25 workouts", "plate", C.days.length, 25, "25 training days in your log."), b("sh", "Shoulders up 10%", "up", gain, 10, "10% stronger than your first weeks. Wide shoulders make the V.", "%"),
    b("pull", `Pulldown ${wt(70)}`, "Pull", topFor("Lat pulldown", 6), 70, "Lat pulldown for 6 clean reps or more.", " kg"), b("sq", `Squat ${wt(60)}`, "Lower", topFor("Squat", 6), 60, "Squat for 6 clean reps or more.", " kg"),
    b("waist", "Waist down 2 cm", "tape", w ? -w.d : 0, 2, "Measured at the belly button, same morning each week.", " cm"), b("v", "Full V", "vee", l.x >= BLOCK * l.of ? BLOCK : l.n - 1, BLOCK, "All 13 levels. Finish the plan and it's yours.")];
}

// ---------------------------------------------------------------- drawings
const shield = (n, c = "") => `<span class="shield ${c}"><svg viewBox="0 0 40 36" aria-hidden="true"><path fill="currentColor" d="M5 1h30a4 4 0 0 1 3.900 5L32.500 30a6 6 0 0 1-5.800 4.500H13.300A6 6 0 0 1 7.500 30L1.100 6A4 4 0 0 1 5 1z"/></svg><b>${n}</b></span>`;
const badgeI = (b, xl) => `<i class="bdg${b.got ? " got" : ""}${xl ? " xl" : ""}">${G[b.ic]}</i>`;
const ringN = (n, of) => { const c = 2 * Math.PI * 13, g = of > 1 ? 5 : 0, a = c / of; return `<svg class="ring" viewBox="0 0 34 34" aria-hidden="true">${Array.from({ length: of }, (_, i) => `<circle cx="17" cy="17" r="13" class="${i < n ? "on" : ""}" stroke-dasharray="${(a - g).toFixed(2)} ${(c - a + g).toFixed(2)}" transform="rotate(${-90 + 360 / of * i + 360 * g / 2 / c} 17 17)"/>`).join("")}</svg>` };
function vArt({ labels = true, from } = {}) { // 13 levels as a V: narrow waist at the bottom, wide shoulders at the top
  const l = xpLevel(), x = l.x, LV = l.of, B = block(), H = BLOCK * 20, cx = labels ? 104 : 160, max = labels ? 200 : 300, tx = 216, part = (v, i) => Math.max(0, Math.min(1, v / LV - i)); let s = "", dl = .35;
  for (let i = 0; i < BLOCK; i++) {
    const w = max * (.3 + .7 * i / 12), y = H - (i + 1) * 20 + 4, fr = part(x, i), f0 = from == null ? fr : Math.min(fr, part(from, i));
    s += `<rect class="f" x="${cx - w / 2}" y="${y}" width="${w}" height="14" rx="7"/>`;
    if (fr) { s += `<rect class="g${f0 < fr ? " vg" : ""}" ${f0 < fr ? `style="--from:${f0 / fr};animation-delay:${dl}s"` : ""} x="${cx - w * fr / 2}" y="${y}" width="${w * fr}" height="14" rx="${Math.min(7, w * fr / 2)}"/>`; if (f0 < fr) dl += .3 }
    if (i === l.n - 1) s += `<rect class="now" x="${cx - w / 2 - 3}" y="${y - 3}" width="${w + 6}" height="20" rx="10"/>`;
  }
  const lab = (i, a, b) => { const y = H - i * 20 + 11; return `<text class="t" x="${tx}" y="${y - 3}">${a}</text><text x="${tx}" y="${y + 13}">${b}</text>` };
  return `<svg class="v" viewBox="0 -8 320 ${H + (labels ? 24 : 12)}" role="img" aria-label="Level ${l.n} of ${BLOCK}, ${l.in} of ${LV} XP">${s}${labels ? (l.n < 11 ? lab(13, "Level 13", esc(shortDate(B.end))) : "") + lab(l.n, "Level " + l.n, `${l.in} of ${LV} XP`) + (l.n > 3 ? lab(1, "Level 1", esc(shortDate(B.from))) : "") : ""}</svg>`;
}
function loadArt(e, kg, ref) { // what the bar or the stack should look like before you lift
  const u = unit(), v = toU(kg);
  if (e.eq === "barbell" || e.eq === "ez bar") {
    const bar = e.eq === "ez bar" ? (u === "lb" ? 25 : 10) : barOf(), r = platesFor(v, bar, u), top = PLATES[u][0]; let x = 84, s = "";
    r.out.forEach(p => { const h = Math.round(24 + 54 * Math.sqrt(p / top)), w = p <= 5 ? 7 : 11, a = `width="${w}" height="${h}" rx="3" fill="${PLATE_COL[p] || "#888"}" stroke="rgba(0,0,0,.35)" y="${45 - h / 2}"`; if (x - w < 24) return; s += `<rect x="${x - w}" ${a}/><rect x="${320 - x}" ${a}/>`; x -= w + 2 });
    const near = !r.under && Math.abs(r.load - v) > .01 ? ` · loads ${fmt(r.load)}` : "";
    return `<svg viewBox="0 0 320 90" role="img" aria-label="Loaded bar"><rect x="22" y="42" width="276" height="6" rx="3" fill="var(--steel)"/><rect x="85" y="38" width="5" height="14" rx="2" fill="var(--steel)"/><rect x="230" y="38" width="5" height="14" rx="2" fill="var(--steel)"/>${s}</svg><p class="num">${r.under ? `Less than the ${bar} ${u} bar` : `${r.out.length ? `Each side: ${r.out.map(fmt).join(" + ")} ${u}` : "Just the bar"} · ${bar} ${u} bar${near}`}</p>`;
  }
  if (e.eq === "cable" || e.eq === "machine") { const n = 24, st = wStep(), per = Math.max(st, Math.ceil(Math.max(toU(ref || kg), 1) * 1.5 / n / st) * st), on = Math.min(n, Math.round(v / per)); return `<svg viewBox="0 0 320 64" role="img" aria-label="Weight stack">${Array.from({ length: n }, (_, i) => `<rect x="${(14 + i * 12.2).toFixed(1)}" y="${i < on ? 8 : 16}" width="9.4" height="${i < on ? 48 : 40}" rx="3" fill="${i < on ? "var(--steel)" : "var(--s2)"}"/>`).join("")}</svg><p class="num">Pin at ${wt(kg)}</p>` }
  return e.eq === "dumbbell" || e.eq === "kettlebell" ? `<p class="num">${wt(kg)}${e.eq === "dumbbell" ? " in each hand" : ""}</p>` : "";
}

// ---------------------------------------------------------------- the path
const dayIcon = i => { const p = activePlan(), s = p && p.days[i] && p.days[i].short || ""; return G[s.split(" ")[0]] || G.lift };
const liveDay = () => { const r = S.live && rById(S.live.rid), p = activePlan(); return r && p && r.plan === p.id ? r.day - 1 : null };
function pathMap() {
  const B = block(), p = B.p, W = planWeek(), t = today(), mon = monday(t), gym = new Set(gymDays()), out = [], ld = liveDay();
  const logged = k => (S.log[k] || []).some(en => en.sets.length), rest = x => { const z = out[out.length - 1]; if (z && z.t === "rest" && !z.cur && !x.cur) z.n++; else out.push({ t: "rest", n: 1, ...x }) };
  const at = W ? { ...W.at } : {}; if (W && ld != null && !W.done[ld] && at[ld] !== t) { const o = Object.keys(at).find(i => at[i] === t); if (o != null) { if (at[ld]) at[o] = at[ld]; else delete at[o] } at[ld] = t } // the workout that's running is today's stop
  for (let wk = 1; wk <= BLOCK; wk++) {
    const m = addDays(B.from, 7 * (wk - 1)), days = Array.from({ length: 7 }, (_, i) => addDays(m, i)), cur = wk === B.wk ? 1 : 0; out.push({ t: "wk", wk });
    if (wk <= B.wk) {
      const L = weekLog(m), hand = L.ses.filter(s => !s.k), done = {}; L.ses.forEach(s => { if (s.k) (done[s.k] = done[s.k] || []).push(s) });
      const miss = {}; if (p && !cur) { const o = planOrder(p, m).filter(i => !L.ses.some(s => s.i === i)), all = layout(p.days.length, days.filter(k => gym.has(kdate(k).getDay()) && k >= B.start), 0, p.run || 2).filter(k => !done[k]); o.forEach((i, j) => { if (all[j]) miss[all[j]] = i }) }
      if (cur && W) W.order.forEach(i => { const k = W.ideal[i], d = W.done[i]; if (k && k < t && !done[k] && (d ? d.k && d.k > k : true)) miss[k] = i });
      days.forEach(k => {
        const now = k === t, a = { k, wk, cur, now }; let any = false;
        (done[k] || []).forEach(s => { any = true; out.push({ t: "s", st: "done", d: s.i, ...a }) });
        if (now) hand.forEach(s => { out.push({ t: "s", st: "done", d: s.i, hand: 1, ...a, now: false }) });
        if (cur && k >= t) {
          const next = Object.keys(at).filter(i => at[i] === k && !(W && W.done[i]));
          if (next.length) { next.forEach(i => out.push({ t: "s", st: now ? "today" : "next", d: +i, ...a })); any = true }
          else if (!p && now && !done[k]) { out.push({ t: "s", st: "today", d: null, ...a }); any = true }
          else if (!p && k > t) { const left = Math.max(0, S.goals.days - L.n - (done[t] ? 0 : 1)), sl = layout(left, days.filter(x => x > t && gym.has(kdate(x).getDay())), 1, 1); if (sl.includes(k)) { out.push({ t: "s", st: "next", d: null, ...a }); any = true } }
        }
        if (any) return;
        if (miss[k] != null) out.push({ t: "miss", d: miss[k], ...a });
        if (k <= t && logged(k) && !(now && S.live)) { out.push({ t: "x", ...a, now: false }); if (!now) return }
        if (miss[k] != null || (k < B.start && k < t)) return;
        rest({ ...a, past: k < t });
      });
    } else {
      const n = p ? p.days.length : S.goals.days, lead = W && wk === B.wk + 1 ? W.lost : [], base = p ? leadFirst(p.days.map((d, i) => i)) : Array(n).fill(null), o = p ? [...lead, ...base.filter(i => !lead.includes(i))] : base, sl = layout(n, days.filter(k => gym.has(kdate(k).getDay())), 0, p ? p.run || 2 : 1);
      days.forEach(k => { const i = sl.indexOf(k); i >= 0 ? out.push({ t: "s", st: "lock", d: o[i], k, wk }) : rest({ wk, k }) });
    }
    if ([3, 6, 9].includes(wk) && isRecomp()) out.push({ t: "ms", wk, past: wk < B.wk }); if (wk === BLOCK) out.push({ t: "end", wk });
  }
  const amp = wk => 24 + 90 * (wk - 1) / 12; let y = 40, ph = 0;
  out.forEach(s => { const bg = s.now, h = s.t === "wk" ? 66 : bg ? (s.st === "today" ? 226 : 160) : s.t === "rest" ? (s.cur ? 82 : 66) : s.t === "end" ? 170 : s.cur ? 106 : 92; s.y = y + (bg ? (s.st === "today" ? 106 : 88) : h / 2); y += h; if (s.t === "wk") { s.x = 0; return } s.x = Math.round(amp(s.wk) * Math.sin(ph)); ph += .92 });
  const H = y + 30; out.forEach(s => s.y = H - s.y); out.H = H; out.W = W; out.B = B; out.at = at; return out;
}
const dayNm = i => i == null ? "Workout" : dayTitle(dayOf(activePlan(), i));
const whenFar = k => dayDiff(k, today()) < 6 ? whenText(k) : kdate(k).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
const movedTo = i => { const W = planWeek(), d = W.done[i], k = d ? d.k : W.at[i]; return k ? (daysAgo(k) > 0 ? wdName(k, "long") : whenText(k)) : "next week" };
function pathHtml(m) {
  const pts = m.filter(s => s.t !== "wk"), ln = ps => ps.map((p, i) => { if (!i) return `M${180 + p.x} ${p.y}`; const q = ps[i - 1], my = (q.y + p.y) / 2; return `C${180 + q.x} ${my} ${180 + p.x} ${my} ${180 + p.x} ${p.y}` }).join(""), ti = pts.findIndex(s => s.now), H = m.H, ld = liveDay();
  const cap = (s, a, b) => { const left = s.x > 0, r = s.t === "rest" ? 20 : s.t === "x" ? 26 : 34; return `<span class="pcap ${left ? "l" : ""}" style="top:${s.y}px;${left ? `right:calc(50% - ${s.x - r - 12}px)` : `left:calc(50% + ${s.x + r + 12}px)`}"><b>${esc(a)}</b>${b ? `<span>${esc(b)}</span>` : ""}</span>` };
  const pos = s => `left:calc(50% + ${s.x}px);top:${s.y}px`, sh = k => wdName(k);
  const html = s => {
    if (s.t === "wk") return `<div class="wkl${s.wk === m.B.wk ? " on" : ""}" style="top:${s.y}px">Week ${s.wk}</div>`;
    if (s.t === "rest") return `<button class="nd rst${s.past ? " past" : ""}${s.now ? " big" : ""}" style="${pos(s)}" data-rest="${s.now ? "now" : s.k}" aria-label="${s.n > 1 ? s.n + " rest days" : wdName(s.k, "long") + ", rest day"}">${G.ice}</button>${s.now ? `<span class="ulab" style="${pos(s)}"><b>Rest today</b></span>` : s.cur ? cap(s, sh(s.k)) : ""}`;
    if (s.t === "x") return `<button class="nd xtra" style="${pos(s)}" data-k="${s.k}" aria-label="${esc(shortDate(s.k))}, other work logged">${G.lift}</button>${s.cur ? cap(s, s.k === today() ? "Today" : sh(s.k), "Other work") : ""}`;
    if (s.t === "miss") return `<button class="nd miss" style="${pos(s)}" data-miss="${s.cur ? s.d : ""}" data-mk="${s.k}" aria-label="${wdName(s.k, "long")} missed${s.cur ? `. ${esc(dayNm(s.d))} moved to ${esc(movedTo(s.d))}` : ""}">${G.up}</button>${s.cur ? cap(s, sh(s.k), `Moved to ${movedTo(s.d)}`) : ""}`;
    if (s.t === "ms") return `<button class="nd ms${s.past ? " past" : ""}" style="${pos(s)}" data-ms="${s.past ? 1 : 0}" aria-label="Week ${s.wk} waist check-in">${G.tape}</button>`;
    if (s.t === "end") return `<button class="nd end" style="${pos(s)}" data-end aria-label="Finish: ${esc(shortDate(m.B.end))}">${shield(G.star, "end")}</button><span class="ulab" style="left:calc(50% + ${s.x}px);top:${s.y - 6}px"><b>${esc(shortDate(m.B.end))}</b></span>`;
    const nm = dayNm(s.d), go = s.st === "today", live = go && S.live && (s.d == null || s.d === ld), short = s.d == null ? "" : activePlan().days[s.d].name.replace(/^Day \d+ · /, "").split(/ and |, /)[0];
    return `<button class="nd s ${s.st}${s.now ? " big" : ""}" data-s="${s.wk}-${s.d}" data-st="${s.st}" data-d="${s.d == null ? "" : s.d}" data-k="${s.hand ? "" : s.k}" style="${pos(s)}" aria-label="${live ? "Resume " : go ? "Start " : ""}${esc(nm)}, ${s.st === "done" ? (s.hand ? "marked done" : "done " + esc(shortDate(s.k))) : go ? "today" : esc(whenFar(s.k))}">${s.st === "done" ? G.check : dayIcon(s.d)}</button>${go && (!S.live || live) ? `<span class="bub" style="${pos(s)}" aria-hidden="true"><i>${live ? "RESUME" : "START"}</i></span>` : ""}${go && s.d != null ? `<button class="ulab" style="${pos(s)}" data-see="${s.d}" aria-label="See ${esc(nm)}"><b>${esc(nm)}</b>${I.chev}</button>` : s.now ? `<span class="ulab" style="${pos(s)}"><b>${esc(nm)}</b></span>` : s.cur ? cap(s, s.hand ? "Marked done" : sh(s.k), short) : ""}`;
  };
  return `<div class="path" style="height:${H}px"><svg class="trk" width="360" height="${H}" viewBox="0 0 360 ${H}" aria-hidden="true"><path class="t0" d="${ln(pts)}"/><path class="t1" d="${ln(pts.slice(0, ti + 1))}"/></svg>${m.slice().reverse().map(html).join("")}</div>`;
}
const weekCount = () => { const L = weekLog(monday(today())), p = activePlan(); return { n: L.n, of: p ? p.days.length : S.goals.days } };
function hudHTML() {
  const s = streakS(), l = xpLevel(), c = weekCount();
  return `<button id="hstreak" aria-label="Streak: ${plural(s.run, "session")} in a row"><span class="fl">${G.flame}</span><b>${s.run}</b></button>
    <button class="lv" id="hlevel" aria-label="Level ${l.n}, ${l.in} of ${l.of} XP">${shield(l.n)}<span class="xb"><u style="width:${l.in / l.of * 100}%"></u></span></button><button id="hweek" aria-label="${c.n} of ${c.of} sessions this week">${ringN(Math.min(c.of, c.n), c.of)}<b>${c.n}<small>/${c.of}</small></b></button><button class="gearb" id="hgear" aria-label="Settings">${G.gear}</button>`;
}
function openToday() { const b = topS().body.querySelector(".nd.big"); if (b) b.click() }
const centerY = s => { const n = s.body.querySelector(".nd.big"); return n ? Math.max(0, n.offsetTop - (s.scroll.clientHeight - (s.dock ? s.dock.parentNode.offsetHeight : 0)) * .55 + 40) : 0 };
const PathScreen = {
  title: "Path", cls: "pathscr", dock: true, hud: true, home: s => s.scroll.scrollTo({ top: centerY(s), behavior: calm() ? "auto" : "smooth" }),
  render(s) {
    const m = pathMap(), W = m.W, old = s.body.querySelector(".nd.big"), y0 = old ? old.offsetTop - s.scroll.scrollTop : null, was = {};
    s.body.querySelectorAll("[data-s]").forEach(b => was[b.dataset.s] = [b.offsetLeft, b.offsetTop - (old ? old.offsetTop : 0)]);
    s.nav.innerHTML = hudHTML();
    const h = !W ? "Your path" : W.isToday ? `Today: ${dayNm(W.next)}` : W.doneToday != null ? "Done for today" : "Rest today";
    s.body.innerHTML = `<h1 class="vh">${esc(h)}</h1>${pathHtml(m)}`;
    const now = s.body.querySelector(".nd.big"), stay = y0 != null && !s.recenter && old;
    if (now) s.scroll.scrollTop = stay ? now.offsetTop - y0 : centerY(s);
    if (s.flip && !calm()) s.body.querySelectorAll("[data-s]").forEach(b => { const o = was[b.dataset.s]; if (!o || !now) return; const dx = o[0] - b.offsetLeft, dy = o[1] - (b.offsetTop - now.offsetTop); if (Math.abs(dx) + Math.abs(dy) > 4) b.animate([{ transform: `translate(calc(-50% + ${dx}px),calc(-50% + ${dy}px))` }, { transform: "translate(-50%,-50%)" }], { duration: 650, easing: "cubic-bezier(.2,.8,.2,1)" }) });
    s.flip = s.recenter = false;
    const tt = s.el.querySelector(".totoday") || s.el.appendChild(Object.assign(document.createElement("button"), { className: "totoday" }));
    tt.innerHTML = `${G.up}<span>Today</span>`; tt.setAttribute("aria-label", "Back to today"); tt.onclick = () => s.def.home(s);
    const chk = () => { const n = s.body.querySelector(".nd.big"); if (!n) return; const y = n.offsetTop - s.scroll.scrollTop, off = y < 60 || y > s.scroll.clientHeight - 120; tt.classList.toggle("on", off); tt.classList.toggle("dn", y > 0) };
    if (!s.watch) { s.watch = 1; s.scroll.addEventListener("scroll", chk, { passive: true }) } chk();
    const t = recompTargets(), hb = S.habits && S.habits[today()] || {}, hab = isRecomp() ? [["steps", G.steps, shortNum(t.steps), `${t.steps.toLocaleString("en")} steps`], ["protein", G.food, `${t.lo}–${t.hi} g`, `${t.lo} to ${t.hi} grams of protein`]] : [];
    s.dock.innerHTML = `${installHint()}${S.live ? `<button class="livebar" id="resume"><span class="pulse"></span><div class="main"><div class="nm">${esc(S.live.name.replace(/^Day \d+ · /, ""))}</div></div><b class="clock num">${clockText(Date.now() - S.live.start)}</b><span class="pillb">Resume</span></button>` : ""}
      <div class="hstrip">${hab.map(([k, ic, a, l]) => `<button role="checkbox" aria-checked="${!!hb[k]}" data-habit="${k}" aria-label="${l}">${hb[k] ? G.check : ic}<span class="num">${a}</span></button>`).join("")}<button id="logother" aria-label="Log something else">${I.plus}<span>${hab.length ? "Log other" : "Log something else"}</span></button></div>`;
    const q = x => s.nav.querySelector(x), d = x => s.dock.querySelector(x);
    q("#hstreak").onclick = streakSheet; q("#hlevel").onclick = () => push(JourneyScreen()); q("#hweek").onclick = () => push(WeekScreen()); q("#hgear").onclick = () => push(SettingsScreen());
    if (d("#resume")) d("#resume").onclick = openWorkout; d("#logother").onclick = () => openLibrary(true); bindHabits(s.dock); bindHint({ body: s.dock });
    const on = (sel, f) => s.body.querySelectorAll(sel).forEach(b => b.onclick = () => { haptic(8); f(b) });
    on("[data-s]", b => {
      const st = b.dataset.st, i = b.dataset.d === "" ? null : +b.dataset.d, k = b.dataset.k;
      if (st === "done") return k ? push(DayScreen(k)) : push(PlanDayScreen(i));
      if (st === "today") return S.live && (i == null || liveDay() === i) ? openWorkout() : i == null ? startAny() : startPlanDay(i);
      nodeSheet(i, k);
    });
    on("[data-see]", b => push(PlanDayScreen(+b.dataset.see))); on(".nd.xtra", b => push(DayScreen(b.dataset.k))); on("[data-rest]", b => restSheet(b.dataset.rest));
    on("[data-miss]", b => missSheet(b.dataset.miss, b.dataset.mk)); on("[data-ms]", b => +b.dataset.ms ? push(MeasureScreen()) : checkinSheet()); on("[data-end]", () => push(JourneyScreen()));
  }
};
const pathS = () => stacks.path.list[0];
function flipPath(fn) { const s = pathS(); s.flip = true; fn() }
function startAny() { // no weekly plan: a routine if there are any, otherwise an empty workout
  const rs = S.routines.filter(r => r.items.length); if (!rs.length) return startWorkout(null);
  const nx = nextRoutine();
  openSheet(`<h3>Start a workout</h3><div class="list">${[nx, ...rs.filter(r => r !== nx)].slice(0, 6).map(r => `<button class="opt two" data-r="${r.id}"><span><b>${esc(r.name)}</b><small>${esc(routineMeta(r))}</small></span></button>`).join("")}</div><button class="btn ghost" id="wempty">Start empty workout</button>`, sh => {
    sh.querySelectorAll("[data-r]").forEach(b => b.onclick = () => { closeSheet(); startWorkout(b.dataset.r) }); sh.querySelector("#wempty").onclick = () => { closeSheet(); startWorkout(null) };
  });
}
function nodeSheet(i, k) {
  if (i == null) { openSheet(`<h3>${esc(cap1(whenFar(k)))}</h3><p class="sub">A training day toward your goal of ${S.goals.days} a week. Any day works.</p><button class="btn ghost" id="nclose">Close</button>`, sh => sh.querySelector("#nclose").onclick = closeSheet); return }
  const W = planWeek(), r = dayOf(W.p, i), here = monday(k) === monday(today()) && !S.live;
  openSheet(`<h3>${esc(dayTitle(r))}</h3><p class="sub num">${esc(cap1(whenFar(k)))} · ${esc(rxMeta(r.items).split(" · ").pop())} · ${plannedXP(r.items)} XP</p><button class="btn ghost" id="nsee">See the ${r.items.length} exercises</button>${here ? `<button class="btn quiet" id="nnow">Do it today instead</button>` : ""}`, sh => {
    sh.querySelector("#nsee").onclick = () => { closeSheet(); push(PlanDayScreen(i)) }; const n = sh.querySelector("#nnow"); if (n) n.onclick = () => { closeSheet(); startPlanDay(i) };
  });
}
function restSheet(k) {
  const W = planWeek(), now = k === "now", sk = now && S.plan && S.plan.skip === today();
  openSheet(`<div class="sico ice">${G.ice}</div><h3>${now ? "Rest today" : "Rest day"}</h3><p class="sub">Muscle grows between sessions. Rest freezes your streak, so it can't break here.</p>${sk ? `<button class="btn ghost" id="runskip">Move it back to today</button>` : now && W && W.rem.length && !S.live ? `<button class="btn ghost" id="rnow">Do ${esc(dayNm(W.next))} today</button>` : ""}<button class="btn quiet" id="rclose">Close</button>`, sh => {
    const q = x => sh.querySelector(x); q("#rclose").onclick = closeSheet; if (q("#runskip")) q("#runskip").onclick = () => { closeSheet(); skipToday(false) }; if (q("#rnow")) q("#rnow").onclick = () => { closeSheet(); startPlanDay(W.next) };
  });
}
function missSheet(i, k) {
  const W = planWeek(), was = wdName(k, "long");
  openSheet(i === "" || !W ? `<h3>A session short</h3><p class="sub">This week ended without this one. The streak started again after it.</p><button class="btn ghost" id="mclose">Close</button>`
    : `<h3>${was} was missed</h3><p class="sub num">${esc(dayNm(+i))} moved to ${esc(movedTo(+i))}. ${esc(W.lost.length ? weekNote(W) : "Everything still fits this week.")} Your streak is safe${W.lost.length ? " until Sunday" : ""}.</p><button class="btn ghost" id="mclose">Close</button>`, sh => sh.querySelector("#mclose").onclick = closeSheet);
}
function skipToday(on) { flipPath(() => { if (on) setPlan({ skip: today() }); else { delete S.plan.skip; save() } }); if (on) toast("Moved. Your streak is safe", ["Undo", () => skipToday(false)]) }
function cantSheet(i) {
  const was = S.plan, had = !!S.plan; S.plan = Object.assign({ id: activePlan().id }, S.plan, { skip: today() }); COACH = null; const W = planWeek(), to = W.at[i] ? whenText(W.at[i]) : "next week", note = W.lost.length ? weekNote(W) : "Everything still fits this week.";
  if (had) S.plan = was; else delete S.plan; COACH = null; // only a preview until it's confirmed
  openSheet(`<h3>Move ${esc(dayNm(i).toLowerCase())} to ${esc(to)}?</h3><p class="sub num">${esc(note)} Your streak is safe${W.lost.length ? " until Sunday" : ""}.</p><button class="btn" id="cgo">Move to ${esc(to)}</button><button class="btn quiet" id="ckeep">Keep it today</button>`, sh => {
    sh.querySelector("#ckeep").onclick = closeSheet; sh.querySelector("#cgo").onclick = () => { closeSheet(); switchTab("path", { keep: true }); popToRoot("path"); skipToday(true) };
  });
}
function streakSheet() {
  const s = streakS();
  openSheet(`<div class="sico fire">${G.flame}</div><h3>${plural(s.run, "session")} in a row</h3><p class="sub num">Your best is ${s.best}.</p><div class="list">${[["Finish a session", "+1"], ["Planned rest day", "Frozen"], ["Missed day that still fits the week", "Frozen"], ["Other work you log", "No change"], ["Week ends a session short", "Back to 0"]].map(x => `<div class="opt">${x[0]}<span class="mute" style="margin-left:auto">${x[1]}</span></div>`).join("")}</div><button class="btn ghost" id="sclose">Close</button>`, sh => sh.querySelector("#sclose").onclick = closeSheet);
}
function openLibrary(other, muscle) { F.q = ""; F.group = "All"; F.equip = "Any"; F.muscle = muscle || ""; push(LibraryScreen(other)) }

// ---------------------------------------------------------------- this week
const WeekScreen = () => ({ title: "This week", back: backLabel(), render(s) {
  const W = planWeek(), t = today(), mon = monday(t), L = weekLog(mon), c = weekCount();
  const days = Array.from({ length: 7 }, (_, i) => addDays(mon, i)), logged = k => (S.log[k] || []).some(en => en.sets.length);
  const row = k => {
    const dd = `<span class="d">${wdName(k)}<b class="num">${+k.slice(8)}</b></span>`, ds = L.ses.filter(x => x.k === k).map(x => ({ i: x.i, done: 1 })).concat(W ? W.keep.filter(i => W.at[i] === k).map(i => ({ i })) : []), cls = `row pd${k === t ? " today" : ""}`;
    if (!ds.length) { const mv = W && W.moved.find(i => W.ideal[i] === k); return logged(k) ? `<button class="${cls}" data-day="${k}">${dd}<div class="main"><div class="nm">Other work</div><div class="meta">Off the plan, in your history</div></div>${I.chev}</button>` : `<div class="${cls}">${dd}<div class="main"><div class="nm mute">${mv != null ? `Missed, moved to ${esc(movedTo(mv))}` : "Rest"}</div></div></div>` }
    return ds.map(x => `<button class="${cls}" ${x.done ? `data-day="${k}"` : `data-pday="${x.i}"`}>${dd}<div class="main"><div class="nm">${esc(dayNm(x.i))}</div></div>${x.done ? `<span class="okc">${G.check}</span>` : ""}${I.chev}</button>`).join("");
  };
  s.body.innerHTML = `<h1 class="large num">${c.n} of ${c.of} done this week</h1><p class="sub num" id="wnote">${esc(W ? weekNote(W) : `Train any ${S.goals.days} days.`)}</p>
    <div class="list" style="margin-top:14px">${days.map(row).join("")}</div>
    ${W ? `<div class="sec">All ${W.n} sessions</div>${tracker(W)}` : ""}
    <div class="sec">Change it</div><div class="list"><button class="opt" id="pset">Plan, gym days and steps<span class="val2">${W ? esc(W.p.name) : "No plan"}</span>${I.chev}</button><button class="opt" id="rall">My routines<span class="val2 num">${S.routines.length}</span>${I.chev}</button></div>`;
  s.body.querySelectorAll("[data-day]").forEach(b => b.onclick = () => push(DayScreen(b.dataset.day))); bindTracker(s.body);
  s.body.querySelector("#pset").onclick = planSheet; s.body.querySelector("#rall").onclick = () => push(RoutinesScreen());
} });

// ---------------------------------------------------------------- finishing a workout
function FinishScreen(f) { // f: {ses, x0, plan day or null, full, vol, prs}
  return { title: "Finished", hideTabs: true, dock: true, cls: "donescr", live: false, render(s) {
    const a = xpLevel(f.x0), b = xpLevel(), xp = b.x - f.x0, up = b.n > a.n, st = streakS(), c = weekCount(), W = planWeek(), nm = f.ses.name.replace(/^Day \d+ · /, "").split(/ and |, /)[0], plan = f.day != null;
    const prs = f.prs.slice(0, 4), left = b.of - b.in;
    s.body.innerHTML = `<div class="done-pg"><h1>${up ? `Level ${b.n}` : `${esc(nm)}, done`}</h1><p class="sub num">${up ? `${esc(nm)}, done. ` : ""}${!plan && !xp ? "Saved to your history. Your path and streak stay as they were." : b.x >= BLOCK * b.of ? "The V is full." : `${left} XP to level ${Math.min(BLOCK, b.n + 1)}`}</p>
      <div class="vwin${up ? " lvup" : ""}">${vArt({ labels: false, from: f.x0 })}${up ? `<div class="burst">${Array.from({ length: 14 }, (_, i) => `<i style="--a:${i * 360 / 14}deg"></i>`).join("")}</div>` : ""}</div>
      <div class="tiles"><div class="t1"><b class="num" id="xpup" data-to="${xp}">+${xp}</b><span>XP</span></div><div class="t2"><b class="num">${G.flame}${st.run}</b><span>${f.counted ? "In a row" : "Streak held"}</span></div><div class="t3"><b class="num">${ringN(Math.min(c.of, c.n), c.of)}${c.n}/${c.of}</b><span>This week</span></div></div>
      ${prs.length ? `<div class="prs">${prs.map(p => `<button class="prb" data-prog="${esc(p.name)}"><i class="bdg got">${G.star}</i><span class="m"><b>${esc(nick(p.name))}</b><span>New record, ${esc(prText(p))}</span></span><b class="num pv2">${esc(setText(p.x, false))}</b></button>`).join("")}</div>` : ""}
      <p class="sub num fin2">${durText(f.ses.dur)} · ${plural(f.ses.sets, "set")}${f.vol ? ` · ${kgs(f.vol * uf())} lifted` : ""}${W ? `<br>Next: ${esc(dayNm(W.next))}, ${esc(whenText(W.nextK))}` : ""}</p>
      ${f.items ? `<button class="link" id="fsave">Save as a routine</button>` : ""}</div>`;
    s.dock.innerHTML = `<button class="btn" id="fgo">Continue</button>`; bindProg(s.body);
    s.dock.querySelector("#fgo").onclick = () => { const p = pathS(); p.recenter = p.flip = true; p.dirty = true; const t = tab; if (t !== "path") { popToRoot(t); switchTab("path", { keep: true }) } else pop() };
    const sv = s.body.querySelector("#fsave"); if (sv) sv.onclick = () => newRoutineSheet(f.items);
    if (xp && !calm()) { const e = s.body.querySelector("#xpup"), t0 = performance.now(); (function st2(t) { const p = Math.max(0, Math.min(1, (t - t0 - 250) / 700)); e.textContent = "+" + Math.round(xp * (1 - (1 - p) ** 3)); if (p < 1) requestAnimationFrame(st2) })(t0) }
  } };
}

// ---------------------------------------------------------------- Progress
const rowTo = (id, ic, a, c = "", sub = "") => `<button class="row nav2" id="${id}"><i class="ri">${G[ic]}</i><div class="main"><div class="nm">${a}</div>${sub ? `<div class="meta wrap">${sub}</div>` : ""}</div>${c !== "" ? `<span class="val2 num">${c}</span>` : ""}${I.chev}</button>`;
const figPair = (paint, extra = "") => `<div class="figs"><figure><svg viewBox="16 2 68 186" role="img" aria-label="Front">${paint(FIG.front)}</svg><figcaption>Front</figcaption></figure><figure><svg viewBox="16 2 68 186" role="img" aria-label="Back">${paint(FIG.back)}</svg><figcaption>Back</figcaption></figure></div>${extra}`;
const growKey = () => `<div class="keyrow">${[["improving", "Stronger"], ["flat", "Flat"], ["declining", "Slipping"], ["untrained", `${LIFT_DAY_GAP}+ days off`], ["new", "New"]].map(([k, l]) => `<span>${stDot(k)}${l}</span>`).join("")}</div>`;
const gearAct = () => ({ label: "Settings", icon: G.gear, fn: () => push(SettingsScreen()) });
const ProgressHome = {
  title: "Progress", action: { label: "Settings", icon: G.gear, fn: () => push(SettingsScreen()) }, render(s) {
    const C = coach(), q = id => s.body.querySelector(id), l = xpLevel();
    if (!C.days.length) { s.body.innerHTML = `<h1 class="large">Am I growing?</h1><div class="card empty"><b>Log your first workout to find out</b><p>Your strength trend, records and body map show up here, worked out from the sets you log.</p><button class="btn" id="go">Go to today</button></div>`; q("#go").onclick = () => switchTab("path", { keep: true }); return }
    const v = verdict(), now = span7(0), prev = span7(7), g = bodyGrowth(), w = bodyTrend("waist"), areas = GROUPS6().map(areaStatus), cw = weeksFrom(monday(today()), monday(today())).map(cardioWeek)[0];
    const delta = (a, b, pct) => { if (!b && !a) return "–"; if (!b && pct) return "new"; const d = pct ? Math.round((a / b - 1) * 100) : a - b; return d ? `${d > 0 ? "+" : "−"}${Math.abs(d)}${pct ? "%" : ""}` : "same" };
    const stat = (val, lab, d) => `<div><b class="num">${val}</b><span>${lab}</span><small class="num">${d}</small></div>`;
    s.body.innerHTML = `<h1 class="large q">Am I growing?</h1><div class="verdict"><div class="big num ${v.cls || ""}">${v.big}</div><div class="vl">${esc(v.line)}</div><div class="sub num">${esc(v.more)}</div></div>
      ${figPair(g.paint, growKey())}
      <div class="list" style="margin-top:20px">${rowTo("journey", "vee", "V-taper, 13 weeks", "Level " + l.n)}${rowTo("seebody", "body", "Muscles", `${g.up} of ${ALL_MUSCLES.length} up`)}${rowTo("charts", "lift", "Lifts and volume", liftList().length)}${rowTo("recs", "star", "Records", C.prs.length)}${rowTo("measure", "tape", "Waist and weight", w ? `${fmt(w.now)} cm` : "Add")}${rowTo("cardio", "heart", "Cardio and abs", `${cw} min`)}</div>
      <div class="sec">Strength by muscle<small>4 weeks</small></div><div class="list" id="areas">${areas.slice().sort((a, b) => (b.st === "improving") - (a.st === "improving") || b.pct - a.pct).map(areaRow).join("")}</div>
      <div class="sec">Last 7 days<small>vs the 7 before</small></div><div class="trio">${stat(now.sets, "Sets", delta(now.sets, prev.sets))}${stat(shortNum(now.vol * uf()), `Volume, ${unit()}`, delta(now.vol, prev.vol, 1))}${stat(now.prs.length, "Records", delta(now.prs.length, prev.prs.length))}</div>
      ${now.prs.length ? `<div class="list" id="wins">${now.prs.slice(0, 3).map(prRow).join("")}</div>` : ""}`;
    bindAreas(s.body); bindProg(s.body); s.body.querySelectorAll("svg [data-m]").forEach(p => p.addEventListener("click", () => { haptic(5); push(MuscleScreen(p.dataset.m)) }));
    q("#journey").onclick = () => push(JourneyScreen()); q("#seebody").onclick = () => push(BodyScreen()); q("#charts").onclick = () => push(ChartsScreen()); q("#recs").onclick = () => push(RecordsScreen()); q("#measure").onclick = () => push(MeasureScreen()); q("#cardio").onclick = () => push(CardioScreen());
  }
};
const JourneyScreen = () => ({ title: "V-taper", back: backLabel(), render(s) {
  const l = xpLevel(), B = block(), g = goalState(), proj = projections().filter(p => p.gain >= .01).slice(0, 4), q = id => s.body.querySelector(id), W = planWeek(), wx = B.p ? B.p.days.reduce((a, d) => a + plannedXP(d.items), 0) : l.of;
  const end = l.x + (W ? W.keep.reduce((a, i) => a + plannedXP(dayOf(B.p, i).items), 0) : 0) + (BLOCK - B.wk) * wx, max = BLOCK * l.of;
  s.body.innerHTML = `<h1 class="large num">Level ${l.n} of ${BLOCK}</h1><p class="sub num">Week ${B.wk} of ${BLOCK}. ${l.x >= max ? "The V is full." : `${l.of - l.in} XP to level ${Math.min(BLOCK, l.n + 1)}.`} A level is about one full week.</p>
    <div class="vbox">${vArt()}</div>
    <p class="sub num">${end >= max ? `Keep every session from here and the V is full by ${esc(shortDate(B.end))}.` : `Keep every session from here and you finish on ${big(end)} of ${big(max)} XP by ${esc(shortDate(B.end))}.`}</p>
    <div class="sec">Is it working?${g ? '<button class="link" id="gedit">Edit goal</button>' : ""}</div><p class="sub">XP counts the work. These show the result.</p>
    ${g ? `<div id="goalbox"><div class="ghead"><b>${esc(g.def.name)}</b><span class="num">${Math.round(g.done * 100)}%</span></div>${meter(g.done, "Goal progress")}<div class="sub num">${esc(g.eta)}</div><div class="glist">${g.rows.map(r => `<button class="grow2" data-area="${r.g}"><span>${r.g}</span>${meter(r.got, r.g)}<span class="num">Strength ${r.a.level.n} of ${Math.floor(r.to + 1e-6)}</span></button>`).join("")}</div><p class="cap">One strength step is 2.5% stronger than your first weeks.</p></div>`
      : `<div class="list"><button class="row" id="gset"><div class="main"><div class="nm">Choose a physique goal</div><div class="meta wrap">Every record then moves a progress bar toward it</div></div>${I.chev}</button></div>`}
    <div class="sec">In 3 months<small>${esc(shortDate(addDays(today(), 91)))}</small></div><div id="proj">${recompProjection()}${proj.length ? `<div class="list">${proj.map(p => `<button class="row" data-prog="${esc(p.L.name)}"><div class="main"><div class="nm">${esc(nick(p.L.name))}</div><div class="meta num">Est. 1RM ${wt(r1(p.now))} now</div></div><span class="rt num"><b>${fmt(Math.round(toU(p.to)))} ${unit()}</b><small>${pctText(p.gain)}</small></span>${I.chev}</button>`).join("")}</div><p class="cap">If you keep your current pace. Gains slow down, so this assumes 70% of it. An estimate, not a promise.</p>` : `<p class="sub">Log a lift 4 times over 3 weeks and this shows where it's heading.</p>`}</div>
    <div class="sec">What earns XP</div><div class="list">${[["A planned set, in its rep range", XP_SET], ["A planned set that falls short", XP_SHORT], ["A cardio minute", 1], ["Finishing the whole session", XP_FULL], ["Heavier weight, extra sets, warm-ups", 0]].map(x => `<div class="opt">${x[0]}<b class="num xv${x[1] ? "" : " z"}">${x[1] ? "+" + x[1] : 0}</b></div>`).join("")}</div>`;
  bindAreas(s.body); bindProg(s.body); if (q("#gset")) q("#gset").onclick = goalSheet; if (q("#gedit")) q("#gedit").onclick = goalSheet;
} });
const MeasureScreen = () => ({ title: "Waist and weight", back: backLabel(), render(s) {
  const c = checkins(), ch = (k, lab, f, u) => { const pts = c.filter(x => +x[k]).map(x => ({ k: x.k, v: f(+x[k]) })); return pts.length > 1 ? `<div class="sec">${lab}<small class="num">${esc(signed(pts[pts.length - 1].v - pts[0].v, u))}</small></div><div class="chartbox">${lineChart(pts, "v", k)}</div>` : "" };
  s.body.innerHTML = `<h1 class="large">Waist and weight</h1>${ch("waist", "Waist", v => v, "cm")}${ch("kg", "Weight", v => r1(toU(v)), unit())}${recompHTML() || `<p class="sub">Check in once a week, same morning, to see the trend.</p>`}<button class="btn ghost" data-checkin style="margin-top:16px">Add a check-in</button>`;
  bindRecomp(s.body);
} });
const cardioWeek = mon => Array.from({ length: 7 }, (_, i) => cardioMin(addDays(mon, i))).reduce((a, b) => a + b, 0);
const weekBars = (vals, labels, max, unitLab) => `<div class="weeks" role="img" aria-label="${esc(unitLab)}: ${vals.join(", ")}">${vals.map((n, i) => `<div class="${i === vals.length - 1 ? "cur" : ""}"><b class="num">${n}</b><i style="height:${Math.max(4, Math.min(1.3, n / (max || 1)) * 64)}px"></i>${esc(labels[i])}</div>`).join("")}</div>`;
const CardioScreen = () => ({ title: "Cardio and abs", back: backLabel(), render(s) {
  const t = monday(today()), ws = weeksFrom(addDays(t, -35), t), v = ws.map(cardioWeek), p = activePlan(), items = p ? p.days.flatMap((d, i) => dayOf(p, i).items.map(it => ({ it, i }))) : [], car = items.filter(x => exOf(x.it.ex).kind === "c"), goal = car.reduce((a, x) => a + (+x.it.min || 0), 0) || S.goals.cardio * S.goals.days;
  const core = [...new Set([...items.filter(x => GROUP_OF[exOf(x.it.ex).m[0]] === "Core").map(x => x.it.ex), ...groupLifts("Core").filter(L => GROUP_OF[L.e.m[0]] === "Core").map(L => L.name)])], recent = recentNames(40).filter(n => exOf(n).kind === "c"), cs = [...new Set([...car.map(x => x.it.ex), ...recent])].slice(0, 5);
  s.body.innerHTML = `<h1 class="large">Cardio and abs</h1><div class="sec">Minutes a week<small class="num">${p && car.length ? "Plan" : "Goal"}: ${goal}</small></div>${weekBars(v, ws.map((w, i) => i === ws.length - 1 ? "Now" : shortDate(w)), Math.max(goal, ...v), "Cardio minutes per week")}
    <div class="sec">Cardio</div><div class="list">${(cs.length ? cs : ["Walking, treadmill", "Jump rope"]).map(n => { const x = car.find(c2 => c2.it.ex === n); return exRow(exOf(n), "", x ? `${dayTitle(dayOf(p, x.i))} · ${x.it.min} min` : "Tap to log minutes") }).join("")}</div>
    <div class="sec">Abs<small>${esc(areaStatus("Core").label)}</small></div><div class="list">${core.length ? core.map(n => exRow(exOf(n))).join("") : ""}${areaRow(areaStatus("Abs"))}</div>`;
  bindExRows(s.body); bindAreas(s.body);
} });

// ---------------------------------------------------------------- Coach: the weekly review
function leadFirst(order) { const l = S.plan && S.plan.lead; return l != null && order.includes(l) ? [l, ...order.filter(i => i !== l)] : order }
function oftenMissed() { // the plan day lost most in the last 4 finished weeks, if it was lost at least twice
  const p = activePlan(), B = block(); if (!p) return null; const now = monday(today()), n = {};
  weeksFrom(B.first, addDays(now, -7)).slice(-4).forEach(w => { const L = weekLog(w); if (L.need >= p.days.length) p.days.forEach((d, i) => { if (!L.ses.some(x => x.i === i)) n[i] = (n[i] || 0) + 1 }) });
  const x = Object.entries(n).sort((a, b) => b[1] - a[1])[0]; return x && x[1] >= 2 ? { i: +x[0], n: x[1] } : null;
}
function coachFix() { // the one thing to change this week
  const p = activePlan(), C = coach(), gap = C.last ? daysAgo(C.last) : 0, W = planWeek();
  if (!p) return weekAction();
  const start = { cta: S.live ? "Resume workout" : `Start ${dayNm(W.next).split(/ and |, /)[0].toLowerCase()}`, run: () => S.live ? openWorkout() : startPlanDay(W.next) };
  if (!C.days.length) return { id: "first", title: "Do your first session", why: "Your weights are set. Everything here follows from what you log.", ...start };
  if (gap >= QUIET_DAYS && W.rem.length) return { id: "quiet", title: `${gap} days off. One session restarts it.`, why: `${dayNm(W.next)} is next and your weights are saved.`, ...start };
  const m = oftenMissed(); if (m && S.plan && S.plan.lead !== m.i && !isOff("lead:" + m.i)) return { id: "lead:" + m.i, off: true, title: `Do ${dayNm(m.i).toLowerCase()} first in the week`, why: `Lost ${m.n} times in the last 4 weeks. First in the week, nothing can push it out.`, cta: "Move it to the front", run: () => { const was = S.plan.lead; flipPath(() => setPlan({ lead: m.i })); toast("Done. It leads every week", ["Undo", () => { if (was == null) delete S.plan.lead; else S.plan.lead = was; save() }]) } };
  if (W.lost.length) return { id: "lost", title: W.slots.length ? `Train on ${listText(W.keep.map(i => W.at[i] === today() ? "today" : wdName(W.at[i], "long")))}` : "Start next week on time", why: weekNote(W), ...(W.isToday ? start : { cta: "See the week", run: () => push(WeekScreen()) }) };
  const s = stalledLifts().find(x => !isOff("stall:" + x.L.name)); if (s) return { id: "stall:" + s.L.name, off: true, title: `${nick(s.L.name)}: ${MOVE_TITLE[s.mv.kind].toLowerCase()}`, why: `${s.mv.why} Aim for ${aim(s.mv)}.`, cta: "See the lift", run: () => push(ExProgressScreen(s.L.name)) };
  const d = GROUPS6().map(areaStatus).filter(a => a.st === "declining" && !isOff("slip:" + a.key)).sort((a, b) => a.pct - b.pct)[0]; if (d) return { id: "slip:" + d.key, off: true, title: `Push ${d.key.toLowerCase()} harder this week`, why: `Down ${Math.abs(Math.round(d.pct * 100))}% over ${d.wks} weeks. Sleep, eat enough, and beat last time by one rep.`, cta: `See ${d.key.toLowerCase()}`, run: () => push(AreaScreen(d.key)) };
  const n = routineNudges()[0]; if (n) return { ...n, off: true };
  const c = checkins().pop(); if (isRecomp() && (!c || daysAgo(c.k) >= 7)) return { id: "check", title: "Measure your waist", why: c ? `Last check-in was ${agoLong(c.k)}. The waist shows whether the fat is coming off.` : "One number, once a week. It shows whether the fat is coming off.", cta: "Do the check-in", run: checkinSheet };
  if (W.isToday) return { id: "today", title: `Do ${dayNm(W.next).toLowerCase()} today`, why: weekNote(W), ...start };
  return { id: "none", title: "Nothing to fix", why: W.rem.length ? `${weekNote(W)} Keep adding a rep where you can.` : weekNote(W) };
}
function reviewOf(mon) { // one finished (or running) week in a line or a page
  const end = addDays(mon, 6), B = block(), planned = mon >= B.first, L = weekLog(mon), W = weeks(Math.round(dayDiff(monday(today()), mon) / 7) + 2), w = W[1], prev = W[0], prs = prsBetween(mon, end), days = trainedDays().filter(k => k >= mon && k <= end);
  return { mon, end, planned, L, w, prev, prs, days, n: planned ? L.n : days.length, of: planned ? L.need : S.goals.days, cardio: cardioWeek(mon) };
}
const reviewLine = r => [r.planned ? `${r.n} of ${r.of} sessions` : plural(r.days.length, "training day"), r.prs.length ? plural(r.prs.length, "record") : `${r.w.sets} sets`].join(", ");
const CoachScreen = {
  title: "Coach", action: { label: "Settings", icon: G.gear, fn: () => push(SettingsScreen()) }, render(s) {
    const C = coach(), q = id => s.body.querySelector(id), fx = coachFix(), B = block(), now = monday(today()), o = overall();
    const ws = weeksFrom(B.first, now), Ls = ws.map(weekLog), closed = Ls.slice(0, -1), cur = Ls[Ls.length - 1], done = Ls.reduce((a, l) => a + l.n, 0), due = closed.reduce((a, l) => a + Math.max(l.need, l.n), 0) + cur.n;
    const stalls = stalledLifts(), short = closed.length && closed[closed.length - 1].n < closed[closed.length - 1].need, gap = C.last ? daysAgo(C.last) : 0;
    const head = !C.days.length ? "Your first review starts with one workout" : gap >= QUIET_DAYS ? `${gap} days since you trained` : short ? "Last week ended short" : o.st === "declining" ? "Strength is slipping" : stalls.length ? `On track. ${stalls.length === 1 ? "One lift is" : stalls.length + " lifts are"} stuck.` : o.st === "new" ? "On track. Building your baseline." : "On track";
    const line = !C.days.length ? "" : [due ? `${done} of ${due} sessions done since ${shortDate(B.start)}` : "", o.st === "new" ? `${plural(C.days.length, "training day")} logged` : `strength ${pctText(o.pct)} over ${o.wks} weeks`].filter(Boolean).join(", ") + ".";
    const good = GROUPS6().map(areaStatus).filter(a => a.st === "improving").sort((a, b) => b.pct - a.pct).slice(0, 3), w = bodyTrend("waist"), more = routineNudges().filter(n => n.id !== fx.id).slice(0, 2), prs = span7(0).prs;
    const vis = Ls.slice(-7), rev = []; for (let i = 1; i <= 12; i++) { const m = addDays(now, -7 * i); if (!C.first || addDays(m, 6) < C.first) break; const r = reviewOf(m); if (r.days.length || r.planned) rev.push(r) }
    s.body.innerHTML = `<h1 class="large">${esc(head)}</h1><p class="sub num">${esc(line.replace(/^./, c => c.toUpperCase()))}</p>
      <div class="card action" id="action"><div class="kick">This week's fix</div><div class="at">${esc(fx.title)}</div><p class="num">${esc(fx.why)}</p>${fx.cta ? `<button class="btn" id="actgo">${esc(fx.cta)}</button>` : ""}${fx.off ? '<button class="link later" id="actoff">Not now</button>' : ""}</div>
      ${stalls.length ? `<div class="sec">Stalled lifts<small class="num">${stalls.length}</small></div><div class="list" id="stalls">${stalls.slice(0, 4).map(x => `<button class="row" data-prog="${esc(x.L.name)}"><div class="main"><div class="nm">${esc(nick(x.L.name))}</div><div class="meta wrap num">No new best in ${x.st.n} sessions. ${esc(MOVE_TITLE[x.mv.kind])}: <span class="nw">${esc(aim(x.mv))}</span></div></div>${I.chev}</button>`).join("")}</div>` : ""}
      <div class="sec">Sessions a week<small class="num">Goal ${B.p ? B.p.days.length : S.goals.days}</small></div>${weekBars(vis.map(l => l.n), vis.map((l, i) => i === vis.length - 1 ? "Now" : shortDate(l.mon)), B.p ? B.p.days.length : S.goals.days, "Sessions per week")}
      ${good.length || prs.length || (w && w.d < 0) ? `<div class="sec">Going well</div><div class="list" id="good">${good.map(areaRow).join("")}${prs.slice(0, 2).map(prRow).join("")}${w && w.d < 0 ? `<button class="row" id="gw"><div class="main"><div class="nm">Waist</div></div><span class="gain num">${esc(signed(w.d, "cm"))}</span>${I.chev}</button>` : ""}</div>` : ""}
      ${more.length ? `<div class="sec">Tune your routines</div><div class="list" id="tune">${more.map((n, i) => `<div class="row trow"><div class="main"><div class="nm">${esc(n.title)}</div><div class="meta wrap num">${esc(n.why)}</div></div><button class="startpill quiet" data-tune="${i}" aria-label="${esc(n.title)}">Add</button></div>`).join("")}</div>` : ""}
      <div class="sec">Reviews</div><div class="list" id="reviews">${[reviewOf(now), ...rev].map((r, i) => `<button class="row" data-rev="${r.mon}"><div class="main"><div class="nm">${i ? i === 1 && r.mon === addDays(now, -7) ? "Last week" : `Week of ${esc(shortDate(r.mon))}` : "This week so far"}</div><div class="meta wrap num">${esc(reviewLine(r))}</div></div>${I.chev}</button>`).join("")}</div>
      <div class="list" style="margin-top:20px"><button class="opt" id="syncb">Coach sync<span class="val2" data-synclabel>${syncLabel()}</span>${I.chev}</button></div><p class="cap">${syncReady() ? "Your weekly check on the Mac mini reads this same log." : "Turn on Coach sync and your Mac mini can check this same log every week."}</p>`;
    bindProg(s.body); bindAreas(s.body); if (q("#actgo")) q("#actgo").onclick = fx.run; if (q("#actoff")) q("#actoff").onclick = () => { haptic(5); putOff(fx.id); toast("Put away for two weeks", ["Undo", () => { delete UI.coachOff[fx.id]; saveUI(); dirty() }]) };
    s.body.querySelectorAll("[data-tune]").forEach(b => b.onclick = () => more[+b.dataset.tune].run()); s.body.querySelectorAll("[data-rev]").forEach(b => b.onclick = () => push(ReviewScreen(b.dataset.rev)));
    q("#syncb").onclick = () => push(SyncScreen()); if (q("#gw")) q("#gw").onclick = () => push(MeasureScreen());
  }
};
const ReviewScreen = mon => ({ title: mon === monday(today()) ? "This week" : `Week of ${shortDate(mon)}`, short: "Review", back: backLabel(), render(s) {
  const r = reviewOf(mon), c = checkins().filter(x => +x.waist && x.k >= mon && x.k <= r.end).pop(), ch = r.prev && r.prev.vol ? pctText(r.w.vol / r.prev.vol - 1) : "";
  const miss = r.planned && activePlan() ? activePlan().days.map((d, i) => i).filter(i => !r.L.ses.some(x => x.i === i)) : [], over = r.end < today();
  const lead = r.planned ? (r.n >= r.of ? `All ${r.of} sessions done.` : over ? `${r.n} of ${r.of} sessions. Lost: ${listText(miss.map(i => dayNm(i).toLowerCase()))}.` : `${r.n} of ${r.of} sessions so far.`) : `${plural(r.days.length, "training day")}, before your plan started.`;
  s.body.innerHTML = `<h1 class="large">${esc(s.def.title)}</h1><p class="sub num">${esc(lead)}</p>
    <div class="trio" style="margin-top:18px"><div><b class="num">${r.w.sets}</b><span>Sets</span></div><div><b class="num">${shortNum(r.w.vol)}</b><span>Volume, ${unit()}</span><small class="num">${over ? ch : ""}</small></div><div><b class="num">${r.cardio}</b><span>Cardio min</span></div></div>
    ${r.prs.length ? `<div class="sec">Records<small class="num">${r.prs.length}</small></div><div class="list">${r.prs.map(prRow).join("")}</div>` : ""}
    ${c ? `<div class="sec">Waist</div><p class="sub num">${fmt(c.waist)} cm on ${esc(shortDate(c.k))}</p>` : ""}
    <div class="sec">Days</div><div class="list">${r.days.length ? r.days.slice().sort().map(dayRow).join("") : ""}</div>${r.days.length ? "" : `<p class="sub">Nothing logged this week.</p>`}`;
  bindProg(s.body); bindDays(s.body);
} });

// ---------------------------------------------------------------- You and settings
const dayName2 = k => { const p = activePlan(), x = p ? weekLog(monday(k)).ses.filter(z => z.k === k).map(z => dayNm(z.i)) : [], ses = S.sessions.filter(z => z.k === k).map(z => z.name.replace(/^Day \d+ · /, "")); return [...new Set(ses.length ? ses : x)].join(", ") };
function dayRow(k) { const st = dayStats(k), nm = dayName2(k), dur = S.sessions.filter(x => x.k === k).reduce((a, x) => a + x.dur, 0); return `<button class="row pd" data-day="${k}"><span class="d">${wdName(k)}<b class="num">${+k.slice(8)}</b></span><div class="main"><div class="nm">${esc(nm || "Workout")}</div><div class="meta num">${[dur ? durText(dur) : "", plural(st.ex, "exercise"), st.sets ? plural(st.sets, "set") : "", st.cardio ? st.cardio + " min cardio" : ""].filter(Boolean).join(" · ")}</div></div>${I.chev}</button>` }
const bindDays = el => el.querySelectorAll("[data-day]").forEach(b => b.onclick = () => push(DayScreen(b.dataset.day)));
const YouScreen = {
  title: "You", action: { label: "Settings", icon: G.gear, fn: () => push(SettingsScreen()) }, render(s) {
    const bs = badges(), got = bs.filter(b => b.got), st = streakS(), c = weekCount(), n = trainedDays().length, d = dayStats(today()), g = S.goals, q = id => s.body.querySelector(id);
    s.body.innerHTML = `<h1 class="large">You</h1><div class="trio mid"><div><b class="num">${n}</b><span>Workouts</span></div><div><b class="num">${big(totalXP())}</b><span>XP</span></div><div><b class="num">${st.best}</b><span>Best streak</span></div></div>
      <div class="sec">Badges<button class="link" id="badges">See all ${bs.length}</button></div><button class="bstrip" id="bstrip" aria-label="${plural(got.length, "badge")} earned. See all">${(got.length ? got.slice(-5) : bs.slice(0, 4)).map(b => badgeI(b)).join("")}</button>
      <div class="sec">Training</div><div class="list">${rowTo("yweek", "plan", "Plan and week", `${c.n} of ${c.of}`)}${rowTo("yhist", "history", "History", plural(n, "day"))}${rowTo("ylib", "lift", "Exercises", CAT_ALL.length)}${rowTo("yrout", "list", "My routines", S.routines.length)}${rowTo("ycard", "heart", "Cardio and abs", `${cardioWeek(monday(today()))} min`)}</div>
      <div class="sec">Today<button class="link" id="goalsb">Edit goals</button></div><button class="hero" id="goals" aria-label="Today's rings. See today">${ringsSVG(d, 116, "today")}<div class="legend"><div><div class="v num" style="color:var(--sets)">${d.sets}<small>/${g.sets}</small></div><div class="l">Sets</div></div><div><div class="v num" style="color:var(--acc)">${d.groups}<small>/${g.groups}</small></div><div class="l">Muscle groups</div></div><div><div class="v num" style="color:var(--cardio)">${d.cardio}<small>/${g.cardio} min</small></div><div class="l">Cardio</div></div></div></button>
      ${habitsHTML()}<div class="list" style="margin-top:20px">${rowTo("yset", "gear", "Settings", "", "Units, look, Coach sync, backup")}</div>`;
    q("#badges").onclick = q("#bstrip").onclick = () => push(BadgesScreen()); q("#yweek").onclick = () => push(WeekScreen()); q("#yhist").onclick = () => push(HistoryScreen()); q("#ylib").onclick = () => openLibrary(); q("#yrout").onclick = () => push(RoutinesScreen()); q("#ycard").onclick = () => push(CardioScreen()); q("#goals").onclick = () => push(DayScreen(today())); q("#goalsb").onclick = goalsSheet; q("#yset").onclick = () => push(SettingsScreen()); bindHabits(s.body);
  }
};
const BadgesScreen = () => ({ title: "Badges", back: backLabel(), render(s) {
  const bs = badges(), g = bs.filter(b => b.got), n = bs.filter(b => !b.got).sort((a, b) => b.cur / b.max - a.cur / a.max), cell = b => `<button class="bc" data-b="${b.id}">${badgeI(b)}<b class="num">${esc(b.name)}</b>${b.got ? "" : `<span class="xb"><u style="width:${b.cur / b.max * 100}%"></u></span>`}</button>`;
  s.body.innerHTML = `<h1 class="large num">${plural(g.length, "badge")} earned</h1>${g.length ? `<div class="bg">${g.map(cell).join("")}</div>` : ""}${n.length ? `<div class="sec">Closest next</div><div class="bg">${n.map(cell).join("")}</div>` : ""}`;
  s.body.querySelectorAll("[data-b]").forEach(x => x.onclick = () => { const b = bs.find(y => y.id === x.dataset.b); openSheet(`<div class="ctr">${badgeI(b, 1)}</div><h3>${esc(b.name)}</h3><p class="sub num">${esc(b.why)}</p>${b.got ? "" : `<span class="xb" style="margin:18px 0 8px"><u style="width:${b.cur / b.max * 100}%"></u></span><p class="num"><b>${b.fmt(b.cur)} of ${b.fmt(b.max)}</b></p>`}<button class="btn ghost" id="bclose">Close</button>`, sh => sh.querySelector("#bclose").onclick = closeSheet) });
} });
function applyTheme() {
  const t = UI.theme || "dark", light = t === "light" || (t === "auto" && matchMedia("(prefers-color-scheme: light)").matches);
  document.documentElement.classList.toggle("light", light); const m = document.querySelector("meta[name=theme-color]"); if (m) m.content = light ? "#12171d" : "#0f1318";
}
const SettingsScreen = () => ({ title: "Settings", back: backLabel(), render(s) {
  const th = UI.theme || "dark", q = id => s.body.querySelector(id), opt = (id, a, v = "") => `<button class="opt" id="${id}">${a}<span class="val2 num"${id === "syncb" ? " data-synclabel" : ""}>${v}</span>${I.chev}</button>`, W = planWeek(), ph = S.physique && PHYSIQUES.find(p => p.id === S.physique.id);
  s.body.innerHTML = `<h1 class="large">Settings</h1><div class="sec">Look</div><div class="seg" role="tablist">${[["auto", "Automatic"], ["dark", "Dark"], ["light", "Light"]].map(([k, l]) => `<button role="tab" data-th="${k}" class="${k === th ? "on" : ""}" aria-selected="${k === th}">${l}</button>`).join("")}</div>
    <div class="sec">Training</div><div class="list">${opt("pset", "Plan and gym days", W ? esc(W.p.name) : "No plan")}${opt("rall", "Routines", S.routines.length)}${opt("libb", "Exercise library", CAT_ALL.length)}${opt("pgoal", "Physique goal", ph ? esc(ph.name) : "None")}${opt("goal", "Daily goals", `${S.goals.sets} sets · ${S.goals.cardio} min`)}${opt("unitb", "Units", unit() === "lb" ? "Pounds" : "Kilograms")}${opt("platec", "Plate calculator")}</div>
    <div class="sec">Coach sync</div><div class="list">${opt("syncb", "Send my log to my Mac mini", syncLabel())}</div>
    <div class="sec">Your data</div><div class="list"><button class="opt" id="exp">Export backup</button><button class="opt" id="imp">Import backup</button></div>
    <p class="sub num">${plural(trainedDays().length, "training day")} saved on this phone${syncReady() ? ", with a copy sent to your Mac mini" : ". Export now and then to keep a copy"}.</p><input type="file" id="file" accept=".json,application/json" hidden><p class="foot num">Lift Log ${APP_V}</p>`;
  s.body.querySelectorAll("[data-th]").forEach(b => b.onclick = () => { UI.theme = b.dataset.th; saveUI(); applyTheme(); haptic(5); renderScreen(s) });
  q("#pset").onclick = planSheet; q("#rall").onclick = () => push(RoutinesScreen()); q("#libb").onclick = () => openLibrary(); q("#pgoal").onclick = goalSheet; q("#goal").onclick = goalsSheet; q("#unitb").onclick = unitSheet; q("#platec").onclick = () => plateSheet(0); q("#syncb").onclick = () => push(SyncScreen());
  q("#exp").onclick = exportBackup; const f = q("#file"); q("#imp").onclick = () => f.click(); f.onchange = () => { if (f.files[0]) importBackup(f.files[0]); f.value = "" };
} });
