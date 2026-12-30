// The app shell: the tab bar sits at the true bottom of the screen, also when an installed iPhone app reports a viewport that is too short.
// node tests/shell.mjs            tests only
// SHOTS=shots-gapfix node tests/shell.mjs   also writes screenshots (sample data, simulated insets, light and dark)
import { webkit, devices } from "playwright"; import http from "http"; import fs from "fs"; import path from "path"; import { fileURLToPath } from "url";
import { seedPlan, at } from "./seed-plan.mjs";
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."), SHOTS = process.env.SHOTS; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const T = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".jpg": "image/jpeg", ".png": "image/png", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json" };
const srv = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(q.url.split("?")[0]).replace(/\/$/, "/index.html")); if (f.endsWith("sync-endpoint.json") || !fs.existsSync(f)) { r.writeHead(404); return r.end() } r.writeHead(200, { "content-type": T[path.extname(f)] || "text/plain" }); fs.createReadStream(f).pipe(r) }).listen(0);
let fails = 0, passes = 0; const ok = (c, m) => { c ? passes++ : fails++; console.log(`  ${c ? "✓" : "✗"} ${m}`) };
const W = 393, H = 852, b = await webkit.launch();
// gap: how much shorter than the screen the viewport is. ios: pretend to be the installed app.
async function open(theme, { gap = 0, ios = true, live = true } = {}) {
  const c = await b.newContext({ ...devices["iPhone 15"], viewport: { width: W, height: H - gap }, screen: { width: W, height: H }, serviceWorkers: "block" }), p = await c.newPage(); p.errs = []; p.on("pageerror", e => p.errs.push(e.message));
  await p.clock.install({ time: at(1, 18) });
  await p.addInitScript(([s, t, ios]) => { if (ios) Object.defineProperty(navigator, "standalone", { value: true }); if (!localStorage.getItem("liftlog.v1")) { localStorage.setItem("liftlog.v1", JSON.stringify(s)); localStorage.setItem("liftlog.ui", JSON.stringify({ hintDone: 1, theme: t })) } }, [seedPlan([0]), theme, ios]);
  await p.goto(`http://localhost:${srv.address().port}/?sim=1`); await p.waitForSelector(".tabbar"); await p.clock.runFor(2500); return p;
}
const settle = async p => { await p.clock.runFor(1500); await p.waitForTimeout(450) };
const box = p => p.evaluate(() => { const r = x => { const e = document.querySelector(x); return e && e.getBoundingClientRect() }, s = ".stack.on .screen:last-child "; const t = r(".tabbar"), d = r(s + ".dock"), sc = r(s + ".scroll"); return { top: t.top, bottom: t.bottom, dock: d && d.bottom, scroll: sc.bottom, fixed: getComputedStyle(document.querySelector(".tabbar")).position } });
const near = (a, b) => Math.abs(a - b) <= 1;
async function tour(theme, gap) {
  const p = await open(theme, { gap }), name = `${theme}${gap ? `, viewport ${gap}px short` : ""}`;
  const shot = async n => { await settle(p); if (SHOTS && !gap) await p.screenshot({ path: path.join(SHOTS, `${n}-${theme}.png`) }) };
  for (const t of ["path", "progress", "coach", "you"]) {
    if (t !== "path") await p.locator(`.tabbar [data-t=${t}]`).evaluate(e => e.click());
    await shot(t); const x = await box(p);
    ok(near(x.bottom, H) && x.fixed !== "fixed", `${name}: ${t}: tab bar ends at the screen bottom (${x.bottom})`);
    ok(x.scroll <= x.top + 1 && (x.dock == null || near(x.dock, x.top)), `${name}: ${t}: nothing hidden behind the bar`);
  }
  await p.locator(".tabbar [data-t=path]").evaluate(e => e.click()); await settle(p);
  await p.locator(".stack.on .screen:last-child .nd.today").evaluate(e => e.click()); await shot("workout");
  let x = await box(p); ok(x.top >= H - 1 && near(x.dock, H), `${name}: workout: tab bar slides away, buttons reach the screen bottom (${x.dock})`);
  await p.locator("#wmenu").evaluate(e => e.click()); await shot("workout-sheet");
  const sh = await p.evaluate(() => [document.querySelector(".sheet"), document.querySelector(".scrim")].map(e => e.getBoundingClientRect().bottom)); ok(sh.every(v => near(v, H)), `${name}: sheet and backdrop reach the screen bottom (${sh})`);
  await p.evaluate(() => { closeSheet(); pop() }); await settle(p); x = await box(p); ok(near(x.bottom, H), `${name}: tab bar comes back after the workout`);
  await p.evaluate(() => toast("Saved")); await p.clock.runFor(400); await p.waitForTimeout(400);
  const to = await p.evaluate(() => [document.querySelector(".toast").getBoundingClientRect().bottom, document.querySelector(".stack.on .screen:last-child .dock").getBoundingClientRect().top]); ok(near(to[1] - to[0], 14), `${name}: message sits just above the buttons`);
  ok(!p.errs.length, `${name}: no errors ${p.errs}`); await p.context().close();
}
await Promise.all([tour("light", 0), tour("dark", 0), tour("light", 59)]);
{ // in a browser tab the viewport really is smaller: never push the bar off screen
  const p = await open("light", { gap: 59, ios: false }), x = await box(p); ok(near(x.bottom, H - 59), "browser tab: tab bar ends at the visible bottom"); await p.context().close();
}
{ // the viewport corrects itself later: still flush
  const p = await open("dark", { gap: 59 }); await p.setViewportSize({ width: W, height: H }); await settle(p); const x = await box(p); ok(near(x.bottom, H), "viewport corrected later: still flush");
  const h = await p.evaluate(() => { const o = { standalone: true, sw: 393, sh: 852, iw: 393, ih: 793, sat: 59, sab: 34 }; return [o, { ...o, ih: 852 }, { ...o, sat: 0 }, { ...o, iw: 852, ih: 393 }, { ...o, ih: 500 }, { ...o, standalone: false }].map(shellHeight).join() });
  ok(h === "852,852,0,0,0,0", `height only corrected upright, under the status bar, for a small gap (${h})`); await p.context().close();
}
console.log(`${passes} passed, ${fails} failed`); await b.close(); srv.close(); process.exit(fails ? 1 : 0);
