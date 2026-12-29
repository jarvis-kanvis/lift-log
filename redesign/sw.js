// Design preview only. Scope is /redesign/, its cache has its own name, and it never reads or clears the live app's caches.
const CACHE = "redesign-preview-v1";
const FILES = ["./", "index.html", "app.css", "app.js", "img/icon-192.png", "fonts/bc-500.woff2", "fonts/bc-600.woff2", "fonts/bc-700.woff2", ...["Barbell_Incline_Bench_Press_-_Medium_Grip", "Machine_Shoulder_Military_Press", "Standing_Low-Pulley_Deltoid_Raise", "Wide-Grip_Lat_Pulldown", "Dips_-_Triceps_Version", "Triceps_Pushdown", "Rope_Jumping", "Barbell_Squat", "Romanian_Deadlift", "Leg_Extensions", "Seated_Leg_Curl", "Calf_Press_On_The_Leg_Press_Machine", "Cable_Crunch", "Hanging_Leg_Raise", "Seated_Cable_Rows", "Face_Pull", "EZ-Bar_Curl", "Hammer_Curls", "Barbell_Deadlift", "Leg_Press", "Side_Lateral_Raise", "Standing_Calf_Raises", "Walking_Treadmill"].map(f => `img/${f}.jpg`)];
self.addEventListener("install", e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: "reload" })))).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("redesign-preview-") && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => { // network first, so a new version shows at once; the cache covers offline
  if (e.request.method !== "GET" || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    try { const r = await fetch(e.request); if (r.ok) c.put(e.request, r.clone()); return r }
    catch (x) { return (await c.match(e.request, { ignoreSearch: true })) || (e.request.mode === "navigate" && await c.match("index.html")) || Response.error() }
  })());
});
