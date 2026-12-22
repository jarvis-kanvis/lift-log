// Starter plan screenshots (WebKit, iPhone 15, simulated Home Screen app). Usage: node tests/media-janplan.mjs <outdir> [url]
// Without a url it serves the working copy; with one (the live site) it also prints what that site serves.
import { webkit, devices } from "playwright";
import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.resolve(process.argv[2] || path.join(ROOT, "tests/out")); fs.mkdirSync(OUT, { recursive: true });
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".webmanifest": "application/manifest+json", ".png": "image/png", ".jpg": "image/jpeg" };
const server = http.createServer((req, res) => { let p = decodeURIComponent(new URL(req.url, "http://x").pathname); if (p.endsWith("/")) p += "index.html"; const f = path.join(ROOT, p); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return } res.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(res) }).listen(0);
const URL_ = (process.argv[3] || `http://localhost:${server.address().port}/`) + "?sim=1";
const d = new Date(Date.now() - 3 * 864e5), k = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
// demo history, not anyone's real data
const DEMO = { log: { [k]: [{ ex: "Bench press", sets: [{ reps: 8, kg: 60 }, { reps: 8, kg: 60 }], t: 1 }, { ex: "Squat", sets: [{ reps: 8, kg: 80 }], t: 2 }] }, custom: [], fav: [], goals: { sets: 12, groups: 3, cardio: 20 }, routines: [{ id: "r1", name: "Push day", items: [{ ex: "Bench press", sets: 3, reps: 8, kg: 60 }] }] };
const browser = await webkit.launch(), errors = [];
const page = await (await browser.newContext({ ...devices["iPhone 15"], deviceScaleFactor: 3 })).newPage();
page.on("console", m => m.type() === "error" && errors.push(m.text())); page.on("pageerror", e => errors.push(String(e)));
await page.addInitScript(x => { Object.defineProperty(navigator, "standalone", { get: () => true }); if (!sessionStorage.getItem("s")) { localStorage.setItem("liftlog.v1", JSON.stringify(x)); sessionStorage.setItem("s", 1) } }, DEMO);
const v = s => page.locator(`.stack.on .screen:last-child ${s}`), w = ms => page.waitForTimeout(ms);
const shot = async n => { await w(500); await page.screenshot({ path: path.join(OUT, n + ".png") }) };
await page.goto(URL_); await page.waitForSelector(".tabbar"); await w(900);
await v("[data-addplan]").scrollIntoViewIfNeeded(); await v(".scroll").evaluate(e => e.scrollBy(0, 160)); await shot("1-today-add-plan");
await v("[data-plan]").click(); await w(500); await v("#pinfo summary").click(); await shot("2-plan-card");
await v("#padd").click(); await w(2600);
await v(".back").click(); await w(500);
await v('[data-open]').nth(1).click(); await shot("3-day1-routine");
await v("#rstart").click(); await w(900); await v("#in-kg").fill("22.5"); await v("#logbtn").click(); await w(2800); await v(".scroll").evaluate(e => e.scrollTop = 0); await shot("4-live-session");
const r = await page.evaluate(async () => ({ sw: (await (await fetch("sw.js", { cache: "reload" })).text()).match(/VERSION = "([^"]+)"/)[1], routines: S.routines.map(x => `${x.name} (${x.items.length})`), log: S.log, live: S.live && S.live.name }));
console.log(JSON.stringify({ url: URL_, ...r, consoleErrors: errors }, null, 1));
await browser.close(); server.close();
