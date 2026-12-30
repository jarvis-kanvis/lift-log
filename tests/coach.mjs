// Coach tests (trends, records, plateaus, targets, nudges, goal, projection). Usage: node tests/coach.mjs webkit|msedge-mobile|msedge-desktop
// The clock is fixed and the history seeded (tests/seed-coach.mjs), so every number below is worked out by hand from the seed.
import { webkit, chromium, devices } from "playwright";
import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
import { NOW, key, seed } from "./seed-coach.mjs";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), engine = process.argv[2] || "webkit";
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".webmanifest": "application/manifest+json", ".png": "image/png", ".jpg": "image/jpeg" };
const server = http.createServer((req, res) => { let p = decodeURIComponent(new URL(req.url, "http://x").pathname); if (p.endsWith("/")) p += "index.html"; const f = path.join(ROOT, p); if (!f.startsWith(ROOT) || (f.endsWith("sync-endpoint.json") || !fs.existsSync(f)) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return } res.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(res) }).listen(0);
const BASE = `http://localhost:${server.address().port}/`;
let fails = 0, passes = 0; const ok = (c, m) => { c ? passes++ : fails++; console.log(`  ${c ? "✓" : "✗"} ${m}`) };
const near = (a, b, e = .06) => Math.abs(a - b) <= e, same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const [type, opts, launch] = engine === "webkit" ? [webkit, devices["iPhone 15"], {}] : engine === "msedge-mobile" ? [chromium, devices["Pixel 7"], { channel: "msedge" }] : [chromium, { viewport: { width: 1280, height: 860 } }, { channel: "msedge" }];
const browser = await type.launch(launch), errors = [];
async function open(data) { // each case gets its own profile
  const ctx = await browser.newContext({ ...opts, serviceWorkers: "block" }); ctx.setDefaultTimeout(5000); const page = await ctx.newPage();
  page.on("console", m => m.type() === "error" && errors.push(m.text())); page.on("pageerror", e => errors.push(String(e)));
  await page.clock.setFixedTime(NOW);
  await page.addInitScript(d => { if (!sessionStorage.getItem("s")) { if (d) localStorage.setItem("liftlog.v1", JSON.stringify(d)); sessionStorage.setItem("s", "1") } }, data);
  await page.goto(BASE); await page.waitForSelector(".tabbar"); await page.waitForTimeout(350);
  const vis = s => page.locator(`.stack.on .screen:last-child ${s}`);
  return { ctx, page, vis, w: ms => page.waitForTimeout(ms), st: () => page.evaluate(() => JSON.parse(localStorage.getItem("liftlog.v1"))), text: () => vis(".body").innerText(),
    small: () => page.evaluate(() => [...document.querySelectorAll(".stack.on .screen:last-child button")].filter(b => { const r = b.getBoundingClientRect(); return r.width && (r.height + (b.classList.contains("chip") ? 8 : 0) < 43.9 || r.width < 43.9) }).map(b => b.className + ":" + b.textContent.trim().slice(0, 20))),
    wide: () => page.evaluate(() => { const s = document.querySelector(".stack.on .screen:last-child"), W = s.querySelector(".pad").getBoundingClientRect(); return [...s.querySelectorAll(".body *")].filter(e => !e.closest("svg,.chips,.qstrip") && e.getBoundingClientRect().width && e.getBoundingClientRect().right > W.right + 1).map(e => e.className + ":" + e.textContent.slice(0, 20)) }) };
}
const mini = (rows, extra = {}) => { const log = {}; rows.forEach(([ago, ex, ...sets]) => { (log[key(ago)] = log[key(ago)] || []).push({ ex, sets: sets.map(([kg, reps, w]) => w ? { reps, kg, w: 1 } : { reps, kg }), t: 1 }) }); return { log, custom: [], fav: [], goals: { sets: 12, groups: 3, cardio: 20, days: 3 }, ...extra } };

async function engineCases() {
  const { ctx, page } = await open(seed()), ev = f => page.evaluate(f);
  const src = seed(), saved = await page.evaluate(() => JSON.parse(localStorage.getItem("liftlog.v1") || "{}"));
  ok(same(saved.log, src.log) && same(saved.routines, src.routines) && same(saved.sessions, src.sessions), "opening the coach changes nothing in the saved log, routines or sessions");
  const L = await ev(() => { const L = coach().lifts.get("Bench press"), f = L.ses[0], l = L.ses[L.ses.length - 1]; return { n: L.ses.length, f: f.score, l: l.score, best: L.best } });
  ok(L.n === 12 && near(L.f, 60 * (1 + 7 / 30)) && near(L.l, 72.5 * (1 + 9 / 30)) && near(L.best, L.l), `Epley, best set per session: bench ${L.f.toFixed(1)} → ${L.l.toFixed(1)} kg over ${L.n} sessions`);
  const a = await ev(() => Object.fromEntries(["Chest", "Back", "Shoulders", "Legs", "Quads", "Calves", "Lats"].map(k => { const x = areaStatus(k); return [k, { st: x.st, pct: x.pct, gap: x.gap, label: x.label, lvl: x.level.n }] })));
  ok(a.Chest.st === "improving" && near(a.Chest.pct, (72.5 * 1.3) / (67.5 * 1.3) - 1, .005), `Chest improving, ${(a.Chest.pct * 100).toFixed(1)}% over 4 weeks`);
  ok(a.Back.st === "flat" && /Flat \d+ weeks/.test(a.Back.label), `Back: ${a.Back.label}`);
  ok(a.Legs.st === "untrained" && a.Legs.gap === 26 && a.Quads.st === "untrained", `Legs: ${a.Legs.label}`);
  ok(a.Calves.st === "untrained" && a.Calves.gap === null, `Calves: ${a.Calves.label}`);
  ok(a.Chest.lvl === 1 + Math.floor(Math.log(L.l / L.f) / Math.log(1.025)), `Chest level ${a.Chest.lvl} = 2.5% steps above the first weeks`);
  const pr = await ev(() => prsBetween(span7(0).a, span7(0).b).map(p => [p.name, p.x.kg, p.x.reps]));
  ok(same(pr.map(p => p[0]).sort(), ["Bench press", "Overhead press"]) && pr.some(p => p[1] === 72.5 && p[2] === 9), "records in the last 7 days: " + JSON.stringify(pr));
  ok(await ev(() => coach().prs.every(p => p.v > p.prev) && !coach().prs.some(p => p.k === coach().first)), "the first session of a lift is a baseline, never a record");
  const row = await ev(() => { const m = nextMove("Barbell row"); return { n: m.stall.n, kind: m.kind, kg: m.kg, reps: m.reps } });
  ok(row.kind === "deload" && row.kg === 52.5 && row.n >= 4, "Barbell row stalled → 10% lighter, rounded to a loadable 52.5 kg: " + JSON.stringify(row));
  const bm = await ev(() => { const m = nextMove("Bench press"); return { kind: m.kind, kg: m.kg, reps: m.reps, stall: m.stall } });
  ok(bm.kind === "rep" && bm.kg === 72.5 && bm.reps === 10 && !bm.stall, "Bench press: same weight, one more rep (9 → 10)");
  const turn = await ev(() => { const x = routineTurns().find(x => x.r.id === "rC"); return { s: x.skipped, next: nextRoutine().id, act: weekAction().id } });
  ok(turn.s === 3 && turn.act === "skip:rC" && turn.next === "rB", "leg day skipped 3 times → it's the week's move");
  const p = await ev(() => { const x = projectLift(coach().lifts.get("Bench press")); const r = projectLift(coach().lifts.get("Lat pulldown")); return { now: x.now, to: x.to, flat: r.gain } });
  ok(p.to > p.now && p.to <= p.now * 1.25 && near(p.flat, 0, 1e-9), `3-month projection: bench ${p.now.toFixed(1)} → ${p.to.toFixed(1)} kg, flat lift stays flat`);
  const mono = await ev(() => { // levels never drop: replay the log day by day
    const keep = S.log, ks = Object.keys(keep).sort(), bad = []; let prev = {}; S.log = {};
    ks.forEach(k => { S.log = { ...S.log, [k]: keep[k] }; COACH = null; GROUPS6().forEach(g => { const x = areaStatus(g).level.x; if (x < (prev[g] || 0) - 1e-6) bad.push([k, g, prev[g], x]); prev[g] = x }) });
    S.log = keep; COACH = null; return bad });
  ok(!mono.length, "levels never drop while replaying 12 weeks " + JSON.stringify(mono.slice(0, 2)));
  const ms = await ev(() => { const keep = S.log, big = {}; for (let i = 0; i < 700; i++) { const k = addDays(today(), -i); big[k] = Object.values(keep)[i % 30].map(e => ({ ...e })) } S.log = big; COACH = null; LAST = null; const t = performance.now(); coach(); GROUPS6().map(areaStatus); ALL_MUSCLES.map(areaStatus); weekAction(); projections(); const d = performance.now() - t; S.log = keep; COACH = null; LAST = null; return d });
  ok(ms < 400, `700 training days computed in ${Math.round(ms)} ms`);
  await ctx.close();
}

async function moveCases() { // next-set rules on small histories
  const cases = [
    ["all sets at the top of the range → add weight", [[9, [60, 10], [60, 10], [60, 10]], [2, [60, 10], [60, 10], [60, 10]]], { kind: "weight", kg: 62.5, reps: 6 }],
    ["stalled 3 sessions → win a rep", [[20, [60, 8]], [15, [60, 8]], [9, [60, 8]], [2, [60, 8]]], { kind: "stall", kg: 60, reps: 9 }],
    ["stalled 4+ sessions → deload 10%", [[25, [60, 8]], [20, [60, 8]], [15, [60, 8]], [9, [60, 8]], [2, [60, 8]]], { kind: "deload", kg: 52.5, reps: 10 }],
    ["after the lighter session → back to top weight", [[25, [60, 8]], [20, [60, 8]], [15, [60, 8]], [9, [60, 8]], [2, [52.5, 10]]], { kind: "rebuild", kg: 60, reps: 6 }],
    ["no second deload right after the first", [[25, [60, 8]], [20, [60, 8]], [15, [60, 8]], [9, [52.5, 10]], [2, [60, 6]]], { kind: "stall", kg: 60, reps: 7 }],
    ["3+ weeks away → ease back in", [[40, [60, 8]], [30, [60, 9]]], { kind: "back", kg: 52.5, reps: 6 }],
    ["heavy fives stay in a low range", [[9, [100, 5]], [2, [100, 5]]], { kind: "rep", kg: 100, reps: 6 }],
    ["warm-ups are ignored", [[9, [60, 8]], [2, [100, 10, 1], [60, 9]]], { kind: "rep", kg: 60, reps: 10 }]];
  const { ctx, page } = await open(mini([[2, "Bench press", [60, 8]]]));
  for (const [name, h, want] of cases) {
    const got = await page.evaluate(log => { S.log = log; COACH = null; LAST = null; const m = nextMove("Bench press"); return { kind: m.kind, kg: m.kg, reps: m.reps } }, mini(h.map(([ago, ...s]) => [ago, "Bench press", ...s])).log);
    ok(same(got, want), `${name}: ${JSON.stringify(got)}`);
  }
  const live = await page.evaluate(log => { S.log = log; COACH = null; LAST = null; const e = exOf("Bench press"), t = a => { const m = nextSet(e, null, a.map(([kg, reps]) => ({ kg, reps }))); return m && [m.kind, m.kg, m.reps] }; return { s1: t([]), s2: t([[60, 9]]), low: t([[60, 4]]), high: t([[60, 13]]), end: t([[60, 9], [60, 8], [60, 8]]) } }, mini([[2, "Bench press", [60, 8], [60, 7], [60, 7]]]).log);
  ok(same(live, { s1: ["rep", 60, 9], s2: ["rep", 60, 8], low: ["ease", 57.5, 6], high: ["weight", 62.5, 6], end: null }), "targets adapt set by set: " + JSON.stringify(live));
  const body = await page.evaluate(log => { S.log = log; COACH = null; LAST = null; const m = nextMove("Pull-ups"); return [aim(m), coach().prs.length, prText(coach().prs[0])] }, mini([[9, "Pull-ups", [0, 6]], [2, "Pull-ups", [0, 8]]]).log);
  ok(same(body, ["9 reps", 1, "+2 reps"]), "bodyweight lifts run on reps: " + JSON.stringify(body));
  const lb = await page.evaluate(log => { S.unit = "lb"; S.log = log; COACH = null; LAST = null; const m = nextMove("Bench press"), r = aim(m); S.unit = "kg"; return r }, mini([[2, "Bench press", [135 / 2.20462, 10], [135 / 2.20462, 10]]]).log);
  ok(lb === "140 lb × 6", "pounds move in 5 lb steps: " + lb);
  await ctx.close();
}

const NAV = { grow: ["progress"], progress: ["progress"], coach: ["coach"], you: ["you"], today: ["path"], path: ["path"], log: ["you", "#ylib"], body: ["progress", "#seebody"], history: ["you", "#yhist"], routines: ["you", "#yrout"], week: ["you", "#yweek"], settings: ["path", "#hgear"], charts: ["progress", "#charts"], journey: ["progress", "#journey"], measure: ["progress", "#measure"], day: ["you", "#goals"], sync: ["coach", "#syncb"] };
const goTo = async (page, t) => { const [tb, id] = NAV[t]; await page.evaluate(() => Object.keys(stacks).forEach(popToRoot)); await page.click(`.tabbar [data-t=${tb}]`); await page.waitForTimeout(350); if (id) { await page.locator(`.stack.on .screen:last-child ${id}`).click(); await page.waitForTimeout(450) } }; // where each v6 screen lives now
async function uiCases() {
  const { ctx, page, vis, w, st, text, small, wide } = await open(seed());
  const check = async n => { const a = await small(), b = await wide(); ok(!a.length && !b.length, `${n}: buttons ≥ 44 pt, nothing overflows ${a.length || b.length ? JSON.stringify([a.slice(0, 3), b.slice(0, 3)]) : ""}`) };
  const go = n => goTo(page, n); await go("grow"); let t = await text();
  ok(/Yes\. You're stronger over 4 weeks/.test(t) && /^\+\d+%$/.test(await vis(".verdict .big").innerText()), "Grow answers the question: " + await vis(".verdict .big").innerText());
  ok(await vis("#areas [data-area]").count() === 6 && /Improving/.test(t) && /Flat \d+ weeks/.test(t) && /Untrained 26 days/.test(t), "six groups with trend labels");
  ok(await vis("#wins [data-prog]").count() === 2 && /Bench press/.test(await vis("#wins").innerText()), "last 7 days, with both new records"); await check("Progress");
  await go("coach"); ok(/Do Leg day next/.test(await vis("#action").innerText()) && await vis("#actgo").count() === 1, "Coach: one fix for the week");
  ok(await vis("#stalls [data-prog]").count() >= 1 && /Barbell row/.test(await vis("#stalls").innerText()), "stalled lifts with a concrete move");
  await check("Coach"); await go("journey"); t = await text(); ok(/In 3 months/.test(t) && /Bench press/.test(await vis("#proj").innerText()), "projection");
  await check("V-taper"); await go("coach");
  // one tap to accept, undo, existing items untouched
  const before = (await st()).routines;
  ok(await vis("#tune [data-tune]").count() >= 1 && /Calf raise/.test(await vis("#tune").innerText()), "suggests Calf raise for untrained calves");
  await vis('#tune [data-tune="0"]').click(); await w(250);
  const after = (await st()).routines, grew = after.findIndex((r, i) => r.items.length === before[i].items.length + 1);
  ok(after.length === 3 && grew === 2 && after[2].items.at(-1).ex === "Calf raise" && same(after.map((r, i) => r.items.slice(0, before[i].items.length)), before.map(r => r.items)), "one tap adds it at the end of Leg day; everything already there is unchanged");
  await page.click(".toast button"); await w(200);
  ok(same((await st()).routines, before), "Undo puts the routine back exactly");
  await vis("#actoff").click(); await w(200);
  ok(!/Do Leg day next/.test(await vis("#action").innerText()), "Not now moves on to: " + await vis("#action .at").innerText());
  await page.click(".toast button"); await w(200); ok(/Do Leg day next/.test(await vis("#action").innerText()), "and can be undone");
  // goal
  await go("journey"); await vis("#gset").click(); await w(350);
  ok(await page.locator(".sheet [role=radio]").count() === 7 && await page.locator('.sheet [aria-checked="true"]').count() === 2, "goal sheet: pick a focus and how far");
  await page.click('.sheet [data-p="upper"]'); await page.click('.sheet [data-up="3"]'); await page.click("#psave"); await w(400);
  let s = await st();
  ok(s.physique.id === "upper" && s.physique.up === 3 && s.physique.from.Chest > 5 && same(s.log, seed().log), "goal saved beside the log, log untouched");
  ok(/Bigger chest and arms/.test(await vis("#goalbox").innerText()) && await vis("#goalbox .meter").count() === 3 && /0%/.test(await vis("#goalbox .ghead").innerText()), "goal starts at 0% from today's level");
  await check("V-taper with goal");
  // trend screens
  await go("grow");
  await vis('#areas [data-area="Chest"]').click(); await w(400); t = await text();
  ok(/Improving/.test(t) && /Level \d+/.test(t) && await vis("svg.chart").count() === 1 && /Bench press/.test(t), "Chest: trend line, level, lifts that count"); await check("Chest");
  await vis('[data-prog="Bench press"]').click(); await w(400); t = await text();
  ok(/Next time\s*72\.5 kg × 10/.test(t) && /In 3 months at this pace/.test(t), "lift screen: next time and where it's heading"); await check("Lift");
  await vis(".back").click(); await w(400); await vis(".back").click(); await w(400);
  // recap
  await go("charts"); await vis("#recap").click(); await w(400); t = await text(); ok(/This week/.test(t) && /Last week/.test(t) && /records?/.test(t), "weekly recap by week"); await check("Recap"); await vis(".back").click(); await w(400);
  // body map
  await go("grow"); await vis("#seebody").click(); await w(400); t = await text();
  const cls = m => vis(`svg [data-m="${m}"]`).first().getAttribute("class");
  ok(await cls("Mid chest") === "s-improving" && await cls("Quads") === "s-untrained" && await cls("Calves") === "s-untrained" && await cls("Lats") === "s-flat", "body map coloured by status");
  ok(/Needs attention/.test(t) && /Calves/.test(await vis("#need").innerText()), "what's neglected is listed first"); await check("Body");
  await vis('#need [data-area="Calves"]').click(); await w(400); ok(await vis('[data-ex="Calf raise"]').count() === 1, "neglected muscle → exercises for it"); await vis(".back").click(); await w(400);
  // logger: target, fill, record, level
  await page.evaluate(() => openLogger("Bench press")); await w(450);
  ok(/Set 1 target\s*72\.5 kg × 10/.test(await vis("#target").innerText()) && /Use/.test(await vis("#target .use").innerText()), "logger shows the set target");
  ok(await vis("#in-reps").inputValue() === "9", "the target never fills itself in");
  await vis("#target").click(); ok(await vis("#in-reps").inputValue() === "10" && await vis("#target .use").innerText() === "Filled", "one tap fills it");
  await vis("#logbtn").click(); await w(550);
  ok(await vis(".setlist .pr").innerText() === "Record" && /New record/.test(await page.locator(".toast.win").innerText()), "record tagged and celebrated: " + await page.locator(".toast span").innerText());
  ok(await page.evaluate(() => { const r = document.querySelector(".toast").getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth }), "celebration fits the screen");
  await vis("#logbtn").click(); await w(550); ok(await vis(".setlist .pr").count() === 1 && await page.locator(".toast.win.on").count() <= 1, "the same set again is not a second record");
  s = await st(); ok(same(Object.keys(s.log[key(0)][0].sets[0]).sort(), ["kg", "reps"]), "set saved in the same shape as before");
  await check("Logger"); await vis(".back").click(); await w(400);
  await page.evaluate(() => openLogger("Barbell row")); await w(450);
  ok(/Stalled · Set 1 target/.test(await vis("#target").innerText()) && /52\.5 kg × 10/.test(await vis("#target").innerText()), "stalled lift: alert and move in the logger"); await vis(".back").click(); await w(400);
  await go("grow");
  ok(/3\s*Records/i.test((await text()).replace(/\n/g, " ")), "the new record shows up in this week's wins");
  // start the week's move
  await go("coach"); await vis("#actgo").click(); await w(600);
  ok((await st()).live.rid === "rC" && /Squat/.test(await text()), "the action starts Leg day");
  await ctx.close();
}

async function stateCases() {
  let x = await open(null); await goTo(x.page, "grow"); ok(/Log your first workout to find out/.test(await x.text()) && await x.vis("#go").count() === 1, "new user: one clear first step"); ok(!(await x.small()).length, "empty state buttons ≥ 44 pt"); await x.ctx.close();
  x = await open(mini([[3, "Bench press", [60, 8]], [1, "Squat", [80, 5]]])); await goTo(x.page, "grow"); ok(/Building your baseline/.test(await x.text()) && !/[+−]\d+%/.test(await x.vis(".verdict").innerText()), "two workouts: says it's too early, invents no trend"); await x.ctx.close();
  const d = seed(), cut = Object.fromEntries(Object.entries(d.log).filter(([k]) => k < key(8))); d.log = cut; d.sessions = d.sessions.filter(s => s.k < key(8));
  x = await open(d); await goTo(x.page, "coach"); const a = await x.vis("#action").innerText(); ok(/9 days off\. One session restarts it/.test(a) && /Start (Leg|Pull) day/.test(a), "gone quiet: " + a.split("\n")[1]); await x.ctx.close();
  x = await open(mini([[21, "Bench press", [60, 8]], [14, "Bench press", [60, 8]], [9, "Bench press", [60, 8]], [2, "Bench press", [60, 9]]], { plan: { id: "" } })); // no weekly plan: the plan would already cover these
  const n = await x.page.evaluate(() => { const n = routineNudges()[0]; return { kind: n.kind, cta: n.cta, names: n.names } }); ok(n.kind === "split" && n.names.includes("Back"), "no routines, most muscles missing → offers a catch-up day " + JSON.stringify(n.names));
  await x.page.evaluate(() => routineNudges()[0].run()); const r = (await x.st()).routines; ok(r.length === 1 && r[0].items.length >= 3 && r[0].items.every(i => i.sets === 3 && i.reps), "catch-up day created: " + r[0].items.map(i => i.ex).join(", ")); await x.ctx.close();
  const slip = mini([[35, "Bench press", [80, 8]], [28, "Bench press", [80, 8]], [21, "Bench press", [75, 8]], [14, "Bench press", [70, 8]], [8, "Bench press", [70, 7]], [2, "Bench press", [70, 7]]]);
  x = await open(slip); await goTo(x.page, "grow"); ok(/slipped/.test(await x.text()) && await x.page.evaluate(() => areaStatus("Chest").st) === "declining", "losing strength is said plainly"); await x.ctx.close();
}
const results = await Promise.allSettled([engineCases(), moveCases(), uiCases(), stateCases()]);
results.forEach(r => { if (r.status === "rejected") { fails++; console.log("  ✗ crashed: " + (r.reason.stack || r.reason)) } });
ok(!errors.length, "zero console errors " + errors.slice(0, 4).join(" | "));
await browser.close(); server.close(); console.log(`\n${engine}: ${passes} passed, ${fails} failed`); process.exit(fails ? 1 : 0);
