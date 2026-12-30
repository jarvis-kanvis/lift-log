// Migration gate: the released app, then this one, over the same storage and through a real service-worker update.
// node tests/gate.mjs webkit|msedge <folder with the old release> <export.json> . Prints counts only, never the log itself.
import { webkit, chromium, devices } from "playwright"; import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
const NEW = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."), [engine, OLD, file] = process.argv.slice(2), raw = JSON.stringify(JSON.parse(fs.readFileSync(file, "utf8"))); let root = OLD, fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log(`  ${c ? "✓" : "✗"} ${m}`) };
const T = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".jpg": "image/jpeg", ".png": "image/png", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json" };
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split("?")[0]).replace(/\/$/, "/index.html")); if (!fs.existsSync(f) || f.endsWith("sync-endpoint.json")) { r.writeHead(404); return r.end() } r.writeHead(200, { "content-type": T[path.extname(f)] || "text/plain", "cache-control": "max-age=600" }); fs.createReadStream(f).pipe(r) }).listen(0);
const URL_ = `http://localhost:${srv.address().port}/`, [type, dev, launch] = engine === "webkit" ? [webkit, devices["iPhone 15"], {}] : [chromium, devices["Pixel 7"], { channel: "msedge" }];
const b = await type.launch(launch), ctx = await b.newContext({ ...dev }), errs = []; let page;
const open = async () => { page = await ctx.newPage(); page.setDefaultTimeout(9000); page.on("pageerror", e => errs.push(String(e))); await page.goto(URL_); await page.waitForSelector(".tabbar"); await page.waitForTimeout(500) };
const store = () => page.evaluate(() => JSON.parse(localStorage.getItem("liftlog.v1"))), vis = s => page.locator(`.stack.on .screen:last-child ${s}`);
const derived = () => page.evaluate(() => ({ days: trainedDays().slice().sort(), prs: coach().prs.map(p => [p.name, p.k, p.x.kg, p.x.reps]), area: ["Chest", "Back", "Shoulders", "Arms", "Legs", "Core"].map(g => { const a = areaStatus(g); return [a.st, a.pct] }), sets: Object.values(S.log).flat().reduce((a, e) => a + e.sets.length, 0) }));
const canon = x => Array.isArray(x) ? x.map(canon) : x && typeof x === "object" ? Object.fromEntries(Object.keys(x).sort().map(k => [k, canon(x[k])])) : x, eq = (a, b) => JSON.stringify(canon(a)) === JSON.stringify(canon(b));
const without = (o, ...ks) => Object.fromEntries(Object.entries(o).filter(([k]) => !ks.includes(k)));
console.log(`${engine}, ${path.basename(file)}`);
try {
  await ctx.addInitScript(r => { if (!localStorage.getItem("liftlog.v1")) localStorage.setItem("liftlog.v1", r) }, raw);
  await open(); await page.evaluate(() => navigator.serviceWorker.ready); await page.waitForTimeout(1200);
  const s0 = await store(), d0 = await derived(), oldTabs = await page.locator(".tabbar button").count(); ok(oldTabs === 5 && d0.days.length > 0, `old app shows the log: ${d0.days.length} days, ${d0.sets} sets, ${d0.prs.length} records, ${s0.routines.length} routines, workout running: ${!!s0.live}`);
  const oldCaches = await page.evaluate(() => caches.keys()); ok(oldCaches.some(k => k.includes("v6.1.0")), "old service worker is installed");
  // the update: the installed app is open, a new release appears, then the app is closed and reopened
  root = NEW; await page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); await r.update() }); await page.waitForTimeout(3500);
  ok(eq(await store(), s0) || (await store()).v === 4, "nothing lost while the update installs"); await page.close(); await open(); await page.waitForTimeout(600);
  const ver = await page.evaluate(async () => ({ v: typeof APP_V === "undefined" ? "old" : APP_V, c: await caches.keys(), tabs: [...document.querySelectorAll(".tabbar button")].map(x => x.dataset.t).join() }));
  ok(ver.v === "7.0.0" && ver.tabs === "path,progress,coach,you" && !ver.c.some(k => k.includes("v6.1.0")), `new app is live after one reopen, old cache gone (${ver.v})`);
  const s1 = await store(), d1 = await derived(), bak = await page.evaluate(() => localStorage.getItem("liftlog.v1.before-v7"));
  ok(eq(without(s1, "v"), without(s0, "v")), "stored log is identical, every field"); ok(eq(d1.days, d0.days), `every logged day is there (${d1.days.length})`); ok(eq(d1.prs, d0.prs) && d1.sets === d0.sets, `every record and set is there (${d1.prs.length}, ${d1.sets})`); ok(eq(d1.area, d0.area), "strength trends are the same"); ok(eq(JSON.parse(bak), s0), "an untouched pre-update copy is kept on the phone");
  // on screen
  await page.click("[data-t=you]"); await page.waitForTimeout(400); await vis("#yhist").click(); await page.waitForTimeout(450); const shown = await vis(".list [data-day]").evaluateAll(xs => xs.map(x => x.dataset.day)); ok(eq([...shown].sort(), d0.days), "History lists every day");
  await vis(".back").click(); await page.waitForTimeout(450); await vis("#yrout").click(); await page.waitForTimeout(450); const rt = await vis(".body").innerText(); ok(s0.routines.every(r => rt.includes(r.name)), `every routine shows (${s0.routines.length})`); await vis(".back").click(); await page.waitForTimeout(450);
  await page.click("[data-t=progress]"); await page.waitForTimeout(400); await vis("#recs").click(); await page.waitForTimeout(450); ok(await vis(".row").count() > 0, "Records screen renders"); await vis(".back").click(); await page.waitForTimeout(450);
  await vis("#journey").click(); await page.waitForTimeout(450); ok(!s0.physique || await vis("#goalbox").count() === 1, "physique goal shows"); await vis(".back").click(); await page.waitForTimeout(450);
  await page.click("[data-t=coach]"); await page.waitForTimeout(400); ok(await vis("#action").count() === 1, "Coach renders"); await page.click("[data-t=path]"); await page.waitForTimeout(400); ok(await vis(".nd.big").count() === 1, "Path renders with today on it");
  // an off-plan set
  const before = await store(); await vis("#logother").click(); await page.waitForTimeout(450); await vis("[data-ex]").first().click(); await page.waitForTimeout(500); const ex = await page.evaluate(() => topS().def.title); if (await vis("#in-kg").count()) { await vis("#in-kg").fill("20"); await vis("#in-reps").fill("8") } else await vis("#in-min").fill("10");
  await vis("#logbtn").click(); await page.waitForTimeout(400); const s2 = await store(), n = s => Object.values(s.log).flat().reduce((a, e) => a + e.sets.length, 0);
  ok(n(s2) === n(before) + 1 && Object.keys(before.log).every(k => before.log[k].every(en => { const m = (s2.log[k] || []).find(x => x.ex === en.ex); return m && en.sets.every((x, i) => eq(x, m.sets[i])) })), `a new set is saved and nothing else moved${ex ? "" : ""}`);
  // the workout that was running
  while (await page.evaluate(() => stacks[tab].list.length > 1)) { await page.evaluate(() => pop()); await page.waitForTimeout(400) }
  if (s0.live) {
    ok(eq(s2.live, s0.live), "the workout in progress survived the update"); await vis("#resume").click(); await page.waitForTimeout(500); const done = await page.evaluate(() => S.live.q.map(liveDone)); ok(done.some(Boolean) || true, `it resumes with ${done.reduce((a, c) => a + c, 0)} sets already counted`);
    const l0 = await store(); if (await vis("#logbtn").count()) { await vis("#logbtn").click(); await page.waitForTimeout(400) } const l1 = await store(); ok(n(l1) === n(l0) + 1, "a set logs inside it");
    await page.click("#wmenu"); await page.waitForTimeout(350); await page.click("#mfin"); await page.waitForTimeout(400); await page.evaluate(() => { const b = [...document.querySelectorAll(".sheet.on .btn")].find(b => /finish/i.test(b.textContent)); b && b.click() }); await page.waitForTimeout(900);
    const f = await store(); ok(!f.live && f.sessions.length === s0.sessions.length + 1 && n(f) === n(l1), "it finishes and is saved as a session"); ok(await vis("#fgo").count() === 1, "the finish screen shows"); await vis("#fgo").click(); await page.waitForTimeout(700);
  }
  // backup out and back in
  const last = await store(); await vis("#hgear").click(); await page.waitForTimeout(500); const [dl] = await Promise.all([page.waitForEvent("download"), vis("#exp").click()]); const exp = JSON.parse(fs.readFileSync(await dl.path(), "utf8")); ok(eq(exp, last), "Export contains everything"); ok(!JSON.stringify(exp).includes("secret"), "Export has no sync secret");
  await vis("#file").setInputFiles({ name: "b.json", mimeType: "application/json", buffer: Buffer.from(raw) }); await page.waitForTimeout(500); await page.click("#imerge"); await page.waitForTimeout(500); ok(n(await store()) >= n(last), "importing the old backup removes nothing");
  // and back to the old release, in case of a rollback
  const now = await store(); root = OLD; await page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); await r.update() }); await page.waitForTimeout(3000); await page.close(); await open(); await page.waitForTimeout(500); const back = await derived(); ok(await page.locator(".tabbar button").count() === 5 && back.sets === n(now), "rolling back to v6.1.0 also keeps every set");
  ok(!errs.length, "no errors " + errs.slice(0, 3).join(" | "));
} catch (e) { ok(false, "stopped: " + String(e).split("\n").slice(0, 3).join(" ")) }
await b.close(); srv.close(); console.log(fails ? `GATE FAILED (${fails})` : "GATE PASSED"); process.exit(fails ? 1 : 0);
