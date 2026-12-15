// Service worker: keeps the app and its photos/calls on the phone, so it works offline.
const VERSION = "20261215135803";
const SHELL = ["./", "app.css", "app.js", "birds.html", "birds_data.js", "icon-192.png", "icon-512.png", "index.html", "manifest.webmanifest", "quiz.html", "quiz_data.js"];
const SHELL_CACHE = "shell-" + VERSION;
const MEDIA_CACHE = "media-v1";   // photos, calls and maps (file names never change)

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(SHELL_CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys())
      if (k.startsWith("shell-") && k !== SHELL_CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

// Audio players ask for byte ranges; answer them from the cached file.
async function ranged(req, res) {
  const range = req.headers.get("range");
  if (!range || !res) return res;
  const buf = await res.arrayBuffer();
  const m = /bytes=(\d*)-(\d*)/.exec(range) || [];
  const start = m[1] ? +m[1] : 0;
  const end = m[2] ? Math.min(+m[2], buf.byteLength - 1) : buf.byteLength - 1;
  return new Response(buf.slice(start, end + 1), {
    status: 206,
    headers: { "Content-Type": res.headers.get("Content-Type") || "audio/mpeg",
               "Content-Range": `bytes ${start}-${end}/${buf.byteLength}`,
               "Content-Length": String(end - start + 1), "Accept-Ranges": "bytes" },
  });
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== location.origin) return;

  if (url.pathname.includes("/media/")) {
    // photos, calls, maps: from the phone if saved, else download and save
    e.respondWith((async () => {
      const cache = await caches.open(MEDIA_CACHE);
      const key = url.origin + url.pathname;
      let res = await cache.match(key);
      if (!res) {
        const net = await fetch(key);
        if (net.ok && net.status === 200) await cache.put(key, net.clone());
        res = net;
      }
      return ranged(req, res);
    })());
    return;
  }

  // the app itself: use the saved copy (works offline), refresh it in the background
  e.respondWith((async () => {
    const cache = await caches.open(SHELL_CACHE);
    const hit = await cache.match(req, { ignoreSearch: true });
    const net = fetch(req).then((r) => { if (r.ok) cache.put(req, r.clone()); return r; })
                          .catch(() => null);
    return hit || (await net) || caches.match("index.html");
  })());
});
