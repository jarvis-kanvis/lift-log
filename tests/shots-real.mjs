// Screenshots of every key screen with sample data (never real data). node tests/shots-real.mjs [out dir] [dark|light]
import { webkit, devices } from "playwright"; import http from "http"; import fs from "fs"; import path from "path"; import { fileURLToPath } from "url";
import { seedPlan, at } from "./seed-plan.mjs";
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."), out = (process.env.SHOTS || process.argv[2]) || path.join(root, "shots-real"), theme = process.argv[3] || "dark"; fs.mkdirSync(out, { recursive: true });
const T = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".jpg": "image/jpeg", ".png": "image/png", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json" };
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split("?")[0]).replace(/\/$/, "/index.html")); if ((f.endsWith("sync-endpoint.json") || !fs.existsSync(f))) { r.writeHead(404); return r.end() } r.writeHead(200, { "content-type": T[path.extname(f)] || "text/plain" }); fs.createReadStream(f).pipe(r) }).listen(0);
const b = await webkit.launch(), errs = [];
async function open(seed, day, h = 18) {
  const c = await b.newContext({ ...devices["iPhone 15"], serviceWorkers: "block" }), p = await c.newPage(); p.on("pageerror", e => errs.push(e.message + "\n" + (e.stack || "").slice(0, 300))); p.on("console", m => m.type() === "error" && errs.push(m.text()));
  await p.clock.install({ time: at(day, h) });
  await p.addInitScript(([s, t]) => { if (!localStorage.getItem("liftlog.v1")) localStorage.setItem("liftlog.v1", JSON.stringify(s)); if (!localStorage.getItem("liftlog.ui")) localStorage.setItem("liftlog.ui", JSON.stringify({ hintDone: 1, theme: t })) }, [seed, theme]);
  await p.goto(`http://localhost:${srv.address().port}/?sim`); await p.waitForSelector(".tabbar"); await p.clock.runFor(700); return p;
}
const vis = s => `.stack.on .screen:last-child ${s}`; let n = 0;
const shot = async (p, name) => { await p.clock.runFor(1500); await p.waitForTimeout(450); const o = await p.evaluate(() => { const s = [...document.querySelectorAll(".stack.on .screen:last-child .scroll")].pop(); return s.scrollWidth - s.clientWidth }); if (o > 0) errs.push(`${name}: sideways overflow ${o}px`); await p.screenshot({ path: path.join(out, String(++n).padStart(2, "0") + "-" + name + (theme === "light" ? "-light" : "") + ".png") }) };
const tap = async (p, s) => { await p.locator(s).first().evaluate(e => e.click()); await p.clock.runFor(500) };
const down = (p, y) => p.evaluate(y => { const s = [...document.querySelectorAll(".stack.on .screen:last-child .scroll")].pop(); s.scrollTop = y }, y);
const js = (p, f, a) => p.evaluate(f, a);
export { open, shot, tap, down, js, vis, errs, srv, b };
if (process.argv[1].endsWith("shots-real.mjs")) {
  const p = await open(seedPlan([0]), 1);
  await shot(p, "path-today"); await tap(p, vis("[data-see]")); await shot(p, "day-plan"); await js(p, () => pop()); await p.clock.runFor(500);
  await tap(p, vis(".nd.today")); await shot(p, "workout-first-set");
  for (let i = 0; i < 2; i++) { await tap(p, vis("#logbtn")); } await shot(p, "workout-rest"); await tap(p, vis("[data-set]")); await shot(p, "workout-fix-set"); await tap(p, vis("[data-set]"));
  await tap(p, "#wmenu"); await shot(p, "workout-menu"); await tap(p, "#mswap"); await shot(p, "workout-swap"); await tap(p, "#skeep");
  await js(p, () => { const L = S.live; L.q.forEach((it, i) => { const e = exOf(it.ex), s = topS(); while (!itemDone(it)) { L.cur = i; renderScreen(s); topS().dock.querySelector("#logbtn").click() } }) }); await p.waitForTimeout(900); await p.clock.runFor(4000);
  await p.clock.runFor(600); await shot(p, "workout-all-done"); await tap(p, vis("#wdone")); await p.clock.runFor(2500); await shot(p, "finish");
  await tap(p, vis("#fgo")); await p.clock.runFor(900); await shot(p, "path-done");
  await tap(p, vis("#logother")); await shot(p, "log-something-else"); await js(p, () => pop()); await p.clock.runFor(500);
  await tap(p, vis("#hstreak")); await shot(p, "streak"); await tap(p, "#sclose");
  await tap(p, "[data-t=progress]"); await shot(p, "progress"); await down(p, 620); await shot(p, "progress-2");
  for (const [id, nm] of [["journey", "v-taper"], ["seebody", "muscles"], ["charts", "lifts"], ["recs", "records"], ["measure", "waist-weight"], ["cardio", "cardio-abs"]]) { await down(p, 0); await tap(p, vis("#" + id)); await shot(p, nm); await js(p, () => pop()); await p.clock.runFor(500) }
  await tap(p, "[data-t=coach]"); await shot(p, "coach"); await down(p, 700); await shot(p, "coach-2"); await tap(p, vis("[data-rev]")); await shot(p, "coach-review"); await js(p, () => pop());
  await tap(p, "[data-t=you]"); await shot(p, "you"); await tap(p, vis("#badges")); await shot(p, "badges"); await js(p, () => pop()); await p.clock.runFor(500);
  for (const [id, nm] of [["yweek", "week"], ["yhist", "history"], ["ylib", "library"], ["yrout", "routines"], ["yset", "settings"]]) { await tap(p, vis("#" + id)); await shot(p, nm); await js(p, () => pop()); await p.clock.runFor(500) }
  await js(p, () => push(ExProgressScreen("Lat pulldown"))); await p.clock.runFor(500); await shot(p, "lift"); await js(p, () => pop());
  const q = await open(seedPlan([0]), 2); await shot(q, "path-missed-day-moved"); await tap(q, vis("[data-miss]:not([data-miss=''])")); await shot(q, "missed-day");
  const r = await open(seedPlan([0, 1]), 2); await shot(r, "path-rest-day");
  console.log(n, "shots in", out); console.log(errs.length ? "ERRORS\n" + [...new Set(errs)].join("\n") : "no errors"); await b.close(); srv.close();
}
