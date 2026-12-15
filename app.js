// Shared by every page: the menu bar, offline support and the install button.
(function () {
  const page = location.pathname.split("/").pop() || "index.html";
  const seasons = page === "birds.html" && location.hash.startsWith("#/seasons");
  const links = [["index.html", "Home"], ["quiz.html", "Quiz"], ["birds.html", "Birds"],
                 ["birds.html#/seasons", "Seasons"]];
  const nav = document.getElementById("nav");
  if (nav) {
    nav.innerHTML = links.map(([href, label]) => {
      const on = href === "birds.html#/seasons" ? seasons
               : href === page && !(page === "birds.html" && seasons);
      return `<a href="${href}" class="${on ? "on" : ""}">${label}</a>`;
    }).join("");
    window.addEventListener("hashchange", () => location.pathname.endsWith("birds.html") &&
      nav.querySelectorAll("a").forEach((a) => a.classList.toggle("on",
        a.getAttribute("href") === (location.hash.startsWith("#/seasons") ? "birds.html#/seasons" : "birds.html"))));
  }
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
})();

// ---------- saving everything for offline use ----------
const OFFLINE_KEY = "birds.offline.version";

async function offlineStatus() {
  const list = await (await fetch("files.json", { cache: "no-store" }).catch(() => null))?.json?.();
  if (!list) return { list: null, missing: [] };
  const cache = await caches.open("media-v1");
  const have = new Set((await cache.keys()).map((r) => new URL(r.url).pathname.split("/media/")[1]));
  const missing = list.files.filter((f) => !have.has(f.slice("media/".length)));
  return { list, missing };
}

async function saveForOffline(onProgress) {
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  const { list, missing } = await offlineStatus();
  if (!list) throw new Error("You need to be online to download.");
  const cache = await caches.open("media-v1");
  const base = new URL(".", location.href);
  let done = list.files.length - missing.length, failed = 0;
  const queue = [...missing];
  async function worker() {
    while (queue.length) {
      const f = queue.shift();
      const url = new URL(f, base).href;
      try {
        const r = await fetch(url);
        if (r.ok) await cache.put(url, r); else failed++;
      } catch { failed++; }
      done++;
      onProgress(done, list.files.length);
    }
  }
  await Promise.all(Array.from({ length: 6 }, worker));
  if (!failed) localStorage.setItem(OFFLINE_KEY, list.version);
  return failed;
}

// ---------- install button (Chrome on Android) ----------
let installPrompt = null;
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  installPrompt = e;
  document.querySelectorAll(".install-btn").forEach((b) => b.classList.remove("hidden"));
});
async function installApp() {
  if (!installPrompt) return;
  installPrompt.prompt();
  await installPrompt.userChoice;
  installPrompt = null;
  document.querySelectorAll(".install-btn").forEach((b) => b.classList.add("hidden"));
}
