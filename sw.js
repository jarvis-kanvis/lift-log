// Lift Log service worker: app shell precached, thumbnails and CDN images cached on first view.
const VERSION = "v7.0.2"; // bump on every deploy so installed apps pick up the new files
const SHELL = "liftlog-shell-" + VERSION, THUMBS = "liftlog-thumbs-v1", IMGS = "liftlog-img-v1";
const FILES = ["./", "index.html", "app.css", "coach.js", "plan.js", "sync.js", "path.js", "app.js", "data/ex.json", "data/how.json", "manifest.webmanifest",
  "fonts/bc-500.woff2", "fonts/bc-600.woff2", "fonts/bc-700.woff2",
  "icons/icon-192.png", "icons/icon-512.png", "icons/apple-touch-icon.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(FILES.map(f => new Request(f, { cache: "reload" })))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("liftlog-shell-") && k !== SHELL).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
// The page asks for this after it loads. It must not run inside "activate": fetches wait for activation to finish.
self.addEventListener("message", e => { if (e.data === "warm-thumbs") e.waitUntil(warmThumbs()) });
// Fetch every thumbnail once (~4 MB) so the whole library browses offline at the gym.
async function warmThumbs() {
  try {
    const c = await caches.open(THUMBS);
    const rows = await (await caches.match("data/ex.json")).json();
    const have = new Set((await c.keys()).map(r => new URL(r.url).pathname.split("/").pop()));
    const todo = rows.filter(r => r[7] & 2).map(r => encodeURIComponent(r[0]) + ".jpg").filter(f => !have.has(f));
    let i = 0;
    const worker = async () => { while (i < todo.length) { const f = todo[i++]; try { const res = await fetch("thumbs/" + f); if (res.ok) await c.put("thumbs/" + f, res) } catch (e) { return } } };
    await Promise.all(Array.from({ length: 6 }, worker));
  } catch (e) { }
}
const PLACEHOLDER = () => new Response('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><rect width="1" height="1" fill="#28313d"/></svg>', { headers: { "content-type": "image/svg+xml" } });
async function cacheFirst(req, name) {
  const c = await caches.open(name), hit = await c.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) c.put(req, res.clone());
  return res;
}
self.addEventListener("fetch", e => {
  const req = e.request; if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin === location.origin) {
    if (req.mode === "navigate") { // app shell, works offline
      e.respondWith(caches.match("index.html").then(r => r || fetch(req)).catch(() => fetch(req)));
      return;
    }
    if (url.pathname.endsWith("/sync-endpoint.json")) return; // always from the network: the address changes
    if (url.pathname.includes("/thumbs/")) { e.respondWith(cacheFirst(req, THUMBS).catch(PLACEHOLDER)); return }
    e.respondWith(caches.match(req, { ignoreSearch: true }).then(r => r || fetch(req)));
    return;
  }
  if (url.hostname === "cdn.jsdelivr.net") e.respondWith(cacheFirst(req, IMGS).catch(() => new Response("", { status: 504 })));
});
