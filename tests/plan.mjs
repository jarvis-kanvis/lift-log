// Weekly plan, prescriptions, guided workout, recomp and Coach sync. Usage: node tests/plan.mjs webkit|msedge-mobile|msedge-desktop
// The clock is fixed and the history seeded (tests/seed-plan.mjs). Sync runs against the real receiver (tools/sync/receiver.py) in a temporary folder.
import { webkit, chromium, devices } from "playwright";
import http from "node:http"; import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { spawn, execFileSync } from "node:child_process"; import { fileURLToPath } from "node:url";
import { at, dk, seedPlan } from "./seed-plan.mjs";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), engine = process.argv[2] || "webkit";
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".webmanifest": "application/manifest+json", ".png": "image/png", ".jpg": "image/jpeg" };
const server = http.createServer((req, res) => { if (req.url.startsWith("/sync-endpoint.json")) { res.writeHead(pointer ? 200 : 404, { "content-type": "application/json" }); return res.end(pointer ? JSON.stringify({ url: pointer }) : "") } let p = decodeURIComponent(new URL(req.url, "http://x").pathname); if (p.endsWith("/")) p += "index.html"; const f = path.join(ROOT, p); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return } res.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(res) }).listen(0);
const BASE = `http://localhost:${server.address().port}/`; let pointer = null; // what sync-endpoint.json says
let fails = 0, passes = 0; const ok = (c, m) => { c ? passes++ : fails++; console.log(`  ${c ? "✓" : "✗"} ${m}`) };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b), canon = x => Array.isArray(x) ? x.map(canon) : x && typeof x === "object" ? Object.fromEntries(Object.keys(x).sort().map(k => [k, canon(x[k])])) : x, eq = (a, b) => same(canon(a), canon(b));
const [type, opts, launch] = engine === "webkit" ? [webkit, devices["iPhone 15"], {}] : engine === "msedge-mobile" ? [chromium, devices["Pixel 7"], { channel: "msedge" }] : [chromium, { viewport: { width: 1280, height: 860 } }, { channel: "msedge" }];
const browser = await type.launch(launch), errors = [];
async function open(data, now, { ui, quiet, view } = {}) {
  const ctx = await browser.newContext({ ...opts, ...(view ? { viewport: view } : {}), serviceWorkers: "block" }); ctx.setDefaultTimeout(6000); const page = await ctx.newPage();
  if (!quiet) { page.on("console", m => m.type() === "error" && errors.push(m.text())); page.on("pageerror", e => errors.push(String(e))) }
  await page.clock.setFixedTime(now);
  await page.addInitScript(([d, u]) => { if (!sessionStorage.getItem("s")) { if (d) localStorage.setItem("liftlog.v1", JSON.stringify(d)); if (u) localStorage.setItem("liftlog.ui", JSON.stringify(u)); sessionStorage.setItem("s", "1") } }, [data, ui]);
  await page.goto(BASE); await page.waitForSelector(".tabbar"); await page.waitForTimeout(300);
  const vis = s => page.locator(`.stack.on .screen:last-child ${s}`), w = ms => page.waitForTimeout(ms);
  return { ctx, page, vis, w, st: () => page.evaluate(() => JSON.parse(localStorage.getItem("liftlog.v1"))), text: async () => (await vis(".body").innerText()).replace(/\s+/g, " "),
    tab: async t => { await page.click(`.tabbar [data-t=${t}]`); await w(350) },
    load: (d, t) => page.evaluate(([d, t]) => { S = migrate(d); COACH = null; LAST = null }, [d, t]),
    check: async n => { const r = await page.evaluate(() => { const s = document.querySelector(".sheet.on") || document.querySelector(".stack.on .screen:last-child"), box = (s.querySelector(".pad") || s).getBoundingClientRect(), vis = e => e.getBoundingClientRect().width > 0;
      const small = [...s.querySelectorAll("button")].filter(b => { const r = b.getBoundingClientRect(); return vis(b) && (r.height + (b.classList.contains("chip") ? 8 : 0) < 43.9 || r.width < 43.9) }).map(b => "small " + b.textContent.trim().slice(0, 20));
      const wide = [...s.querySelectorAll(".body *, .sheet *")].filter(e => !e.closest("svg,.chips,.qstrip") && vis(e) && e.getBoundingClientRect().right > box.right + 1).map(e => "wide " + e.className);
      const cut = [...s.querySelectorAll(".rt b,.wk4 b,.wk4 span,.btn,.at,.nm,.trio b")].filter(e => vis(e) && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== "inline").map(e => "cut " + e.textContent.slice(0, 20)); return [...small, ...wide, ...cut] });
      ok(!r.length, `${n}: buttons ≥ 44 pt, nothing overflows or is cut off ${r.slice(0, 4).join(", ")}`) } };
}
const week = page => page.evaluate(() => { const W = planWeek(); return { done: Object.fromEntries(Object.entries(W.done).map(([i, d]) => [i, d.k])), at: W.at, lost: W.lost, next: W.next, nextK: W.nextK, order: W.order, note: weekNote(W), rest: W.rest } });
const D = n => dk(at(n)); // Monday = 0

async function scheduleCases() {
  const run = async (data, n) => { const x = await open(data, at(n)), r = await week(x.page); await x.ctx.close(); return r };
  const [onTime, missTue, afterTwo, none, thu, fri, sun, all] = await Promise.all([run(seedPlan({ 0: 0 }), 1), run(seedPlan({ 0: 0 }), 2), run(seedPlan({ 0: 0, 1: 1 }), 2), run(seedPlan(), 2), run(seedPlan(), 3), run(seedPlan({ 0: 0 }), 4), run(seedPlan({ 0: 0, 1: 1, 2: 3 }), 6), run(seedPlan({ 0: 0, 1: 1, 2: 3, 3: 4 }), 5)]);
  ok(same(onTime.at, { 1: D(1), 2: D(3), 3: D(4) }), "on schedule: Day 2 today (Tue), then Thu and Fri, with a rest between");
  ok(missTue.next === 1 && same(missTue.at, { 1: D(2), 2: D(3), 3: D(5) }) && !missTue.lost.length, "missed Tuesday: Day 2 shows on Wednesday, Day 3 Thu, Day 4 Sat, all 4 still fit");
  ok(/Day 2 moved from Tuesday to today\. All 4 sessions still fit, last one Saturday/.test(missTue.note), "and says so: " + missTue.note);
  ok(afterTwo.rest && afterTwo.next === 2 && afterTwo.nextK === D(3), "two days in a row done, room to spare: rest today, Day 3 tomorrow");
  ok(same(none.at, { 0: D(2), 1: D(3), 2: D(4), 3: D(5) }), "missed Mon and Tue: all 4 fit Wed to Sat");
  ok(thu.lost.length === 1 && Object.keys(thu.at).length === 3 && /3 gym days left for 4 sessions/.test(thu.note) && new RegExp(`Day ${thu.lost[0] + 1} leads next week`).test(thu.note), "missed Mon to Wed: 3 fit, the one left out is named: " + thu.note);
  ok(same(Object.values(fri.at), [D(4), D(5)]) && fri.lost.length === 1 && fri.lost[0] !== 2, "two days for three sessions: the pull day (lats, side delts) is kept; left out: Day " + (fri.lost[0] + 1));
  ok(same(sun.lost, [3]) && sun.next === 3 && sun.nextK === D(7) && /Day 4 leads next week, so nothing is lost/.test(sun.note), "Sunday with one left: " + sun.note);
  ok(!Object.keys(all.at).length && /All 4 sessions done/.test(all.note), "week finished: " + all.note);
  const carry = await run(seedPlan({}, { skipLast: [3] }), 0); ok(same(carry.order, [3, 0, 1, 2]) && carry.next === 3, "the session that didn't fit last week goes first on Monday");

  // every combination: whatever was done and whenever today is, each session is done, dated or named as next week's
  const x = await open(seedPlan({ 0: 0 }), at(2)); const bad = [];
  for (let day = 0; day < 7; day++) {
    await x.page.clock.setFixedTime(at(day)); const sets = [];
    for (let mask = 0; mask < 16; mask++) { const ds = [0, 1, 2, 3].filter(i => mask >> i & 1); if (ds.length <= day + 1) sets.push(seedPlan(Object.fromEntries(ds.map((i, j) => [i, j])))) }
    for (const gym of [[1, 2, 3, 4, 5, 6], [1, 3, 5], [0, 2, 4, 6]]) bad.push(...await x.page.evaluate(([sets, gym]) => sets.map(d => { S = migrate(d); S.plan.gym = gym; COACH = null; LAST = null; const W = planWeek(), t = today(), dates = W.keep.map(i => W.at[i]), seen = [...Object.keys(W.done).map(Number), ...W.keep, ...W.lost].sort();
      const good = seen.join() === "0,1,2,3" && dates.every((k, i) => k >= t && gym.includes(kdate(k).getDay()) && (!i || k > dates[i - 1])) && W.lost.length === Math.max(0, W.rem.length - W.slots.length) && W.lost.every(i => weekNote(W).includes("Day " + (i + 1))) && W.nextK && !/undefined|NaN|Invalid/.test(weekNote(W));
      return good ? null : [t, gym, seen, dates, W.lost, weekNote(W)] }).filter(Boolean), [sets, gym]));
  }
  ok(!bad.length, "every mix of done and missed days, on every weekday, with three sets of gym days: no session is ever dropped " + JSON.stringify(bad.slice(0, 2)));

  // how a day counts as done
  await x.page.clock.setFixedTime(at(1)); const ev = f => x.page.evaluate(f);
  await x.load(seedPlan({ 0: 0 }, { sessions: false })); ok((await week(x.page)).done[0] === D(0), "logged without pressing Start: still recognised as Day 1");
  const partial = seedPlan({ 0: 0 }); partial.log[D(0)] = partial.log[D(0)].slice(0, 2); partial.routines = [{ id: "p1", name: "Day 1 · Upper push", plan: "vtaper-4", day: 1, items: await ev(() => PLANS.find(p => p.id === "vtaper-4").days[0].items) }]; await x.load(partial);
  ok(await ev(() => { const W = planWeek(); return !W.done[0] && W.part[0].n === 2 && W.next === 0 }), "2 of 6 lifts is not a finished day: it stays on the schedule");
  const swap = seedPlan({ 0: 0 }, { sessions: false }); swap.log[D(0)] = [["Incline dumbbell press"], ["Dumbbell shoulder press"], ["Lateral raise"]].map(([ex]) => ({ ex, sets: [{ kg: 20, reps: 10 }], t: 1 })); await x.load(swap);
  ok((await week(x.page)).done[0] === D(0), "swapped lifts for the same muscles count too");
  await x.ctx.close();
}

async function rxCases() {
  const x = await open(seedPlan({ 0: 0 }), at(1)), ev = (f, a) => x.page.evaluate(f, a);
  const day = i => ev(i => dayOf(activePlan(), i).items.map(rx).map(r => ({ ex: r.it.ex, kind: r.kind, kg: r.kg, reps: r.reps, sets: r.sets, rest: r.rest, min: r.min })), i), by = (d, n) => d.find(r => r.ex === n);
  const [d1, d2, d3, d4] = [await day(0), await day(1), await day(2), await day(3)], pick = (r, ...k) => k.map(n => r[n]);
  ok([d1, d2, d3, d4].every(d => d.every(r => r.min || (r.reps > 0 && r.sets > 0 && r.rest >= 45 && r.kg >= 0))), "every lift of every day has weight, reps, sets and rest");
  ok(same(pick(by(d2, "Squat"), "kind", "kg", "reps", "sets", "rest"), ["weight", 85, 6, 3, 180]), "squat hit 10, 10, 10 → 85 kg × 6, 3 sets, rest 3:00");
  ok(same(pick(by(d2, "Romanian deadlift"), "kind", "kg", "reps"), ["rep", 70, 11]), "Romanian deadlift fell short → same 70 kg, one more rep (11)");
  ok(same(pick(by(d3, "Lat pulldown"), "kind", "kg", "reps", "sets"), ["deload", 52.5, 12, 4]), "lat pulldown stuck for 4+ sessions → 10% lighter: " + JSON.stringify(by(d3, "Lat pulldown")));
  ok(same(pick(by(d3, "Hammer curl"), "kg", "reps"), [14, 11]) && same(await ev(() => [stepFrom(14, 1, exOf("Hammer curl")), stepFrom(60, 1, exOf("Lat pulldown"))]), [16, 62.5]), "dumbbells step 14 → 16 kg when that's the rack you use");
  ok(by(d1, "Jump rope").min === 15 && by(d4, "Walking, treadmill").min === 20 && d2.filter(r => /crunch|leg raise/.test(r.ex)).length === 2 && d4.some(r => /leg raise/.test(r.ex)), "cardio twice a week and abs twice a week are in the plan");
  const vol = [...d1, ...d2, ...d3, ...d4].filter(r => /deltoid raise|Lateral raise/.test(r.ex)).reduce((a, r) => a + r.sets, 0); ok(vol === 11, "side delts get 11 sets a week");
  ok(await ev(() => activePlan().days.flatMap(d => d.items).every(it => { const e = exOf(it.ex); return !e.unknown && e.m.length })), "every plan exercise is in the library");
  const seq = await ev(() => { const it = { ex: "Squat", sets: 3, reps: 6, repsMax: 10 }, out = [], d = (n, kg, ...r) => { S.log[addDays(today(), -n)] = [{ ex: "Squat", sets: r.map(x => ({ kg, reps: x })) }]; COACH = null; LAST = null; const m = rx(it); out.push([m.kind, m.kg, m.reps]) };
    S.log = {}; d(19, 80, 8, 8, 8); d(17, 80, 10, 10, 10); d(14, 85, 7, 6, 6); d(12, 85, 7, 6, 6); d(10, 85, 7, 6, 6); d(8, 85, 7, 6, 6); d(6, 85, 7, 6, 6); d(4, 75, 10, 10, 10); return out });
  ok(same(seq, [["rep", 80, 9], ["weight", 85, 6], ["rep", 85, 8], ["rep", 85, 8], ["stall", 85, 8], ["deload", 75, 10], ["deload", 75, 10], ["rebuild", 85, 6]]), "over eight sessions: rep, add weight, hold, stall, deload, back to top weight " + JSON.stringify(seq));
  const fresh = await ev(() => { S.log = { [addDays(today(), -5)]: [{ ex: "Leg extension", sets: [{ kg: 65, reps: 12 }] }] }; COACH = null; LAST = null; return ["Squat", "Cable crunch", "Dips"].map(ex => { const m = rx({ ex, sets: 3, reps: 6, repsMax: 10 }); return [m.kind, m.kg > 0 && m.kg <= 65, m.kg, m.reps, m.why] }) });
  ok(fresh.every(f => f[0] === "first" && f[3] >= 6) && fresh[0][1] && /Leg extension/.test(fresh[0][4]) && fresh[2][2] === 0, "never-done lifts still get an exact start: " + JSON.stringify(fresh.map(f => f.slice(2, 4))));
  const fit = await ev(() => { S.log = { [addDays(today(), -5)]: [{ ex: "Lat pulldown", sets: [{ kg: 65, reps: 6 }, { kg: 60, reps: 10 }] }, { ex: "Standing low-pulley deltoid raise", sets: [{ kg: 5, reps: 10 }] }] }; COACH = null; LAST = null; const a = rx({ ex: "Lat pulldown", sets: 3, reps: 8, repsMax: 12 }), b = rx({ ex: "Standing low-pulley deltoid raise", sets: 4, reps: 12, repsMax: 20 }); return [a.kg, a.reps, b.kg, b.reps] });
  ok(same(fit, [62.5, 8, 5, 11]), "moving to the plan's rep ranges: 65 × 6 becomes 62.5 × 8; 5 kg × 10 builds up a rep at a time " + JSON.stringify(fit));
  await x.ctx.close();
}

async function todayCases() {
  const src = seedPlan({ 0: 0 }), x = await open(src, at(2)), { page, vis, w, st, text, tab, check } = x;
  ok(eq(await st(), src), "opening the app changes nothing that was saved");
  let t = await text(); ok(/Your plan Today: Lower and abs/.test(t) && /Start Day 2/.test(await vis("#actgo").innerText()) && /Day 2 moved from Tuesday/.test(t), "Grow's one action is today's session"); await check("Grow");
  await tab("today"); t = await text();
  const cells = (await vis("#tracker button").allInnerTexts()).map(c => c.replace(/\s+/g, " ").trim());
  ok(same(cells, ["Push Mon", "2 Lower Today", "3 Pull Thu", "4 Lower 2 Sat"]) && await vis("#tracker .done").count() === 1, "tracker: " + cells.join(" · "));
  ok(/Today · Day 2 of 4/.test(t) && /7 lifts · 21 sets/.test(t) && await vis("#rxlist .rxrow").count() === 7, "today's session with all 7 lifts");
  const sq = (await vis('#rxlist [data-ex="Squat"]').innerText()).replace(/\s+/g, " "); ok(/3 sets · rest 3:00/.test(sq) && /85 kg × 6/.test(sq) && /\+5 kg/.test(sq), "squat row: " + sq);
  ok(await vis(".btn:not(.ghost)").count() === 1, "one main button on Today"); await check("Today");
  // look at another day, mark it done, undo
  await vis('[data-pday="2"]').click(); await w(400); ok(/Upper pull/.test(await text()) && /Planned tomorrow/.test(await text()) && /Go 10% lighter|10% lighter once/.test(await text()), "Day 3 preview explains the deload"); await check("Plan day");
  await vis(".act").click(); await w(350); await page.click("#pmark"); await w(300); ok((await week(page)).done[2] === null && /Mark|Do Day 3 again/.test(await vis("#pstart").innerText()), "marked done by hand");
  await page.click(".toast button"); await w(200); ok(await st().then(s => ["log", "plan", "sessions", "routines", "physique"].every(k => eq(s[k], src[k]))), "undo restores it exactly"); await vis(".back").click(); await w(400);
  // guided workout
  await vis("#pstart").click(); await w(600); let s = await st();
  ok(s.live.coach === 1 && s.routines.length === 4 && s.routines.every(r => r.plan === "vtaper-4") && eq(s.log, src.log), "Start Day 2 opens the guided workout; the plan's days become routines, the log is untouched");
  const vals = async () => [await vis("#in-kg").inputValue(), await vis("#in-reps").inputValue()];
  ok(same(await vals(), ["85", "6"]) && /Exercise 1 of 7 · 3 × 6–10 · rest 3:00/.test(await text()) && await vis("#logbtn").innerText() === "Log set 1 of 3", "set 1 is pre-filled: 85 kg × 6"); await check("Guided workout");
  await vis("#logbtn").click(); await w(500);
  ok(await vis("#rtm").innerText() === "3:00" && same(await vals(), ["85", "6"]) && await vis("#logbtn").innerText() === "Log set 2 of 3", "one tap logs it; 3:00 rest starts by itself; set 2 is ready");
  await vis("#in-reps").fill("4"); await vis("#in-reps").blur(); await vis("#logbtn").click(); await w(500);
  s = await st(); ok(same(s.log[D(2)][0].sets, [{ reps: 6, kg: 85 }, { reps: 4, kg: 85 }]), "editing the actual reps logs what was really done");
  ok(same(await vals(), ["82.5", "6"]), "fell short, so set 3 drops a step: " + await vals());
  await vis("#logbtn").click(); await w(600);
  ok(/Romanian deadlift/.test(await vis("h1").innerText()) && same(await vals(), ["70", "11"]) && await vis("#rtm").innerText() === "3:00", "last set done: moves to Romanian deadlift at 70 kg × 11, resting 3:00 after squats");
  await vis("#wu").click(); await vis("#in-kg").fill("40"); await vis("#in-kg").blur(); await vis("#logbtn").click(); await w(400); await vis("#wu").click(); await w(150);
  s = await st(); ok(s.log[D(2)][1].sets[0].w === 1 && await vis("#logbtn").innerText() === "Log set 1 of 3", "a warm-up doesn't use up a set");
  await vis("#target").click(); ok(same(await vals(), ["70", "11"]), "one tap brings the target back");
  for (let i = 0; i < 3; i++) { await vis("#logbtn").click(); await w(350) } ok(/Leg extension/.test(await vis("h1").innerText()) && await vis("#rtm").innerText() === "2:30", "each lift has its own rest (2:30)");
  await vis("#rp").click(); await w(100); ok(await page.evaluate(() => !UI.rest), "±15 changes this lift's rest, not the global default");
  for (let i = 0; i < 40 && !await vis("#wdone").count(); i++) { await vis("#logbtn").click(); await w(280) }
  s = await st(); const done = s.log[D(2)].map(e => e.sets.filter(q => !q.w).length); ok(same(done, [3, 3, 3, 3, 4, 3, 2]) && !await vis("#rest").count(), "tapping through finishes all 7 lifts at the prescribed sets, no rest after the last: " + done);
  await vis("#wdone").click(); await w(350); await page.click("#wfin"); await w(900); s = await st();
  ok(!s.live && s.sessions.length === src.sessions.length + 1 && Object.keys(src.log).every(k => same(s.log[k], src.log[k])), "saved; every earlier day is unchanged");
  await tab("today"); await w(500); t = await text(); // tapping the tab again goes back to its first screen
  ok(await vis("#tracker .done").count() === 2 && /Day 2 done\. Next: Day 3, tomorrow/.test(t), "tracker ticks Day 2 and points to Day 3");
  // habits
  await vis('[data-habit="steps"]').click(); await w(200); ok(same((await st()).habits, { [D(2)]: { steps: 1 } }) && await vis('[data-habit="steps"]').getAttribute("aria-checked") === "true", "steps ticked for today"); await check("Today after training");
  await x.ctx.close();
}

async function recompCases() {
  const src = seedPlan({ 0: 0 }), x = await open(src, at(2)), { page, vis, w, st, text, tab, check } = x; let t = await text();
  ok(/V-taper recomp/.test(t) && /Goal: down/.test(t) && /Belly fat comes off mostly through food and steps/.test(t) && /120–150/.test(t) && /2,300/.test(t) && /9k/.test(t), "recomp goal, targets and the honest note");
  ok(/−2 to −4 cm/.test(t) && /\+1 to \+1\.5 kg/.test(t) && /typical/.test(t), "3-month projection is fat down, muscle up, marked as typical");
  await vis("#checkin").click(); await w(350); await check("Check-in"); await page.click("#cisave"); ok(/Enter your waist/.test(await page.locator("#cierr").innerText()), "empty check-in says what to do");
  await page.fill("#ci-waist", "8"); await page.click("#cisave"); ok(/between 40 and 200/.test(await page.locator("#cierr").innerText()), "a typo is caught"); await page.fill("#ci-waist", "86,5"); await page.fill("#ci-kg", "71"); await page.click("#cisave"); await w(400);
  ok(same((await st()).body, [{ k: D(2), kg: 71, waist: 86.5 }]) && /86\.5 cm/.test(await vis("#recomp").innerText()), "check-in saved"); await check("Grow, recomp");
  const adv = await page.evaluate(() => { const go = (a, b) => { S.body = [21, 14, 7, 0].map((d, i) => ({ k: addDays(today(), -d), waist: 88 + a * i, kg: 71 + b * i })); return recompAdvice() }; return [go(-.5, 0), go(0, 0), go(.5, 0), go(-.5, -1)] });
  ok(/coming down/.test(adv[0]) && /2,000 steps/.test(adv[1]) && /250 kcal less/.test(adv[2]) && /200 kcal more/.test(adv[3]), "advice follows the check-ins");
  await page.evaluate(() => { S.body = [21, 14, 7, 0].map((d, i) => ({ k: addDays(today(), -d), waist: 88 - .3 * i })); save() }); await w(200); ok(/At your pace of −0\.3 cm a week/.test(await text()), "with three check-ins the projection uses your own pace");
  // plan settings
  await tab("today"); await vis("#pset").click(); await w(350); await check("Your week"); await page.click('[data-gd="6"]'); await page.click('[data-gd="5"]'); ok(!await page.locator("#psave").isDisabled(), "gym days can be changed"); await page.click("#psave"); await w(400);
  const W = await week(page); ok(same((await st()).plan.gym, [1, 2, 3, 4]) && W.lost.length === 1 && Object.keys(W.at).length === 2, "schedule refits to the new gym days: " + W.note);
  await vis("#pset").click(); await w(350); await page.click('[data-pl=""]'); await page.click("#psave"); await w(400); ok(!await vis("#tracker").count() && await vis("[data-addplan]").count() >= 1, "the plan can be switched off");
  await x.ctx.close();
}

async function profileCases() {
  let x = await open(null, at(0)); await x.tab("today"); ok(await x.vis("#rxlist .rxrow").count() === 7 && /Start Day 1/.test(await x.vis("#pstart").innerText()), "brand-new user: Day 1 is ready to start"); await x.check("Today, new user");
  await x.vis("#pstart").click(); await x.w(600); ok(await x.vis("#in-kg").inputValue() === "20", "with a light starting weight"); await x.ctx.close();
  x = await open(seedPlan({ 0: 0 }), at(3), { view: { width: 360, height: 740 } }); await x.check("Grow at 360 pt"); await x.tab("today"); await x.check("Today at 360 pt"); await x.vis("#pstart").click(); await x.w(600); await x.check("Guided at 360 pt"); await x.ctx.close();
  x = await open(seedPlan({ 0: 0 }, { extra: { unit: "lb" } }), at(1)); await x.tab("today"); ok(/185 lb × 6/.test(await x.vis('#rxlist [data-ex="Squat"]').innerText()), "pounds: squat goes up to a loadable 185 lb"); await x.ctx.close();
  const real = process.env.LIFTLOG_EXPORT || ""; // optional: a real export from 29 Dec 2026, kept out of the repo
  if (fs.existsSync(real)) { const d = JSON.parse(fs.readFileSync(real)); x = await open(d, at(1)); await x.tab("today"); const W = await week(x.page), s = await x.st();
    ok(eq(s.log, d.log) && eq(s.routines, d.routines) && s.v === d.v, "real export: opens with nothing changed"); ok(W.next === 0 && Object.keys(W.at).length === 4 && !W.lost.length, "real export: 4 sessions fit from Tuesday"); await x.check("real export, Today");
    console.log("    " + (await x.page.evaluate(() => [0, 1, 2, 3].map(i => dayOf(activePlan(), i).items.map(it => `${nick(it.ex)} ${rxText(rx(it))}`).join(", ")).join("\n    ")))); await x.ctx.close() }
}

async function syncCases() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gym-sync-test-")), secret = "test-secret-1", port = 20000 + Math.floor(Math.random() * 20000), url = `http://127.0.0.1:${port}/push`, latest = path.join(dir, "log-latest.json");
  fs.writeFileSync(path.join(dir, "secret"), secret + "\n"); let proc = null;
  const up = async () => { proc = spawn("/usr/bin/python3", [path.join(ROOT, "tools/sync/receiver.py")], { env: { ...process.env, GYM_SYNC_DIR: dir, GYM_SYNC_PORT: String(port), GYM_SYNC_ORIGINS: BASE.slice(0, -1) }, stdio: "ignore" }); for (let i = 0; i < 60; i++) { try { if ((await fetch(`http://127.0.0.1:${port}/health`)).ok) return } catch (e) { } await new Promise(r => setTimeout(r, 100)) } throw Error("receiver didn't start") };
  const down = () => new Promise(r => { proc.once("exit", r); proc.kill() }), read = () => JSON.parse(fs.readFileSync(latest)), until = async f => { for (let i = 0; i < 60; i++) { if (await f()) return true; await new Promise(r => setTimeout(r, 120)) } return false };
  try {
    pointer = url; await up(); const src = seedPlan({ 0: 0 }), x = await open(src, at(1), { quiet: true }), { page, vis, w, st } = x, ui = () => page.evaluate(() => JSON.parse(localStorage.getItem("liftlog.ui") || "{}")); let sent = 0; page.on("request", r => { if (r.url() === url && r.method() === "POST") sent++ });
    await page.evaluate(() => { S.fav = ["Squat"]; save() }); await w(2900); ok(sent === 0 && !fs.existsSync(latest), "off by default: nothing is sent");
    await x.tab("history"); ok(/Off/.test(await vis("#syncb").innerText()), "History shows Coach sync: Off"); await vis("#syncb").click(); await w(400); await x.check("Coach sync");
    await vis("#sycode").fill("LL1.nonsense"); await vis("#sycode").blur(); ok(/incomplete/.test(await vis("#syerr").innerText()), "a broken setup code is explained");
    await vis("#sycode").fill("LL1." + Buffer.from(JSON.stringify({ u: "https://old.example.ts.net:8443/push", s: secret })).toString("base64url"));
    ok(await until(() => fs.existsSync(latest)) && eq(read(), await st()), "pasting the setup code turns it on and the full log lands on the Mac mini");
    await w(200); ok(/Sent just now/.test(await vis("[data-syncstat]").innerText()), "status: " + (await vis("[data-syncstat]").innerText()).split("\n")[0]);
    ok(!fs.readFileSync(latest, "utf8").includes(secret) && !JSON.stringify(await st()).includes(secret), "the secret is in neither the log nor the push");
    await vis(".back").click(); await w(400); const n0 = sent; await page.evaluate(() => openLogger("Squat")); await w(500); await vis("#logbtn").click(); await w(400); await vis("#logbtn").click();
    ok(await until(() => (read().log[D(1)] || [{ sets: [] }])[0].sets.length === 2) && eq(read(), await st()) && sent - n0 === 1, "logging two sets sends one push with both"); ok(fs.readdirSync(path.join(dir, "history")).length === 2, "history keeps every version");
    await down(); await vis("#logbtn").click(); ok(await until(async () => (await ui()).sync.err === "reach") && (await ui()).sync.pending === 1 && (await st()).log[D(1)][0].sets.length === 3, "Mac mini unreachable: the set is saved on the phone and stays pending");
    await up(); await page.evaluate(() => dispatchEvent(new Event("online"))); ok(await until(() => read().log[D(1)][0].sets.length === 3) && await until(async () => !(await ui()).sync.pending), "back online: it's sent without a tap");
    const hits = async () => { const n = sent; const r = await page.evaluate(() => syncNow()); return [r.ok ? "ok" : r.err, sent - n] };
    pointer = "https://evil.example/push"; ok(same(await hits(), ["ok", 1]), "a pointer to anywhere but the tunnel is ignored; the last good address is used");
    pointer = null; ok(same(await hits(), ["ok", 1]), "pointer missing: the last good address is used");
    await page.evaluate(() => { UI.sync.ep = "http://127.0.0.1:9/push" }); ok(same(await hits(), ["reach", 0]), "old address dead: not sent, stays pending");
    pointer = url; ok(same(await hits(), ["ok", 1]) && !(await ui()).sync.pending, "the pointer moves to a new address: the app follows it by itself");
    await page.evaluate(() => { UI.sync.url = "https://old.example.ts.net:8443/push"; delete UI.sync.ep; saveUI() }); await page.reload(); await page.waitForSelector(".tabbar"); ok(same(await hits(), ["ok", 1]) && !("url" in (await ui()).sync), "a phone set up on v6.0 moves over without a tap");
    const n1 = sent; await page.clock.setFixedTime(at(2)); await page.reload(); ok(await until(() => sent > n1), "opening the app the next day sends again, even with nothing new");
    await page.waitForSelector(".tabbar"); await page.evaluate(() => { UI.sync.secret = "wrong"; saveUI(); return syncNow() }); ok((await ui()).sync.err === "secret", "a wrong secret is refused and said so");
    const post = (h, body) => fetch(url, { method: "POST", headers: { "content-type": "application/json", ...h }, body }).then(async r => [r.status, await r.json()]), good = { "x-coach-secret": secret }, before = fs.readFileSync(latest, "utf8");
    ok((await post({}, "{}"))[0] === 401 && (await post(good, '{"data":{"log":[]}}'))[0] === 400 && (await post(good, "nope"))[0] === 400, "no secret: 401; not a log: 400");
    const e = await post(good, JSON.stringify({ data: { log: {} } })); ok(e[1].result === "kept-latest" && fs.readFileSync(latest, "utf8") === before, "an empty log from a fresh install never replaces the real one");
    ok((await fetch(url, { method: "OPTIONS", headers: { origin: "https://evil.example" } })).headers.get("access-control-allow-origin") === null, "other websites are not allowed in");
    const sum = execFileSync("/usr/bin/python3", [path.join(ROOT, "tools/sync/summarize.py"), "--today", D(2)], { env: { ...process.env, GYM_SYNC_DIR: dir } }).toString();
    ok(/This week: 2 of 4 training days/.test(sum) && /Last week: 4 of 4/.test(sum) && /Lat pulldown: no new best in \d+ sessions/.test(sum) && /last push/.test(sum), "summarize.py reads the synced log: adherence, records, stalls");
    await x.ctx.close();
  } finally { if (proc && proc.exitCode === null) await down(); fs.rmSync(dir, { recursive: true, force: true }) }
}
const results = await Promise.allSettled([scheduleCases(), rxCases(), todayCases(), recompCases(), profileCases(), syncCases()]);
results.forEach(r => { if (r.status === "rejected") { fails++; console.log("  ✗ crashed: " + (r.reason.stack || r.reason)) } });
ok(!errors.length, "zero console errors " + errors.slice(0, 4).join(" | "));
await browser.close(); server.close(); console.log(`\n${engine}: ${passes} passed, ${fails} failed`); process.exit(fails ? 1 : 0);
