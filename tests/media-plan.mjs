// Weekly plan screenshots (WebKit, iPhone 15, simulated Home Screen app, demo data). Usage: node tests/media-plan.mjs <outdir> [live url]
import { webkit, devices } from "playwright";
import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
import { at, seedPlan } from "./seed-plan.mjs";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), OUT = path.resolve(process.argv[2] || path.join(ROOT, "tests/out")); fs.mkdirSync(OUT, { recursive: true });
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".webmanifest": "application/manifest+json", ".png": "image/png", ".jpg": "image/jpeg" };
const server = http.createServer((req, res) => { let p = decodeURIComponent(new URL(req.url, "http://x").pathname); if (p.endsWith("/")) p += "index.html"; const f = path.join(ROOT, p); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return } res.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(res) }).listen(0);
const URL_ = (process.argv[3] || `http://localhost:${server.address().port}/`) + "?sim=1", errors = [], browser = await webkit.launch();
async function session(data, now, ui, fn) {
  const page = await (await browser.newContext({ ...devices["iPhone 15"], deviceScaleFactor: 3 })).newPage(); page.on("console", m => m.type() === "error" && errors.push(m.text())); page.on("pageerror", e => errors.push(String(e)));
  await page.clock.setFixedTime(now); await page.addInitScript(([x, u]) => { Object.defineProperty(navigator, "standalone", { get: () => true }); if (!sessionStorage.getItem("s")) { localStorage.setItem("liftlog.v1", JSON.stringify(x)); if (u) localStorage.setItem("liftlog.ui", JSON.stringify(u)); sessionStorage.setItem("s", 1) } }, [data, ui]);
  await page.goto(URL_); await page.waitForSelector(".tabbar"); const w = ms => page.waitForTimeout(ms); await w(900);
  await fn({ page, w, v: s => page.locator(`.stack.on .screen:last-child ${s}`), shot: async n => { await w(500); await page.screenshot({ path: path.join(OUT, n + ".png") }) }, tab: async t => { await page.click(`.tabbar [data-t=${t}]`); await w(400) },
    to: t => page.evaluate(t => { const sc = document.querySelector(".stack.on .screen:last-child .scroll"), h = [...sc.querySelectorAll(".sec,#rxlist")].find(x => x.id === t || x.textContent.startsWith(t)); sc.scrollTop += h.getBoundingClientRect().top - 110 }, t) });
}
const body = [21, 14, 7].map((d, i) => ({ k: ["2026-12-09", "2026-12-16", "2026-12-23"][i], waist: 88 - .5 * i, kg: 70.6 - .2 * i }));
await Promise.all([
  session(seedPlan({ 0: 0 }, { extra: { body } }), at(2), null, async ({ page, w, v, shot, tab, to }) => {
    await shot("01-grow-todays-session"); await to("Recomp"); await shot("07-recomp"); await to("In 3 months"); await shot("08-projection");
    await tab("today"); await shot("02-today-missed-tuesday"); await to("rxlist"); await shot("03-prescription"); await to("Fat loss"); await shot("09-steps-protein");
    await v(".scroll").evaluate(e => e.scrollTop = 0); await v('[data-pday="2"]').click(); await shot("04-day3-deload"); await v(".back").click(); await w(400);
    await v("#pstart").click(); await shot("05-guided-set1"); await v("#logbtn").click(); await w(2500); await shot("06-guided-rest-timer");
  }),
  session(seedPlan(), at(3), null, async ({ page, shot, tab, v }) => { await tab("today"); await shot("10-too-many-missed"); await v("#pset").click(); await shot("11-your-week") }),
  session(seedPlan({ 0: 0, 1: 1 }), at(2), null, async ({ shot, tab }) => { await tab("today"); await shot("13-rest-day") }),
  session(seedPlan({ 0: 0 }), at(1), null, async ({ page, shot, tab, v }) => { await tab("history"); await v("#syncb").click(); await shot("12-coach-sync") })]);
const p = await browser.newPage(); await p.goto(URL_); console.log(JSON.stringify({ url: URL_, sw: await p.evaluate(async () => (await (await fetch("sw.js", { cache: "reload" })).text()).match(/VERSION = "([^"]+)"/)[1]), errors }));
await browser.close(); server.close();
