// Shared by every page: the menu bar, offline support and the install button.
(function () {
  const page = location.pathname.split("/").pop() || "index.html";
  const seasons = page === "birds.html" && location.hash.startsWith("#/seasons");
  const links = [["index.html", "Home"], ["quiz.html", "Quiz"], ["birds.html", "Birds"],
                 ["birds.html#/seasons", "Seasons"], ["checklist.html", "Checklist"]];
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

// ---------- the checklist: birds you've seen, kept on this phone ----------
const SEEN_KEY = "birds.checklist.v1";     // {"Genus species": "2026-12-15", ...}
function loadSeen() { try { return JSON.parse(localStorage.getItem(SEEN_KEY)) || {}; } catch { return {}; } }
function saveSeen(seen) {
  localStorage.setItem(SEEN_KEY, JSON.stringify(seen));
  // ask the phone not to clear this data when it's short of space
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
}
function setSeen(sci, date) {      // date "YYYY-MM-DD", or null to untick
  const seen = loadSeen();
  if (date) seen[sci] = date; else delete seen[sci];
  saveSeen(seen);
}
function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function niceDate(iso) {
  return new Date(iso + "T12:00").toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" });
}
// How common a bird is, from the share of Birdata surveys nearby that recorded it
const COMMONNESS = [[0.05, "Common", "On 5% or more of local bird surveys"],
                    [0.01, "Fairly common", "On 1–5% of surveys"],
                    [0.001, "Uncommon", "On 0.1–1% of surveys"],
                    [-1, "Rare", "Hardly ever reported nearby: a real find"]];
const commonness = (b) => COMMONNESS.find(([min]) => (b.rate || 0) >= min);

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
