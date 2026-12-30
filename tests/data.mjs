// The safety net around the log: damaged data, missing data, two tabs, import. node tests/data.mjs webkit|msedge
import { webkit, chromium, devices } from "playwright"; import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url"; import { seedPlan, at } from "./seed-plan.mjs";
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."), wk = process.argv[2] !== "msedge"; let fails = 0, n = 0; const ok = (c, m) => { n++; if (!c) fails++; console.log(`  ${c ? "✓" : "✗"} ${m}`) };
const T = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".jpg": "image/jpeg", ".png": "image/png", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json" };
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split("?")[0]).replace(/\/$/, "/index.html")); if (f.endsWith("sync-endpoint.json") || !fs.existsSync(f)) { r.writeHead(404); return r.end() } r.writeHead(200, { "content-type": T[path.extname(f)] || "text/plain" }); fs.createReadStream(f).pipe(r) }).listen(0);
const b = await (wk ? webkit : chromium).launch(wk ? {} : { channel: "msedge" }), errs = [], good = seedPlan({ 0: 0 }), G = JSON.stringify(good), days = Object.keys(good.log).length;
async function open(store) {
  const c = await b.newContext({ ...devices[wk ? "iPhone 15" : "Pixel 7"], serviceWorkers: "block" }); await c.clock.setFixedTime(at(1)); const go = async () => { const p = await c.newPage(); p.on("pageerror", e => errs.push(String(e))); await p.goto(`http://localhost:${srv.address().port}/`); await p.waitForSelector(".tabbar"); await p.waitForTimeout(600); return p };
  await c.addInitScript(s => { if (!localStorage.getItem("seeded")) { localStorage.setItem("seeded", 1); Object.entries(s).forEach(([k, v]) => localStorage.setItem(k, v)) } }, store); return { p: await go(), go, c };
}
const get = (p, k) => p.evaluate(k => localStorage.getItem(k), k), nd = p => p.evaluate(() => Object.keys(JSON.parse(localStorage.getItem("liftlog.v1")).log).length), add = p => p.evaluate(() => { S.fav.push("Squat"); save() });
const cases = [async () => {
  let x = await open({ "liftlog.v1": G.slice(0, 900), "liftlog.v1.backup": G }); ok(await x.p.evaluate(() => trainedDays().length) === days && /restored/.test(await x.p.locator(".toast").innerText()), "damaged log: the last good copy opens, and it says so");
  await add(x.p); ok(await nd(x.p) === days && await get(x.p, "liftlog.v1.unreadable") === G.slice(0, 900), "saving then keeps every day; the damaged text is set aside"); await x.c.close();
  x = await open({ "liftlog.v1": "{oops" }); ok(/couldn't be read/.test(await x.p.locator(".toast").innerText()) && await get(x.p, "liftlog.v1") === "{oops", "damaged with no copy: opens, says so, doesn't overwrite by itself"); await add(x.p); ok(await get(x.p, "liftlog.v1.unreadable") === "{oops", "and the damaged text survives the next save"); await x.c.close();
}, async () => {
  let x = await open({ "liftlog.v1.backup": G }); ok(await x.p.evaluate(() => trainedDays().length) === days, "log key missing: restored from the copy"); await x.c.close();
  x = await open({ "liftlog.v1": G }); ok(await get(x.p, "liftlog.v1.before-v7") === G && await get(x.p, "liftlog.v1.backup") === G, "first open keeps a byte-for-byte copy from before v7");
  await x.p.evaluate(() => { S.log = {}; save() }); ok(await nd(x.p) === days, "a bug that empties the log in memory can't empty it on the phone");
  const k = await x.p.evaluate(() => { const k = trainedDays()[0]; delete S.log[k]; save(); return k }); ok(await nd(x.p) === days - 1, "removing one day on purpose still works (" + (k ? "ok" : "") + ")"); await x.c.close();
}, async () => {
  const x = await open({ "liftlog.v1": G }), q = await x.go(); await x.p.evaluate(() => openLogger("Bench press")); await x.p.waitForTimeout(500); await x.p.locator(".stack.on .screen:last-child #logbtn").click(); await q.waitForTimeout(500); await add(q);
  ok(await x.p.evaluate(() => { const d = JSON.parse(localStorage.getItem("liftlog.v1")); return (d.log[today()] || []).some(e => e.ex === "Bench press") && d.fav.includes("Squat") }), "open twice: neither window overwrites the other"); await x.c.close();
}, async () => {
  const x = await open({ "liftlog.v1": G }), p = x.p, imp = async (o, name) => { await p.evaluate(f => importBackup(new File([f], "b.json")), typeof o === "string" ? o : JSON.stringify(o)); await p.waitForTimeout(400) };
  await imp("not json"); ok(/isn't a Lift Log backup/.test(await p.locator(".toast").innerText()) && await nd(p) === days, "importing a wrong file changes nothing");
  const other = { log: { "2026-01-05": [{ ex: "Squat", sets: [{ reps: 5, kg: 50 }], t: 1 }] }, custom: [], goals: { sets: 9, groups: 1, cardio: 5 } };
  await imp(other); await p.click("#imerge"); await p.waitForTimeout(400); ok(await nd(p) === days + 1 && (await p.evaluate(() => S.goals.sets)) === 15, "import, add what's missing: one day added, the rest untouched"); await p.click(".toast button"); await p.waitForTimeout(300); ok(await nd(p) === days, "Undo takes it out again");
  await imp(other); await p.click("#irep"); await p.waitForTimeout(400); ok(await nd(p) === 1, "import, replace everything: only when chosen"); await p.click(".toast button"); await p.waitForTimeout(300); ok(await nd(p) === days, "and Undo brings the whole log back"); await x.c.close();
}];
(await Promise.allSettled(cases.map(f => f()))).forEach(r => r.status === "rejected" && ok(false, "crashed: " + String(r.reason).slice(0, 300)));
ok(!errs.length, "no errors " + errs.slice(0, 3)); await b.close(); srv.close(); console.log(`${n - fails} passed, ${fails} failed`); process.exit(fails ? 1 : 0);
