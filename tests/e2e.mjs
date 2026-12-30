// End-to-end tests for Lift Log. Usage: node tests/e2e.mjs webkit|msedge|msedge-mobile|msedge-desktop
// webkit = Playwright WebKit with the iPhone 15 profile; msedge = Microsoft Edge (Pixel 7 profile, then desktop).
import { webkit, chromium, devices } from "playwright";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const engine = process.argv[2] || "webkit";
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".webmanifest": "application/manifest+json", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml" };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (p.endsWith("/")) p += "index.html";
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || (f.endsWith("sync-endpoint.json") || !fs.existsSync(f)) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return }
  res.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream", "cache-control": "no-cache" });
  fs.createReadStream(f).pipe(res);
}).listen(0);
const BASE = `http://localhost:${server.address().port}/`;

let fails = 0, passes = 0;
const ok = (cond, msg) => { if (cond) { passes++; console.log("  ✓ " + msg) } else { fails++; console.log("  ✗ " + msg) } };

// v1 data exactly as the old app stored it
const day = n => { const d = new Date(); d.setDate(d.getDate() - n); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0") };
const V1 = {
  log: {
    [day(1)]: [{ ex: "Bench press", sets: [{ reps: 10, kg: 60 }, { reps: 8, kg: 62.5 }], t: 1 }, { ex: "Treadmill", sets: [{ min: 15 }], t: 2 }, { ex: "My crunch", sets: [{ reps: 20, kg: 0 }], t: 3 }],
    [day(9)]: [{ ex: "Squat", sets: [{ reps: 5, kg: 100 }], t: 4 }, { ex: "Bent Over Two-Arm Long Bar Row", sets: [{ reps: 10, kg: 40 }], t: 5 }]
  },
  custom: [["My crunch", ["Abs"]]],
  fav: ["Alternating Kettlebell Row"],
  goals: { sets: 12, groups: 3, cardio: 20 }
};

const NAV = { grow: ["progress"], progress: ["progress"], coach: ["coach"], you: ["you"], today: ["path"], path: ["path"], log: ["you", "#ylib"], body: ["progress", "#seebody"], history: ["you", "#yhist"], routines: ["you", "#yrout"], week: ["you", "#yweek"], settings: ["path", "#hgear"], charts: ["progress", "#charts"], journey: ["progress", "#journey"], measure: ["progress", "#measure"], day: ["you", "#goals"], sync: ["coach", "#syncb"] };
const goTo = async (page, t) => { const [tb, id] = NAV[t]; await page.evaluate(() => Object.keys(stacks).forEach(popToRoot)); await page.click(`.tabbar [data-t=${tb}]`); await page.waitForTimeout(350); if (id) { await page.locator(`.stack.on .screen:last-child ${id}`).click(); await page.waitForTimeout(450) } }; // where each v6 screen lives now

async function run(browserType, ctxOpts, label, launchOpts = {}) {
  console.log(`\n${label}`);
  const browser = await browserType.launch(launchOpts);
  const ctx = await browser.newContext({ ...ctxOpts }); ctx.setDefaultTimeout(8000);
  const errors = [];
  const page = await ctx.newPage();
  const watch = p => { p.on("console", m => { if (m.type() === "error") errors.push(m.text() + " @" + (m.location().url || "").slice(-60)) }); p.on("pageerror", e => errors.push(String(e))) };
  watch(page);
  await page.addInitScript(v1 => { if (!sessionStorage.getItem("seeded")) { localStorage.setItem("liftlog.v1", JSON.stringify(v1)); sessionStorage.setItem("seeded", "1") } }, V1);
  await page.goto(BASE);
  await page.waitForSelector(".tabbar");
  const go = t => goTo(page, t);
  ok(await page.locator(".tabbar button.on").getAttribute("data-t") === "path" && await page.locator(".stack.on .nd.big").count() === 1 && await page.locator(".tabbar button").allInnerTexts().then(x => x.join()) === "Path,Progress,Coach,You", "opens on the Path, with Path, Progress, Coach and You");
  const st = () => page.evaluate(() => JSON.parse(localStorage.getItem("liftlog.v1")));
  const vis = s => page.locator(`.stack.on .screen:last-child ${s}`);

  // ---- PWA manifest & head
  const man = await page.evaluate(async () => { const l = document.querySelector('link[rel=manifest]'); const r = await fetch(l.href); return { ok: r.ok, ct: r.headers.get("content-type"), j: await r.json() } });
  ok(man.ok && man.j.display === "standalone" && man.j.start_url === "./" && man.j.icons.some(i => i.sizes === "512x512") && man.j.icons.some(i => i.purpose === "maskable"), "manifest: standalone, start_url, 192/512/maskable icons");
  const icons = await page.evaluate(async () => Promise.all(["icons/icon-192.png", "icons/icon-512.png", "icons/icon-maskable-512.png", document.querySelector('link[rel=apple-touch-icon]').getAttribute("href")].map(async u => (await fetch(u)).ok)));
  ok(icons.every(Boolean), "all icons and apple-touch-icon load");
  ok(await page.evaluate(() => !!document.querySelector('meta[name=apple-mobile-web-app-capable][content=yes]') && /viewport-fit=cover/.test(document.querySelector('meta[name=viewport]').content)), "iOS standalone meta + viewport-fit=cover");

  // ---- v1 data still works (migration is additive)
  let s = await st();
  ok(s.log[day(1)].length === 3 && s.log[day(1)][0].ex === "Bench press" && s.custom[0][0] === "My crunch", "v1 log and custom exercises kept as-is");
  ok(s.log[day(9)][1].ex === "Bent over two-arm long bar row" && s.fav[0] === "Alternating kettlebell row", "v2.0 title-case names renamed to sentence case in log and favourites");
  ok(await page.evaluate(() => CAT_ALL.filter(e => !e.custom && !e.pop && /\s[A-Z][a-z]/.test(e.name.replace(/\b(Arnold|Zottman|Romanian|Russian|Turkish|Bulgarian|Smith|Jefferson|Bradford|Rocky|Cuban|Saxon|Pallof|Atlas|Gironda|Zercher|Hindu|Spider|Yates|Scott|Anderson|Svend)\b/g, ""))).length) === 0, "exercise names in sentence case (acronyms and proper names kept)");
  const tbBg = await page.evaluate(() => getComputedStyle(document.querySelector(".tabbar")).backgroundColor);
  ok(tbBg === "rgb(26, 33, 42)" || tbBg === "rgb(255, 255, 255)", "tab bar is opaque (" + tbBg + ")");
  await go("week"); ok(await vis(".pd").count() >= 7, "the week shows 7 days");
  await go("history");
  await page.waitForTimeout(350);
  ok(await vis(".list [data-day]").count() === 2, "history lists both v1 training days");
  await vis(`.list [data-day="${day(1)}"]`).click();
  await page.waitForTimeout(450);
  const dayText = await vis(".body").innerText();
  ok(/Bench press/.test(dayText) && /62\.5 kg × 8/.test(dayText) && /15 min/.test(dayText) && /My crunch/.test(dayText), "day detail shows v1 sets, cardio and custom exercise");
  const navDay = await page.evaluate(() => { const scr = document.querySelector(".stack.on .screen:last-child"), sc = scr.querySelector(".scroll"); sc.scrollTop = 1e6; const nav = scr.querySelector(".nav"); return getComputedStyle(nav).backgroundColor });
  ok(!/rgba\(.*,\s*0?\.\d+\)$/.test(navDay), "day screen nav opaque");
  await vis(".back").click(); await page.waitForTimeout(400);

  // ---- body view from v1 data
  await go("body");
  await vis('[data-bm="recent"]').click(); await page.waitForTimeout(150);
  const bodyTxt = await vis(".body").innerText();
  ok(/muscles trained in the last 7 days/.test(bodyTxt), "body view renders");
  ok(await vis('svg [data-m="Mid chest"].k2').count() >= 1, "Mid chest lit on the figure from yesterday's bench press");
  ok(await vis('svg [data-m="Quads"].k0').count() >= 1, "Quads grey (squat was 9 days ago)");
  await vis('[data-mus="Rear delts"]').click(); await page.waitForTimeout(450);
  ok(await vis("[data-ex]").count() > 5, "tapping a muscle lists exercises for it");
  await vis(".back").click(); await page.waitForTimeout(400);
  await vis('.list [data-mus="Mid chest"]').click(); await page.waitForTimeout(450);
  const midHint = await vis('[data-ex="Bench press"] .lw').first().innerText().catch(() => "");
  ok(/62\.5 kg\s*1d/.test(midHint), `body → Mid chest list shows last weight on Bench press ("${midHint.replace(/\n/g, " ")}")`);
  await vis(".back").click(); await page.waitForTimeout(400);

  // ---- search & filters
  await go("log");
  const total = await page.evaluate(() => CAT_ALL.length);
  ok(total >= 870, `catalogue has ${total} exercises (free-exercise-db + extras)`);
  const recent = await vis("#res .list").first().locator("[data-ex]").evaluateAll(els => els.map(e => e.dataset.ex));
  ok(recent[0] === "My crunch" && recent.includes("Bench press") && recent.includes("Treadmill"), "Recent section lists last-logged exercises first");
  const t0 = Date.now();
  await vis("#q").fill("lat pull");
  const firstHit = await vis("#res [data-ex]").first().getAttribute("data-ex");
  ok(/lat pulldown/i.test(firstHit), `search "lat pull" → ${firstHit} (${Date.now() - t0} ms)`);
  await vis("#q").fill("db curl");
  ok(/curl/i.test(await vis("#res [data-ex]").first().getAttribute("data-ex")) && /Dumbbell/.test(await vis("#res .row .meta").first().innerText()), "synonym search: db curl → dumbbell curls");
  await vis("#q").fill("");
  await vis('[data-g="Legs"]').click(); await page.waitForTimeout(150);
  const legMeta = await vis("#res .row .meta").allInnerTexts();
  ok(legMeta.length > 20 && legMeta.every(t => /Quads|Hamstrings|Glutes|Calves|Adductors|Abductors/.test(t)), "Legs filter shows only leg exercises");
  await vis("#eq").click(); await page.waitForTimeout(350);
  await page.click('.sheet [data-e="Dumbbell"]'); await page.waitForTimeout(350);
  const dbMeta = await vis("#res .row .meta").allInnerTexts();
  ok(dbMeta.length > 3 && dbMeta.every(t => /Dumbbell/.test(t)), "Equipment = Dumbbell narrows to dumbbell leg exercises");
  await vis("#eq").click(); await page.waitForTimeout(350); await page.click('.sheet [data-e="Any"]'); await page.waitForTimeout(350);
  await vis('[data-g="Cardio"]').click(); await page.waitForTimeout(150);
  ok((await vis("#res .row .meta").allInnerTexts()).every(t => t === "Cardio"), "Cardio filter");
  await vis('[data-g="All"]').click(); await page.waitForTimeout(150);
  await vis("#q").fill("zzqx sled thing");
  ok(await vis("#addc").count() === 1, "no match → offers to create the exercise");
  await vis("#q").fill("");

  // ---- v3: last weight in list rows (only for exercises with history)
  const rowHint = n => vis(`#res [data-ex="${n}"] .lw`).first().innerText().catch(() => "");
  ok(/62\.5 kg\s*1d/.test(await rowHint("Bench press")), "list row: Bench press shows \"62.5 kg · 1d\"");
  ok(/100 kg\s*9d/.test(await vis('#res [data-ex="Squat"] .lw').first().innerText().catch(() => "")) || !(await vis('#res [data-ex="Squat"]').count()), "list row: Squat shows 100 kg · 9d where listed");
  ok(/20 reps/.test(await rowHint("My crunch")) && /15 min/.test(await rowHint("Treadmill")), "list row: bodyweight shows reps, cardio shows minutes");
  const neverLogged = await page.evaluate(() => [...document.querySelectorAll('.stack.on .screen:last-child #res [data-ex]')].filter(b => !lastIdx().has(b.dataset.ex)).slice(0, 20).map(b => !!b.querySelector(".lw")));
  ok(neverLogged.length > 5 && neverLogged.every(x => !x), "never-logged exercises have no hint");
  await vis("#q").fill("bench press"); await page.waitForTimeout(150);
  ok(/62\.5 kg/.test(await rowHint("Bench press")), "search results keep the hint");
  await vis("#q").fill("");

  // ---- logging flow: tap exercise, tap Log (2 taps per set)
  await vis('[data-ex="Bench press"]').first().click(); await page.waitForTimeout(450);
  ok(await page.evaluate(() => document.body.classList.contains("notabs")), "logger hides the tab bar (focused screen)");
  ok(await vis("#in-kg").inputValue() === "60" && await vis("#in-reps").inputValue() === "10", "weight and reps prefilled from last time (set 1 of last session)");
  ok(await vis("#in-kg").getAttribute("inputmode") === "decimal" && await vis("#in-reps").getAttribute("inputmode") === "numeric", "number keypads (decimal / numeric)");
  await vis('.pm[data-k="kg"][data-d="2.5"]').click(); await vis('.pm[data-k="kg"][data-d="2.5"]').click();
  ok(await vis("#in-kg").inputValue() === "65", "+ stepper adds 2.5 kg");
  await vis('.pm[data-k="reps"][data-d="-1"]').click(); await vis('.pm[data-k="reps"][data-d="-1"]').click();
  ok(await vis("#in-reps").inputValue() === "8", "− stepper removes a rep");
  for (let i = 0; i < 3; i++) { await vis("#logbtn").click(); await page.waitForTimeout(250) }
  s = await st();
  const en = s.log[day(0)].find(e => e.ex === "Bench press");
  ok(en && en.sets.length === 3 && en.sets.every(x => x.kg === 65 && x.reps === 8) && typeof en.t === "number", "3 sets saved in the v1 shape {ex, sets:[{reps,kg}], t}");
  ok(await vis(".setlist .row").count() === 3 && /Log set 4/.test(await vis("#logbtn").innerText()), "set list and button update");
  ok(await vis("#rest").count() === 1 && /\d:\d\d/.test(await vis("#rtm").innerText()), "rest timer shows after a set");
  ok(await vis(".pr").count() >= 1, "new best (65 kg > 62.5 kg) is marked");
  const lastTxt = await vis("#last").innerText().catch(() => "");
  ok(/Last/i.test(lastTxt) && /62\.5 kg × 8/.test(lastTxt) && /yesterday/.test(lastTxt), `last session stays visible after logging today ("${lastTxt.replace(/\n/g, " ")}")`);
  const histTxt = await vis("#hist").innerText().catch(() => "");
  ok(/History/.test(histTxt) && /Yesterday/.test(histTxt) && /2 sets · 1,100 kg/.test(histTxt) && /Best\s*65 kg × 8/i.test(histTxt), "history: past sessions with top set and volume, plus best");
  // nothing covered by the dock
  const cover = await page.evaluate(() => { const scr = document.querySelector(".stack.on .screen:last-child"), sc = scr.querySelector(".scroll"); sc.scrollTop = 1e6; const last = scr.querySelector(".setlist .row:last-child").getBoundingClientRect(), dock = scr.querySelector(".dock").getBoundingClientRect(); return { last: last.bottom, dock: dock.top } });
  ok(cover.last <= cover.dock + 1, `last set (${Math.round(cover.last)}) sits above the dock (${Math.round(cover.dock)})`);
  // nav bar is opaque and pinned: nothing shows above or through it when scrolled
  await page.evaluate(() => { document.querySelector(".stack.on .screen:last-child .scroll").scrollTop = 1e6 }); await page.waitForTimeout(150);
  const navChk = await page.evaluate(() => { const scr = document.querySelector(".stack.on .screen:last-child"); const nav = scr.querySelector(".nav"), r = nav.getBoundingClientRect(); const bg = getComputedStyle(nav).backgroundColor; const hits = [2, r.height / 2, r.height - 2].map(y => nav.contains(document.elementFromPoint(r.width / 2, y)) || document.elementFromPoint(r.width / 2, y) === nav); const scrolled = scr.querySelector(".scroll").scrollTop > 28; return { top: r.top, solid: !scrolled || nav.classList.contains("solid"), opaque: !/rgba\(.*,\s*0?\.\d+\)$/.test(bg), hits } });
  ok(navChk.top === 0 && navChk.solid && navChk.opaque && navChk.hits.every(Boolean), `logger nav pinned at top and opaque when scrolled ${JSON.stringify(navChk)}`);
  // delete + undo
  await vis('.setlist [data-i="2"]').click(); await page.waitForTimeout(350);
  await page.click("#delit"); await page.waitForTimeout(350);
  ok((await st()).log[day(0)].find(e => e.ex === "Bench press").sets.length === 2, "delete a set");
  await page.click(".toast button"); await page.waitForTimeout(200);
  ok((await st()).log[day(0)].find(e => e.ex === "Bench press").sets.length === 3, "undo restores it");
  await vis("#rx").click();
  // favourite
  await vis("#fav").click(); await page.waitForTimeout(100);
  ok((await st()).fav.includes("Bench press"), "favourite saved");
  await vis(".back").click(); await page.waitForTimeout(450);
  ok(!(await page.evaluate(() => document.body.classList.contains("notabs"))), "tab bar back after leaving the logger");

  // ---- cardio
  await vis("#q").fill("treadmill");
  await vis('#res [data-ex="Treadmill"]').click(); await page.waitForTimeout(450);
  ok(await vis("#in-min").inputValue() === "15", "cardio prefilled with last minutes");
  await vis('.pm[data-k="min"][data-d="5"]').click();
  await vis("#logbtn").click(); await page.waitForTimeout(250);
  ok((await st()).log[day(0)].find(e => e.ex === "Treadmill").sets[0].min === 20, "cardio saved as {min:20}");
  await vis(".back").click(); await page.waitForTimeout(400);
  await vis("#q").fill("");

  // ---- v3: suggestion for a never-logged exercise that shares a muscle with logged ones
  await vis("#q").fill("dumbbell bench press");
  await vis('#res [data-ex="Dumbbell bench press"]').first().click(); await page.waitForTimeout(450);
  ok(await vis("#last").count() === 0, "never-logged: no fake \"last\" line");
  const sg = await page.evaluate(() => { const x = suggestFor(exOf("Dumbbell bench press")); return x && { kg: x.kg, reps: x.reps, from: x.from.name, top: +x.top.kg } });
  const sgTxt = await vis("#sugg").innerText().catch(() => "");
  ok(sg && sg.from === "Bench press" && sg.kg % 2.5 === 0 && sg.kg <= sg.top * 0.4 && sg.kg >= sg.top * 0.4 * 0.5 - 2.5, `suggestion is conservative: ${JSON.stringify(sg)} (≤ ${sg && sg.top * .4} kg per dumbbell)`);
  ok(sg && new RegExp(`Suggested ~${sg.kg} kg × ${sg.reps}`).test(sgTxt) && /Estimate from your Bench press/.test(sgTxt), `suggestion explains its basis ("${sgTxt.replace(/\n/g, " ")}")`);
  ok(await vis("#in-kg").inputValue() === "20", "suggestion is not silently prefilled (default stays until tapped)");
  await vis("#sugg").click(); await page.waitForTimeout(150);
  ok(sg && await vis("#in-kg").inputValue() === String(sg.kg) && await vis("#in-reps").inputValue() === String(sg.reps), "tap fills the suggested weight and reps");
  await vis(".back").click(); await page.waitForTimeout(400);
  await vis("#q").fill("leg curl");
  await vis('#res [data-ex="Leg curl"]').first().click(); await page.waitForTimeout(450);
  ok(await vis("#sugg").count() === 0 && /First time\. Start light and adjust\./.test(await vis("#first").innerText().catch(() => "")), "no related history → \"First time. Start light and adjust.\"");
  await vis(".back").click(); await page.waitForTimeout(400);
  await vis("#q").fill("");
  // safety: every suggestion across the whole library stays inside the band of the lift it came from
  const band = await page.evaluate(() => {
    const save = S.log; S.log = { "2020-01-01": [] }; const bad = []; let n = 0;
    const src = [["Bench press", 80, 8], ["Barbell row", 60, 8], ["Squat", 100, 5], ["Deadlift", 140, 5], ["Leg press", 200, 10], ["Bicep curl", 30, 10], ["Lateral raise", 10, 15], ["Overhead press", 45, 8], ["Dumbbell bench press", 30, 10], ["Leg extension", 50, 12]];
    src.forEach(([name, kg, reps]) => {
      S.log = { [dkey()]: [{ ex: name, sets: [{ kg, reps }] }] }; LAST = null;
      const c = exOf(name);
      CAT_ALL.forEach(t => { const x = suggestFor(t); if (!x) return; n++;
        const conv = EQF[t.eq] / EQF[c.eq], hi = kg * conv / (pattern(c) === "legpress" && pattern(t) !== "legpress" ? 1.8 : 1);
        if (x.kg % 2.5 || x.kg < 2.5 || x.kg > hi + 1e-9 || x.kg < hi * (pattern(t) === pattern(c) ? .5 : .25) - 2.5) bad.push(`${name} ${kg} → ${t.name} ${x.kg}`) });
    });
    S.log = save; LAST = null; return { n, bad };
  });
  ok(band.n > 200 && band.bad.length === 0, `${band.n} suggestions checked: all on 2.5 kg steps, never above the related lift (converted), never below half of it for the same movement (a quarter across movements, e.g. fly from bench) ${band.bad.slice(0, 3).join("; ")}`);

  // ---- rings on Today
  await go("today");
  await go("you"); await page.waitForTimeout(900); const legend = await vis(".legend").innerText();
  ok(/3\s*\/12/.test(legend.replace(/\n/g, " ")) && /20\s*\/20 min/.test(legend.replace(/\n/g, " ")), "You, today's rings: 3/12 sets, 20/20 min cardio");
  const ringOff = await page.evaluate(() => +document.querySelector('.stack.on [data-ring=today] .ring-fg[data-k=cardio]').getAttribute("stroke-dashoffset"));
  ok(ringOff < 0.5, "cardio ring closed");
  await vis("#goals").click(); await page.waitForTimeout(450); ok(await vis("[data-ex]").count() === 2, "today's workout lists both exercises");

  // ---- layout: tap targets & nothing under the tab bar
  for (const t of Object.keys(NAV)) {
    await go(t);
    const r = await page.evaluate(() => {
      const scr = document.querySelector(".stack.on .screen:last-child"), sc = scr.querySelector(".scroll");
      const small = [...scr.querySelectorAll("button")].filter(b => { const r = b.getBoundingClientRect(); if (!r.width) return false; const ext = b.classList.contains("chip") ? 8 : 0; return r.height + ext < 44 || r.width < 44 }).map(b => b.className + ":" + b.textContent.trim().slice(0, 20));
      sc.scrollTop = 1e6;
      const kids = [...scr.querySelectorAll(".body > *")].filter(x => x.getBoundingClientRect().height);
      const lastB = kids[kids.length - 1].getBoundingClientRect().bottom, dk = scr.querySelector(".dock"), tb = Math.min(document.querySelector(".tabbar").getBoundingClientRect().top, dk ? dk.getBoundingClientRect().top : 1e6);
      sc.scrollTop = 0;
      return { small, lastB, tb };
    });
    ok(!r.small.length, `${t}: every button ≥ 44 pt ${r.small.length ? JSON.stringify(r.small.slice(0, 4)) : ""}`);
    ok(r.lastB <= r.tb + 1, `${t}: content ends above the tab bar when scrolled to the bottom`);
  }

  // ---- routines
  await go("routines");
  ok(await vis("#rnew").count() === 1 && await vis("[data-start]").count() === 0, "Routines screen: empty state");
  await vis("#rnew").click(); await page.waitForTimeout(350);
  await page.fill("#rname", "push day"); await page.click("#rsave"); await page.waitForTimeout(800);
  ok(await vis("#pq").count() === 1, "new routine opens the exercise picker");
  for (const n of ["Bench press", "Overhead press", "Lateral raise", "Tricep pushdown"]) {
    await vis("#pq").fill(n.toLowerCase()); await page.waitForTimeout(120);
    await vis(`#pres [data-ex="${n}"]`).first().click(); await page.waitForTimeout(120);
  }
  ok(await vis("#pres .added").count() >= 1 && /4 added/.test(await vis("#pres .count").innerText()), "picker marks added exercises");
  await vis(".back").click(); await page.waitForTimeout(450);
  s = await st();
  ok(s.v === 4 && s.routines.length === 1 && s.routines[0].name === "Push day" && s.routines[0].items.map(i => i.ex).join() === "Bench press,Overhead press,Lateral raise,Tricep pushdown" && s.routines[0].items[0].sets === 3, "routine saved: name in sentence case, 4 exercises in order, 3 sets default target");
  ok(await vis(".irow").count() === 4 && /3 × 10/.test(await vis(".irow .meta").first().innerText()), "routine screen lists exercises with targets");
  // targets, move, superset via the item sheet
  await vis('[data-item="0"]').click(); await page.waitForTimeout(350);
  await page.click('.sheet .pm[data-k="kg"][data-d="2.5"]'); for (let i = 0; i < 3; i++) await page.click('.sheet .pm[data-k="reps"][data-d="-1"]');
  await page.click("#isave"); await page.waitForTimeout(350);
  ok((await st()).routines[0].items[0].kg === 2.5 && (await st()).routines[0].items[0].reps === 7, "target weight and reps saved");
  await vis('[data-item="1"]').click(); await page.waitForTimeout(350); await page.click("#iup"); await page.waitForTimeout(350);
  ok((await st()).routines[0].items[0].ex === "Overhead press", "Move up reorders");
  await vis('[data-item="2"]').click(); await page.waitForTimeout(350); await page.click("#iss"); await page.waitForTimeout(350);
  ok((await st()).routines[0].items[2].ss === 1 && await vis(".irow.ss").count() === 2 && /A1/.test(await vis(".irow.ss").first().innerText()), "superset links Lateral raise + Tricep pushdown (A1/A2)");
  // drag to reorder: Bench press (row 1) dragged above Overhead press (row 0)
  const g = await vis('.irow[data-i="1"] .grip').boundingBox(), rh = (await vis('.irow[data-i="0"]').boundingBox()).height;
  await page.mouse.move(g.x + g.width / 2, g.y + g.height / 2); await page.mouse.down(); await page.mouse.move(g.x + g.width / 2, g.y + g.height / 2 - rh / 2, { steps: 4 }); await page.mouse.move(g.x + g.width / 2, g.y + g.height / 2 - rh, { steps: 4 }); await page.mouse.up(); await page.waitForTimeout(300);
  ok((await st()).routines[0].items.map(i => i.ex).slice(0, 2).join() === "Bench press,Overhead press", "drag ≡ reorders exercises");
  // duplicate + delete with undo
  await vis(".nav .act").click(); await page.waitForTimeout(350); await page.click("#rdup"); await page.waitForTimeout(900);
  ok((await st()).routines.length === 2 && (await st()).routines[1].name === "Push day copy", "duplicate");
  await vis(".nav .act").click(); await page.waitForTimeout(350); await page.click("#rdel"); await page.waitForTimeout(500);
  ok((await st()).routines.length === 1, "delete");
  await page.click(".toast button"); await page.waitForTimeout(200);
  ok((await st()).routines.length === 2, "undo delete");
  await go("routines");
  ok(await vis(".rrow[data-rid]").count() === 2, "back on Routines: both listed");
  await vis(".rrow").nth(1).locator(".rmain").click(); await page.waitForTimeout(450);
  await vis(".nav .act").click(); await page.waitForTimeout(350); await page.click("#rdel"); await page.waitForTimeout(600);

  // ---- live workout from the routine
  await vis('[data-start]').first().click(); await page.waitForTimeout(600);
  ok(await page.evaluate(() => document.body.classList.contains("notabs")) && await vis(".segs [data-q]").count() === 4 && await vis("h1").first().innerText() === "Bench press", "Start routine: one exercise per screen, 4 in the bar on top, Bench press first");
  ok(await vis("#in-kg").inputValue() === "2.5" && await vis("#in-reps").inputValue() === "7", "first set prefilled from the routine target");
  await vis("#wmenu").click(); await page.waitForTimeout(350); const c1 = await page.locator(".sheet .clock").innerText(); await page.waitForTimeout(2100); const c2 = await page.locator(".sheet .clock").innerText();
  ok(/^0:0\d$/.test(c1) && c1 !== c2, `clock runs (${c1} → ${c2})`);
  await page.click("#mwu"); await page.waitForTimeout(400); ok(/Log warm-up/.test(await vis("#logbtn").innerText()), "warm-up from the menu");
  await vis("#in-kg").fill("100"); await vis("#logbtn").click(); await page.waitForTimeout(350);
  await vis("#in-kg").fill("60"); ok(/Log set 1/.test(await vis("#logbtn").innerText()), "a warm-up doesn't use up a set");
  ok(await vis("#rest").count() === 1, "rest timer after a warm-up");
  for (let i = 0; i < 3; i++) { await vis("#logbtn").click(); await page.waitForTimeout(300) }
  s = await st();
  const be = s.log[day(0)].find(e => e.ex === "Bench press");
  ok(be.sets.filter(x => x.w).length === 1 && be.sets.find(x => x.w).kg === 100 && be.sets.length === 7, "warm-up stored as {w:1} in the same log entry");
  ok(await page.evaluate(() => bestKg("Bench press")) === 65, "warm-ups don't count toward bests (100 kg warm-up ignored)");
  // tap a set to fix it
  if (await vis("h1").first().innerText() !== "Bench press") { await vis('[data-q="0"]').click(); await page.waitForTimeout(400) }
  ok(await vis(".sets .wu").count() === 1 && await vis(".sets [data-set]").count() === 4, "each logged set is a chip, warm-up marked");
  await vis('[data-set="3"]').click(); await page.waitForTimeout(150); await vis("#in-reps").fill("5"); await vis("#saveset").click(); await page.waitForTimeout(300);
  ok((await st()).log[day(0)].find(e => e.ex === "Bench press").sets[6].reps === 5, "tap a set to fix it");
  await vis('[data-set="3"]').click(); await page.waitForTimeout(150); await vis("#delset").click(); await page.waitForTimeout(300); ok((await st()).log[day(0)].find(e => e.ex === "Bench press").sets.length === 6, "or delete it");
  await page.click(".toast button"); await page.waitForTimeout(300); ok((await st()).log[day(0)].find(e => e.ex === "Bench press").sets.length === 7, "with undo");
  ok(/Next:/.test(await vis("#wnext").innerText()) && /Overhead press/.test(await vis("#wnext").innerText()), "target met → Next: Overhead press");
  await vis("#wnext").click(); await page.waitForTimeout(400);
  ok(await vis("h1").first().innerText() === "Overhead press" && await vis("#rest").count() === 1, "next exercise; rest timer carries over");
  // superset alternates
  await vis('.segs [data-q="2"]').click(); await page.waitForTimeout(400);
  await vis("#rx").click().catch(() => { }); await page.waitForTimeout(150);
  await vis("#logbtn").click(); await page.waitForTimeout(450);
  ok(/Tricep pushdown/.test(await vis("h1").first().innerText()) && await vis("#rest").count() === 0, "superset: after Lateral raise → Tricep pushdown, no rest between");
  await vis("#logbtn").click(); await page.waitForTimeout(450);
  ok(/Lateral raise/.test(await vis("h1").first().innerText()) && await vis("#rest").count() === 1, "superset: back to Lateral raise with the rest timer");
  // leave and resume
  await vis("#wmin").click(); await page.waitForTimeout(450); await go("path");
  ok(await vis("#resume .clock").count() === 1 && /Push day/.test(await vis("#resume").innerText()), "Path shows the workout in progress with its clock");
  await vis("#resume").click(); await page.waitForTimeout(450);
  ok(await vis(".segs [data-q]").count() === 4, "resume returns to the workout");
  await page.waitForTimeout(700);
  await vis("#wend").click(); await page.waitForTimeout(350);
  ok(/Finish workout/.test(await page.locator(".sheet h3").innerText()) && /3\s*Exercises/.test(await page.locator(".finsum").innerText()), "finish sheet: time, 3 exercises");
  await page.click("#wfin"); await page.waitForTimeout(1100);
  s = await st();
  const ses = s.sessions[0];
  ok(!s.live && s.sessions.length === 1 && ses.name === "Push day" && ses.dur >= 2 && ses.ex.includes("Bench press") && !ses.ex.includes("Overhead press") && ses.sets === 5, `session saved with duration ${JSON.stringify(ses && { dur: ses.dur, sets: ses.sets, ex: ses.ex })}`);
  ok(/Push day, done/.test(await vis("h1").innerText()) && await vis(".tiles b").count() === 3 && await vis("#xpup").innerText() === "+0", "finish screen; a workout off the plan earns no XP");
  await vis("#fgo").click(); await page.waitForTimeout(700);
  ok(!(await page.evaluate(() => document.body.classList.contains("notabs"))) && await vis(".nd.big").count() === 1, "Continue goes back to the path");
  await go("history");
  ok(/Push day/.test(await vis(`.list [data-day="${day(0)}"]`).innerText()), "history row names the workout");
  await vis(`.list [data-day="${day(0)}"]`).click(); await page.waitForTimeout(450); ok(/Push day/.test(await vis(".sesline").innerText()) && /\d+ (s|min)/.test(await vis(".sesline").innerText()), "day screen shows the workout with its duration");

  // ---- save today's workout as a routine; empty workout survives a reload; discard
  await go("routines");
  await vis("#rtoday").click(); await page.waitForTimeout(350); await page.fill("#rname", "Today copy"); await page.click("#rsave"); await page.waitForTimeout(600);
  s = await st();
  const tc = s.routines.find(r => r.name === "Today copy");
  ok(tc && tc.items.length === s.log[day(0)].length && tc.items.find(i => i.ex === "Bench press").sets === 6 && tc.items.find(i => i.ex === "Treadmill").min === 20, "Save as routine copies today's exercises with sets/top weight (warm-ups not counted)");
  await go("routines"); await vis("#wempty").click(); await page.waitForTimeout(900);
  await vis("#pq").fill("squat"); await vis('#pres [data-ex="Squat"]').first().click(); await page.waitForTimeout(150);
  await vis(".back").click(); await page.waitForTimeout(450);
  ok(await vis("h1").first().innerText() === "Squat" && (await st()).live.q.length === 1, "empty workout: add exercises as you go");
  await page.reload(); await page.waitForSelector(".tabbar"); await page.waitForTimeout(500);
  ok(await vis("#resume").count() === 1, "workout in progress survives a reload");
  await vis("#resume").click(); await page.waitForTimeout(450);
  await vis("#wend").click(); await page.waitForTimeout(350); await page.click("#wdis"); await page.waitForTimeout(600);
  s = await st();
  ok(!s.live && s.sessions.length === 1 && await vis("#resume").count() === 0, "discard: no session saved, banner gone");
  const small = async () => page.evaluate(() => [...document.querySelectorAll(".stack.on .screen:last-child button")].filter(b => { const r = b.getBoundingClientRect(); return r.width && !b.closest(".segs,.cal") && (r.height + (b.classList.contains("chip") ? 8 : 0) < 44 || r.width < 44) }).map(b => b.className + ":" + b.textContent.trim().slice(0, 20)));
  await go("routines"); let sm = await small(); ok(!sm.length, "Routines: every button ≥ 44 pt " + JSON.stringify(sm));
  await vis("[data-start]").first().click(); await page.waitForTimeout(700);
  sm = await small(); ok(!sm.length, "workout screen: every button ≥ 44 pt " + JSON.stringify(sm));
  await vis("#wend").click(); await page.waitForTimeout(350); await page.click("#wdis"); await page.waitForTimeout(600);

  // ---- v4: progress, charts, records (seeded history: bench press climbing over 6 weeks)
  await page.evaluate(d => { const add = (k, ex, sets) => { S.log[k] = S.log[k] || []; S.log[k].push({ ex, sets, t: 1 }) };
    add(d[14], "Bench press", [{ reps: 8, kg: 55 }, { reps: 8, kg: 55 }]); add(d[21], "Bench press", [{ reps: 8, kg: 52.5 }, { reps: 10, kg: 40, w: 1 }]);
    add(d[35], "Bench press", [{ reps: 8, kg: 50 }]); add(d[42], "Bench press", [{ reps: 8, kg: 47.5 }]); add(d[42], "Squat", [{ reps: 5, kg: 90 }]); save() },
    Object.fromEntries([14, 21, 35, 42].map(n => [n, day(n)])));
  const charts = async () => { await go("charts") };
  await charts();
  let pt = await vis(".body").innerText();
  ok(/week(s)? streak/.test(pt) && /goal 3 a week/.test(pt), "Progress: streak with the weekly goal");
  ok(await vis("svg.chart rect").count() === 12 && /this week/.test(await vis(".sec").first().innerText()), "weekly volume: 12 bars");
  ok(await vis(".grow").count() === 6 && await vis(".grow .minibars").count() === 6, "volume by muscle group: 6 groups with 8-week bars");
  const streakOk = await page.evaluate(() => { const days = new Set(trainedDays()); let n = 0; const res = []; for (let g = 1; g <= 3; g++) { S.goals.days = g; const got = streakInfo().n;
      // brute force: walk back week by week from this Monday
      const d = new Date(); d.setDate(d.getDate() - (d.getDay() + 6) % 7); let cnt = 0, first = true;
      while (true) { let c = 0; for (let i = 0; i < 7; i++) { const x = new Date(d); x.setDate(d.getDate() + i); if (days.has(dkey(x))) c++ } if (c >= g) cnt++; else if (!first) break; first = false; d.setDate(d.getDate() - 7) }
      res.push([got, cnt]) } S.goals.days = 3; return res });
  ok(streakOk.every(([a, b]) => a === b), "streak matches a brute-force count for goals of 1–3 days " + JSON.stringify(streakOk));
  await vis('[data-prog="Bench press"]').click(); await page.waitForTimeout(450);
  ok(await vis(".seg button").count() === 3 && /Est\. 1RM/.test(await vis(".seg .on").innerText()), "exercise progress: Weight / Volume / Est. 1RM, 1RM first");
  const nPts = await vis("svg.chart [data-pi]").count();
  ok(nPts === 6, `one point per session (${nPts})`);
  ok(await vis("#cv").innerText() === "82.3 kg", `est. 1RM today: 65 kg × 8 → 82.3 kg (${await vis("#cv").innerText()})`);
  await vis('.seg [data-m="kg"]').click(); await page.waitForTimeout(200);
  ok(await vis("#cv").innerText() === "65 kg" && /\+\d+%/.test(await vis("#cd").innerText()), "Weight: top set and change over the period");
  await vis('.seg [data-m="vol"]').click(); await page.waitForTimeout(200);
  const b = await vis("svg.chart").boundingBox(); await page.mouse.click(b.x + b.width * 0.12, b.y + b.height / 2); await page.waitForTimeout(150);
  ok(await vis("#cv").innerText() === "380 kg" && /47\.5 kg × 8/.test(await vis("#cd").innerText()), `tap the chart: first session's volume (${await vis("#cv").innerText()} · ${await vis("#cd").innerText()})`);
  ok(/Best set\s*65 kg × 8/.test(await vis(".body").innerText()), "best set listed");
  await vis(".back").click(); await page.waitForTimeout(400);
  await vis("#recs").click(); await page.waitForTimeout(450);
  const rec = await vis(".body").innerText();
  ok(/Most improved/.test(rec) && /Bench press\s*63\.3 → 82\.3 kg\s*\+30%/.test(rec), "Records: Bench press most improved, 63.3 → 82.3 kg, +30%");
  ok(/Squat[\s\S]*Best 100 kg × 5/.test(rec) && await vis('[data-prog="Squat"] .rt b').innerText() === "117 kg", "Records: best set and est. 1RM per lift (Squat 100 × 5 → 117 kg)");
  await go("log");
  await vis("#q").fill("bench press"); await vis('#res [data-ex="Bench press"]').first().click(); await page.waitForTimeout(450);
  await vis("#seeprog").click(); await page.waitForTimeout(450);
  ok(await vis("svg.chart").count() === 1 && await vis("h1").innerText() === "Bench press", "logger → See progress");
  await vis(".back").click(); await page.waitForTimeout(400); await vis(".back").click(); await page.waitForTimeout(400); await vis("#q").fill("");
  // a fresh install shows the empty state
  ok(await page.evaluate(() => { const keep = S.log; S.log = {}; LAST = null; const d = document.createElement("div"); ProgressScreen.render({ body: d }); S.log = keep; LAST = null; return /Nothing to chart yet/.test(d.textContent) }), "Progress empty state");

  // ---- v4: plate calculator and lb/kg
  await go("log");
  await vis("#q").fill("bench press"); await vis('#res [data-ex="Bench press"]').first().click(); await page.waitForTimeout(450);
  await vis("#plates").click(); await page.waitForTimeout(350);
  await page.fill("#ptg", "100"); await page.waitForTimeout(100);
  ok(/Each side:\s*25 \+ 15/.test(await page.locator(".pline").innerText()) && await page.locator(".platevis .plate").count() === 2, "plates: 100 kg on a 20 kg bar → 25 + 15 each side");
  await page.click('.sheet [data-bar="15"]'); await page.waitForTimeout(100);
  ok(/25 \+ 15 \+ 2\.5/.test(await page.locator(".pline").innerText()), "15 kg bar → 25 + 15 + 2.5");
  await page.click('.sheet [data-bar="20"]'); await page.fill("#ptg", "101"); await page.waitForTimeout(100);
  ok(/Closest you can load: 100 kg/.test(await page.locator("#pout").innerText()) && /Use 100 kg/.test(await page.locator("#puse").innerText()), "unloadable target → closest load");
  await page.fill("#ptg", "140"); await page.fill("#ptg", "140"); await page.waitForTimeout(100);
  ok(/2 × 25 \+ 10/.test(await page.locator(".pline").innerText()), "repeated plates grouped: 140 kg → 2 × 25 + 10");
  await page.click("#puse"); await page.waitForTimeout(350);
  ok(await vis("#in-kg").inputValue() === "140", "Use fills the weight");
  await vis(".back").click(); await page.waitForTimeout(400);
  await vis("#q").fill("dumbbell curl"); await vis('#res [data-ex="Dumbbell bicep curl"], #res [data-ex]').first().click(); await page.waitForTimeout(450);
  ok(await vis("#plates").count() === 0, "no plate button for non-barbell lifts");
  await vis(".back").click(); await page.waitForTimeout(400); await vis("#q").fill("");
  // pounds
  await go("settings");
  await vis("#unitb").click(); await page.waitForTimeout(350); await page.click('.sheet [data-u="lb"]'); await page.waitForTimeout(400);
  ok((await st()).unit === "lb" && /Pounds/.test(await vis("#unitb").innerText()), "units: switched to pounds (saved)");
  await go("log");
  await vis("#q").fill("bench press"); await page.waitForTimeout(150);
  ok(/143\.3 lb/.test(await vis('#res [data-ex="Bench press"] .lw').first().innerText()), "list hint in lb: 65 kg → 143.3 lb");
  await vis('#res [data-ex="Bench press"]').first().click(); await page.waitForTimeout(450);
  ok(await vis("#steps .unit").first().innerText() === "lb" && await vis('.pm[data-k="kg"][data-d="5"]').count() === 1, "stepper in lb with 5 lb steps");
  await vis("#in-kg").fill("135"); await vis("#logbtn").click(); await page.waitForTimeout(300);
  s = await st();
  const lbSet = s.log[day(0)].find(e => e.ex === "Bench press").sets.slice(-1)[0];
  ok(Math.abs(lbSet.kg - 61.2349) < 1e-3 && /135 lb × 10|135\s*lb\s*×\s*\d+/.test(await vis(".setlist .row:last-child").innerText().then(t => t.replace(/\n/g, " "))), `135 lb stored as kg (${lbSet.kg}) and shown as 135 lb`);
  await vis("#plates").click(); await page.waitForTimeout(350); await page.fill("#ptg", "225"); await page.waitForTimeout(100);
  ok(/2 × 45/.test(await page.locator(".pline").innerText()) && /45 lb/.test(await page.locator(".sheet .chips").innerText()), "plates in lb: 225 on a 45 lb bar → 2 × 45");
  await page.mouse.click(200, 60); await page.waitForTimeout(350);
  await vis("#rx").click().catch(() => { });
  await vis(".back").click(); await page.waitForTimeout(400); await vis("#q").fill("");
  await charts(); await vis("#recs").click(); await page.waitForTimeout(450);
  ok(await vis('[data-prog="Squat"] .rt b').innerText() === "257 lb", `records in lb (Squat est. 1RM 116.7 kg → ${await vis('[data-prog="Squat"] .rt b').innerText()})`);
  await vis(".back").click(); await page.waitForTimeout(400);
  await go("settings");
  await vis("#unitb").click(); await page.waitForTimeout(350); await page.click('.sheet [data-u="kg"]'); await page.waitForTimeout(400);
  ok((await st()).unit === "kg" && Math.abs((await st()).log[day(0)].find(e => e.ex === "Bench press").sets.slice(-1)[0].kg - 61.2349) < 1e-3, "back to kg: stored value unchanged");

  // ---- v4.3: starter plan "Greek God 3-Day (Jan)"
  const PLAN = [
    ["Day 1 · Chest, Shoulders, Triceps", "Incline dumbbell press 3 × 5–8|Machine bench press 3 × 6–10|Cable crossover 3 × 8–12|Overhead press 3 × 8–12|Lateral raise 4 × 10–15|Tricep pushdown 3 × 10–15|Triceps overhead extension with rope 3 × 10–15"],
    ["Day 2 · Back, Rear Delts, Biceps", "Barbell row 3 × 5–8|Lat pulldown 3 × 6–10|Seated cable row 3 × 8–12|Straight-arm pulldown 3 × 8–12|Rear delt fly 3 × 10–15|Preacher curl 3 × 10–15|Hammer curl 3 × 10–15"],
    ["Day 3 · Legs, Abs", "Squat 3 × 5–8|Romanian deadlift 3 × 6–10|Leg press 3 × 8–12|Leg extension 3 × 10–15|Leg curl 3 × 10–15|Calf raise 3 × 10–15|Cable crunch 3 × 10–15"]];
  const before = await st(), same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const kept = x => ["log", "custom", "fav", "goals", "sessions"].every(k => same(x[k], before[k])) && same(x.routines.slice(0, before.routines.length), before.routines);
  await go("routines");
  ok(await vis('[data-addplan="greek-god-3-jan"]').count() === 1, "Routines offers the starter plan");
  await vis('[data-plan="greek-god-3-jan"]').first().click(); await page.waitForTimeout(450);
  ok(await vis("#pinfo").evaluate(d => !d.open), "plan guide starts collapsed");
  await vis("#pinfo summary").click(); await page.waitForTimeout(150);
  const guide = await vis(".body").innerText();
  ok([/smallest weight/, /1–3 reps short/, /2–3 min/, /week 6–7/, /10k steps/, /1\.6–2\.2 g/, /@carter_stockman, with coaching tweaks/, /not medical advice/].every(r => r.test(guide)), "plan guide: progression, effort, rest, lighter week, cardio, protein, credit");
  sm = await small(); ok(!sm.length, "plan screen: every button ≥ 44 pt " + JSON.stringify(sm));
  await vis(".back").click(); await page.waitForTimeout(450);
  await vis('[data-addplan="greek-god-3-jan"]').click(); await page.waitForTimeout(400);
  s = await st();
  const planR = s.routines.filter(r => r.plan);
  ok(s.routines.length === before.routines.length + 3 && planR.length === 3, "one tap adds 3 routines");
  ok(kept(s), "log, sessions, favourites, custom exercises and existing routines untouched");
  ok(PLAN.every(([n, x], i) => planR[i].name === n && planR[i].items.map(it => `${it.ex} ${it.sets} × ${it.reps}–${it.repsMax}`).join("|") === x), "each day has the right exercises, order, sets and rep ranges");
  const known = await page.evaluate(() => PLANS[0].days.flatMap(d => d.items).filter(it => { const e = exOf(it.ex); return e.unknown || e.kind !== "w" || !e.m.length || !canSuggest(e) || !e.img }).map(it => it.ex));
  ok(!known.length, "all 21 exercises are in the library with muscles, equipment and a thumbnail " + JSON.stringify(known));

  // adding again changes nothing
  ok(await vis('[data-addplan="greek-god-3-jan"]').count() === 0 && /Added/.test(await vis('.rrow:has([data-plan="greek-god-3-jan"]) .padded').innerText()), "Routines shows the plan as added");
  await page.evaluate(() => { addPlan(PLANS[0]); addPlan(PLANS[0]) }); await page.waitForTimeout(200);
  ok(same((await st()).routines, s.routines), "adding again doesn't duplicate");
  // the routine screen, editing a range
  await vis(`[data-open="${planR[0].id}"]`).click(); await page.waitForTimeout(450);
  ok(/4 × 10–15/.test(await vis('[data-item="4"]').innerText()) && await vis("#pguide").count() === 1, "Day 1 shows rep ranges and links to the guide");
  await vis('[data-item="0"]').click(); await page.waitForTimeout(350);
  ok(await page.locator('.sheet input[data-k="repsMax"]').inputValue() === "8", "target sheet edits both ends of the range");
  await page.click('.sheet .pm[data-k="repsMax"][data-d="1"]'); await page.click("#isave"); await page.waitForTimeout(350);
  ok(/3 × 5–9/.test(await vis('[data-item="0"]').innerText()), "range edited");
  await vis('[data-item="0"]').click(); await page.waitForTimeout(350); await page.fill('.sheet input[data-k="repsMax"]', "8"); await page.click("#isave"); await page.waitForTimeout(350);
  // live workout
  const nOf = (x, ex) => ((x.log[day(0)] || []).find(e => e.ex === ex) || { sets: [] }).sets.length, n0 = nOf(before, "Incline dumbbell press");
  await vis("#rstart").click(); await page.waitForTimeout(700);
  ok(await vis(".segs [data-q]").count() === 7 && await vis(".sets > *").count() === 3, "live workout: 7 exercises, 3 sets to do");
  const reps0 = +await vis("#in-reps").inputValue(); ok(reps0 >= 5 && reps0 <= 8, `reps prefilled inside the range (${reps0})`);
  if (await vis("#sugg").count()) ok(/× 8\b/.test(await vis("#sugg").innerText()), "suggested weight is for the range, not a generic 10 reps");
  await vis("#in-kg").fill("22.5"); await vis("#logbtn").click(); await page.waitForTimeout(400);
  s = await st();
  ok(nOf(s, "Incline dumbbell press") === n0 + 1 && s.live.name === PLAN[0][0], "a set logged in Day 1 is saved");
  await vis("#wend").click(); await page.waitForTimeout(350); await page.click("#wfin"); await page.waitForTimeout(1100);
  ok((await st()).sessions.slice(-1)[0].name === PLAN[0][0], "Day 1 saved as a session");
  // search and Body
  await go("log");
  for (const [q, ex] of [["overhead tricep extension", "Triceps overhead extension with rope"], ["hammer curl", "Hammer curl"], ["standing calf raise", "Calf raise"], ["cable crunch", "Cable crunch"], ["straight-arm pulldown", "Straight-arm pulldown"], ["cable fly", "Cable crossover"], ["machine chest press", "Machine bench press"], ["barbell squat", "Squat"]]) {
    await vis("#q").fill(q); await page.waitForTimeout(120);
    ok(await vis(`#res [data-ex="${ex}"]`).count() === 1, `search “${q}” finds ${ex}`);
  }
  await vis("#q").fill("");
  await go("body");
  ok(await vis('.list [data-mus="Upper chest"] .rt').innerText() === "Today", "Body: the logged set counts for upper chest today");
  // deleting a day, then restoring just that one; a copy is an ordinary routine
  await page.evaluate(id => { S.routines = S.routines.filter(r => r.id !== id); save() }, planR[1].id);
  await page.evaluate(() => addPlan(PLANS[0]));
  s = await st();
  ok(s.routines.filter(r => r.plan).map(r => r.day).sort().join() === "1,2,3" && s.routines.some(r => r.id === planR[0].id), "a deleted day can be added back without touching the others");

  // ---- offline: service worker caches the shell
  if (launchOpts.sw !== false) {
    const swOk = await page.evaluate(async () => { if (!("serviceWorker" in navigator)) return "none"; const r = await navigator.serviceWorker.ready; return !!r.active });
    if (swOk === true) {
      await page.reload(); await page.waitForSelector(".tabbar"); await page.waitForTimeout(800);
      await ctx.setOffline(true);
      await page.reload(); await page.waitForSelector(".tabbar", { timeout: 8000 }).catch(() => { });
      const off = await page.evaluate(() => ({ tabs: !!document.querySelector(".tabbar"), cat: typeof CAT_ALL !== "undefined" ? CAT_ALL.length : 0, controlled: !!navigator.serviceWorker.controller }));
      ok(off.tabs && off.cat >= 870 && off.controlled, `offline reload works (controlled=${off.controlled}, ${off.cat} exercises)`);
      await go("routines"); ok((await st()).routines.filter(r => r.plan).length === 3 && await vis("[data-start]").count() > 0, "plan routines still there offline");
      await go("log");
      const thumbOk = await page.evaluate(() => { const i = document.querySelector('.stack.on img.th'); return new Promise(r => { if (i.complete) r(i.naturalWidth > 0); else { i.onload = () => r(true); i.onerror = () => r(false) } }) });
      ok(thumbOk, "thumbnail seen before shows offline");
      await ctx.setOffline(false);
    } else ok(false, "service worker registered (" + swOk + ")");
  }

  ok(errors.length === 0, `zero console errors${errors.length ? ": " + errors.slice(0, 5).join(" | ") : ""}`);
  await browser.close();
}

try {
  if (engine === "webkit") await run(webkit, { ...devices["iPhone 15"] }, "WebKit · iPhone 15");
  else {
    if (engine !== "msedge-desktop") await run(chromium, { ...devices["Pixel 7"] }, "Microsoft Edge · Pixel 7 (mobile)", { channel: "msedge" });
    if (engine !== "msedge-mobile") await run(chromium, { viewport: { width: 1280, height: 860 } }, "Microsoft Edge · desktop 1280×860", { channel: "msedge" });
  }
} catch (e) { fails++; console.log("  ✗ crashed: " + (e.stack || e)) }
server.close();
console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
