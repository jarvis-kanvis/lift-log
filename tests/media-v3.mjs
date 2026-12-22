// v3 media: last weight, history and suggestions (WebKit, iPhone 15, simulated Home Screen app).
// Usage: node tests/media-v3.mjs <outdir>
import { webkit, devices } from "playwright";
import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
import { execSync } from "node:child_process";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.resolve(process.argv[2] || path.join(ROOT, "tests/out")); fs.mkdirSync(OUT, { recursive: true });
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".webmanifest": "application/manifest+json", ".png": "image/png", ".jpg": "image/jpeg" };
const server = http.createServer((req, res) => { let p = decodeURIComponent(new URL(req.url, "http://x").pathname); if (p.endsWith("/")) p += "index.html"; const f = path.join(ROOT, p); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return } res.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(res) }).listen(0);
const BASE = `http://localhost:${server.address().port}/?sim=1`;
const day = n => { const d = new Date(); d.setDate(d.getDate() - n); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0") };
// demo history (not anyone's real data): a few sessions this week so the week strip and body map look lived-in
const DEMO = { log: {
  [day(1)]: [{ ex: "Squat", sets: [{ reps: 8, kg: 80 }, { reps: 8, kg: 80 }, { reps: 6, kg: 85 }], t: 1 }, { ex: "Romanian deadlift", sets: [{ reps: 10, kg: 60 }, { reps: 10, kg: 60 }], t: 2 }, { ex: "Leg extension", sets: [{ reps: 12, kg: 40 }, { reps: 12, kg: 40 }], t: 3 }, { ex: "Calf raise", sets: [{ reps: 15, kg: 50 }, { reps: 15, kg: 50 }], t: 4 }, { ex: "Cycling", sets: [{ min: 20 }], t: 5 }],
  [day(2)]: [{ ex: "Pull-ups", sets: [{ reps: 8, kg: 0 }, { reps: 7, kg: 0 }, { reps: 6, kg: 0 }], t: 1 }, { ex: "Barbell row", sets: [{ reps: 10, kg: 50 }, { reps: 10, kg: 50 }, { reps: 8, kg: 55 }], t: 2 }, { ex: "Hammer curl", sets: [{ reps: 12, kg: 12 }, { reps: 12, kg: 12 }], t: 3 }, { ex: "Face pull", sets: [{ reps: 15, kg: 20 }, { reps: 15, kg: 20 }], t: 4 }, { ex: "Treadmill", sets: [{ min: 15 }], t: 5 }],
  [day(4)]: [{ ex: "Overhead press", sets: [{ reps: 8, kg: 35 }, { reps: 8, kg: 35 }, { reps: 6, kg: 37.5 }], t: 1 }, { ex: "Lateral raise", sets: [{ reps: 15, kg: 8 }, { reps: 12, kg: 8 }, { reps: 12, kg: 8 }], t: 2 }, { ex: "Tricep pushdown", sets: [{ reps: 12, kg: 25 }, { reps: 12, kg: 25 }], t: 3 }, { ex: "Plank", sets: [{ reps: 1, kg: 0 }], t: 4 }, { ex: "Rowing machine", sets: [{ min: 20 }], t: 5 }],
  [day(12)]: [{ ex: "Bench press", sets: [{ reps: 8, kg: 60 }, { reps: 8, kg: 60 }, { reps: 7, kg: 60 }], t: 1 }, { ex: "Barbell row", sets: [{ reps: 10, kg: 47.5 }, { reps: 10, kg: 47.5 }], t: 2 }],
  [day(19)]: [{ ex: "Bench press", sets: [{ reps: 8, kg: 57.5 }, { reps: 8, kg: 57.5 }], t: 1 }],
  [day(26)]: [{ ex: "Bench press", sets: [{ reps: 8, kg: 55 }, { reps: 8, kg: 55 }], t: 1 }],
  [day(5)]: [{ ex: "Bench press", sets: [{ reps: 10, kg: 60 }, { reps: 8, kg: 62.5 }, { reps: 8, kg: 62.5 }], t: 1 }, { ex: "Incline dumbbell press", sets: [{ reps: 10, kg: 22.5 }, { reps: 10, kg: 22.5 }], t: 2 }, { ex: "Russian twist", sets: [{ reps: 20, kg: 5 }], t: 3 }]
}, custom: [], goals: { sets: 12, groups: 3, cardio: 20 }, fav: ["Bench press"] };

const TAPS = () => {
  addEventListener("pointerdown", e => { const d = document.createElement("div"); d.style.cssText = `position:fixed;left:${e.clientX - 22}px;top:${e.clientY - 22}px;width:44px;height:44px;border-radius:50%;background:rgba(255,255,255,.35);border:2px solid rgba(255,255,255,.7);z-index:99999;pointer-events:none;transition:transform .45s ease-out,opacity .45s ease-out`; document.documentElement.appendChild(d); requestAnimationFrame(() => { d.style.transform = "scale(1.6)"; d.style.opacity = "0" }); setTimeout(() => d.remove(), 500) }, true);
};
const browser = await webkit.launch();
const mk = async (video) => {
  const ctx = await browser.newContext(video
    ? { ...devices["iPhone 15"], viewport: { width: 786, height: 1704 }, screen: { width: 786, height: 1704 }, deviceScaleFactor: 1, recordVideo: { dir: path.join(OUT, "raw"), size: { width: 786, height: 1704 } } }
    : { ...devices["iPhone 15"], deviceScaleFactor: 3 });
  if (video) await ctx.addInitScript(() => { document.addEventListener("DOMContentLoaded", () => { document.documentElement.style.zoom = "2" }) });
  await ctx.addInitScript(([demo]) => { Object.defineProperty(navigator, "standalone", { get: () => true }); if (!sessionStorage.getItem("s")) { localStorage.setItem("liftlog.v1", JSON.stringify(demo)); sessionStorage.setItem("s", 1) } }, [DEMO]);
  if (video) await ctx.addInitScript(TAPS);
  const page = await ctx.newPage(); return { ctx, page };
};
const last = p => s => p.locator(`.stack.on .screen:last-child ${s}`);

// ---------- recording: list hints → Bench press (last + history) → log sets → never-logged exercise → suggestion → Use
{
  const { ctx, page } = await mk(true); const v = last(page);
  await page.goto(BASE); await page.waitForTimeout(1800);
  await page.click(".tabbar [data-t=log]"); await page.waitForTimeout(1800);
  await v('[data-ex="Bench press"]').first().click(); await page.waitForTimeout(1800);
  await v('.pm[data-k="kg"][data-d="2.5"]').click(); await page.waitForTimeout(500);
  for (let i = 0; i < 2; i++) { await v("#logbtn").click(); await page.waitForTimeout(1400) }
  await v("#rx").click(); await page.waitForTimeout(400);
  await v(".scroll").evaluate(e => e.scrollTo({ top: 1e5, behavior: "smooth" })); await page.waitForTimeout(2200);
  await v(".back").click(); await page.waitForTimeout(800);
  await v("#q").click(); await v("#q").pressSequentially("dumbbell bench", { delay: 90 }); await page.waitForTimeout(600);
  await page.evaluate(() => document.activeElement.blur()); await page.waitForTimeout(300);
  await v('[data-ex="Dumbbell bench press"]').first().click(); await page.waitForTimeout(2200);
  await v("#sugg").click(); await page.waitForTimeout(1500);
  await v("#logbtn").click(); await page.waitForTimeout(1800);
  const vid = page.video(); await ctx.close();
  execSync(`ffmpeg -y -loglevel error -i "${await vid.path()}" -vf "fps=30" -c:v libx264 -pix_fmt yuv420p -crf 26 -preset slow -movflags +faststart "${path.join(OUT, "liftlog-v3-flow.mp4")}"`);
  fs.rmSync(path.join(OUT, "raw"), { recursive: true, force: true });
}

// ---------- screenshots
{
  const { ctx, page } = await mk(false); const v = last(page);
  await page.goto(BASE); await page.waitForTimeout(800);
  await page.click(".tabbar [data-t=log]"); await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(OUT, "1-list-last-weight.png") });
  await v('[data-ex="Bench press"]').first().click(); await page.waitForTimeout(1500);
  await page.screenshot({ path: path.join(OUT, "2-logger-last-and-history.png") });
  await v('.pm[data-k="kg"][data-d="2.5"]').click();
  for (let i = 0; i < 2; i++) { await v("#logbtn").click(); await page.waitForTimeout(300) }
  await v("#rx").click(); await page.waitForTimeout(300);
  await v(".scroll").evaluate(e => e.scrollTop = 330); await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(OUT, "3-logger-after-sets-history.png") });
  await v(".back").click(); await page.waitForTimeout(500);
  await v("#q").fill("dumbbell bench"); await page.waitForTimeout(300); await page.evaluate(() => document.activeElement.blur());
  await v('[data-ex="Dumbbell bench press"]').first().click(); await page.waitForTimeout(1500);
  await page.screenshot({ path: path.join(OUT, "4-suggestion.png") });
  await v(".back").click(); await page.waitForTimeout(500); await v("#q").fill("");
  await page.click(".tabbar [data-t=body]"); await page.waitForTimeout(500);
  await v('.list [data-mus="Mid chest"]').click(); await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(OUT, "5-body-muscle-list.png") });
  await ctx.close();
}
await browser.close(); server.close();
console.log("done", OUT);
