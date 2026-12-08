// Screenshots + screen recording of the main flow (WebKit, iPhone 15, simulated Home Screen app with safe areas).
// Usage: node tests/media.mjs <outdir> [peek]
import { webkit, devices } from "playwright";
import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
import { execSync } from "node:child_process";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.resolve(process.argv[2] || path.join(ROOT, "tests/out")); fs.mkdirSync(OUT, { recursive: true });
const PEEK = process.argv[3] === "peek";
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".webmanifest": "application/manifest+json", ".png": "image/png", ".jpg": "image/jpeg" };
const server = http.createServer((req, res) => { let p = decodeURIComponent(new URL(req.url, "http://x").pathname); if (p.endsWith("/")) p += "index.html"; const f = path.join(ROOT, p); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return } res.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(res) }).listen(0);
const BASE = `http://localhost:${server.address().port}/?sim=1`;
const day = n => { const d = new Date(); d.setDate(d.getDate() - n); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0") };
// demo history (not anyone's real data): a few sessions this week so the week strip and body map look lived-in
const DEMO = { log: {
  [day(1)]: [{ ex: "Squat", sets: [{ reps: 8, kg: 80 }, { reps: 8, kg: 80 }, { reps: 6, kg: 85 }], t: 1 }, { ex: "Romanian deadlift", sets: [{ reps: 10, kg: 60 }, { reps: 10, kg: 60 }], t: 2 }, { ex: "Leg extension", sets: [{ reps: 12, kg: 40 }, { reps: 12, kg: 40 }], t: 3 }, { ex: "Calf raise", sets: [{ reps: 15, kg: 50 }, { reps: 15, kg: 50 }], t: 4 }, { ex: "Cycling", sets: [{ min: 20 }], t: 5 }],
  [day(2)]: [{ ex: "Pull-ups", sets: [{ reps: 8, kg: 0 }, { reps: 7, kg: 0 }, { reps: 6, kg: 0 }], t: 1 }, { ex: "Barbell row", sets: [{ reps: 10, kg: 50 }, { reps: 10, kg: 50 }, { reps: 8, kg: 55 }], t: 2 }, { ex: "Hammer curl", sets: [{ reps: 12, kg: 12 }, { reps: 12, kg: 12 }], t: 3 }, { ex: "Face pull", sets: [{ reps: 15, kg: 20 }, { reps: 15, kg: 20 }], t: 4 }, { ex: "Treadmill", sets: [{ min: 15 }], t: 5 }],
  [day(4)]: [{ ex: "Overhead press", sets: [{ reps: 8, kg: 35 }, { reps: 8, kg: 35 }, { reps: 6, kg: 37.5 }], t: 1 }, { ex: "Lateral raise", sets: [{ reps: 15, kg: 8 }, { reps: 12, kg: 8 }, { reps: 12, kg: 8 }], t: 2 }, { ex: "Tricep pushdown", sets: [{ reps: 12, kg: 25 }, { reps: 12, kg: 25 }], t: 3 }, { ex: "Plank", sets: [{ reps: 1, kg: 0 }], t: 4 }, { ex: "Rowing machine", sets: [{ min: 20 }], t: 5 }],
  [day(5)]: [{ ex: "Bench press", sets: [{ reps: 10, kg: 60 }, { reps: 8, kg: 62.5 }, { reps: 8, kg: 62.5 }], t: 1 }, { ex: "Incline dumbbell press", sets: [{ reps: 10, kg: 22.5 }, { reps: 10, kg: 22.5 }], t: 2 }, { ex: "Russian twist", sets: [{ reps: 20, kg: 5 }], t: 3 }]
}, custom: [], goals: { sets: 12, groups: 3, cardio: 20 }, fav: ["Bench press"] };

const TAPS = () => { // visible touch indicator for the recording
  addEventListener("pointerdown", e => { const d = document.createElement("div"); d.style.cssText = `position:fixed;left:${e.clientX - 22}px;top:${e.clientY - 22}px;width:44px;height:44px;border-radius:50%;background:rgba(255,255,255,.35);border:2px solid rgba(255,255,255,.7);z-index:99999;pointer-events:none;transition:transform .45s ease-out,opacity .45s ease-out`; document.documentElement.appendChild(d); requestAnimationFrame(() => { d.style.transform = "scale(1.6)"; d.style.opacity = "0" }); setTimeout(() => d.remove(), 500) }, true);
};
const browser = await webkit.launch();
const mk = async (video) => {
  // video: WebKit records at CSS-pixel size, so render the 393×852 phone layout at 2× zoom in a 786×1704 viewport
  const ctx = await browser.newContext(video
    ? { ...devices["iPhone 15"], viewport: { width: 786, height: 1704 }, screen: { width: 786, height: 1704 }, deviceScaleFactor: 1, recordVideo: { dir: path.join(OUT, "raw"), size: { width: 786, height: 1704 } } }
    : { ...devices["iPhone 15"], deviceScaleFactor: 3 });
  if (video) await ctx.addInitScript(() => { document.addEventListener("DOMContentLoaded", () => { document.documentElement.style.zoom = "2" }) });
  await ctx.addInitScript(([demo]) => { Object.defineProperty(navigator, "standalone", { get: () => true }); if (!sessionStorage.getItem("s")) { localStorage.setItem("liftlog.v1", JSON.stringify(demo)); sessionStorage.setItem("s", 1) } }, [DEMO]);
  if (video) await ctx.addInitScript(TAPS);
  const page = await ctx.newPage(); return { ctx, page };
};
const last = p => s => p.locator(`.stack.on .screen:last-child ${s}`);

// ---------- screen recording: open → find exercise → log 3 sets → rings fill → body view
if (!PEEK) {
  const { ctx, page } = await mk(true); const v = last(page);
  await page.goto(BASE); await page.waitForTimeout(2200);
  await page.click(".tabbar [data-t=log]"); await page.waitForTimeout(900);
  await v("#q").click(); await page.waitForTimeout(300);
  await v("#q").pressSequentially("incline", { delay: 110 }); await page.waitForTimeout(700);
  await page.evaluate(() => document.activeElement.blur());
  await v('[data-ex="Incline dumbbell press"]').first().click(); await page.waitForTimeout(1600);
  await v('.pm[data-k="kg"][data-d="2.5"]').click(); await page.waitForTimeout(600);
  for (let i = 0; i < 3; i++) { await v("#logbtn").click(); await page.waitForTimeout(i < 2 ? 1700 : 1300) }
  await v(".back").click(); await page.waitForTimeout(800);
  await page.click(".tabbar [data-t=today]"); await page.waitForTimeout(2600);
  await page.click(".tabbar [data-t=body]"); await page.waitForTimeout(1800);
  await v(".scroll").evaluate(e => e.scrollTo({ top: 520, behavior: "smooth" })); await page.waitForTimeout(1500);
  const vid = page.video(); await ctx.close();
  const raw = await vid.path();
  execSync(`ffmpeg -y -loglevel error -i "${raw}" -vf "fps=30" -c:v libx264 -pix_fmt yuv420p -crf 26 -preset slow -movflags +faststart "${path.join(OUT, "liftlog-v2-flow.mp4")}"`);
  fs.rmSync(path.join(OUT, "raw"), { recursive: true, force: true });
}

// ---------- screenshots
{
  const { ctx, page } = await mk(false); const v = last(page);
  await page.goto(BASE); await page.waitForTimeout(800);
  // log today's sets so Today shows filled rings
  await page.click(".tabbar [data-t=log]"); await page.waitForTimeout(400);
  await v('[data-ex="Bench press"]').first().click(); await page.waitForTimeout(1500);
  await v('.pm[data-k="kg"][data-d="2.5"]').click();
  for (let i = 0; i < 3; i++) { await v("#logbtn").click(); await page.waitForTimeout(300) }
  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(OUT, "3-log-sets.png") });
  await v(".back").click(); await page.waitForTimeout(500);
  await v("#q").fill("row"); await page.waitForTimeout(400); await page.evaluate(() => document.activeElement.blur());
  await v('[data-g="Back"]').click(); await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(OUT, "2-exercises.png") });
  await v("#q").fill(""); await v('[data-g="All"]').click();
  await page.click(".tabbar [data-t=log]"); await page.waitForTimeout(300);
  await v("#q").fill("lateral raise"); await page.waitForTimeout(200); await v('[data-ex="Lateral raise"]').first().click(); await page.waitForTimeout(400);
  await v("#logbtn").click(); await v("#logbtn").click(); await page.waitForTimeout(300); await v("#rx").click(); await v(".back").click(); await page.waitForTimeout(400);
  await v("#q").fill("treadmill"); await page.waitForTimeout(200); await v('[data-ex="Treadmill"]').first().click(); await page.waitForTimeout(400); await v("#logbtn").click(); await page.waitForTimeout(300); await v(".back").click(); await page.waitForTimeout(400);
  await v("#q").fill(""); await page.click(".tabbar [data-t=today]"); await page.waitForTimeout(1800);
  await page.screenshot({ path: path.join(OUT, "1-today.png") });
  await page.click(".tabbar [data-t=body]"); await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(OUT, "4-body.png") });
  if (PEEK) {
    await v(".scroll").evaluate(e => e.scrollTop = 700); await page.waitForTimeout(300); await page.screenshot({ path: path.join(OUT, "p-body2.png") });
    await page.click(".tabbar [data-t=history]"); await page.waitForTimeout(600); await page.screenshot({ path: path.join(OUT, "p-hist.png") });
    await v("[data-day]").nth(1).click(); await page.waitForTimeout(600); await page.screenshot({ path: path.join(OUT, "p-day.png") });
    await page.click(".tabbar [data-t=log]"); await page.waitForTimeout(400);
    await v("#q").fill("squat"); await page.waitForTimeout(200); await v('[data-ex="Squat"]').first().click(); await page.waitForTimeout(1200); await v("#how summary").click(); await page.waitForTimeout(700); await page.screenshot({ path: path.join(OUT, "p-how.png") });
    await v(".back").click(); await page.waitForTimeout(400); await v("#eq").click(); await page.waitForTimeout(500); await page.screenshot({ path: path.join(OUT, "p-sheet.png") });
  }
  await ctx.close();
}
if (PEEK) { // Safari tab (not installed): the one-time hint
  const ctx = await browser.newContext({ ...devices["iPhone 15"] }); const page = await ctx.newPage();
  await page.goto(BASE.replace("?sim=1", "")); await page.waitForTimeout(800); await page.screenshot({ path: path.join(OUT, "p-safari.png") }); await ctx.close();
}
await browser.close(); server.close();
console.log("done", OUT);
