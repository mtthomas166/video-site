// Site name shown in the header, footer and browser tab
const SITE_NAME = "فيديوهاتي";

let videos = [];        // Original order from videos.json, each item keeps its index
let activeCategory = ""; // Empty means all categories
let searchQuery = "";

const gridEl = document.getElementById("grid");
const stateEl = document.getElementById("state");
const chipsEl = document.getElementById("chips");
const homeView = document.getElementById("homeView");
const watchView = document.getElementById("watchView");

document.getElementById("siteName").textContent = SITE_NAME;
document.getElementById("footerName").textContent = SITE_NAME;
document.title = SITE_NAME;

function escapeHtml(text) {
  return String(text || "")
    .replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;").replaceAll("'", "&#39;");
}

// Accept either a plain embed URL or a full iframe tag pasted by mistake
function extractEmbedSrc(value) {
  const text = String(value || "").trim();
  const match = text.match(/<iframe[^>]*\ssrc=["']([^"']+)["']/i);
  return match ? match[1] : text;
}

function renderChips() {
  const categories = [...new Set(videos.map(v => (v.category || "").trim()).filter(Boolean))];
  const all = ["", ...categories];
  chipsEl.innerHTML = all.map(cat =>
    `<button class="chip ${cat === activeCategory ? "active" : ""}" data-cat="${escapeHtml(cat)}">${cat === "" ? "الكل" : escapeHtml(cat)}</button>`
  ).join("");
  chipsEl.querySelectorAll(".chip").forEach(btn => {
    btn.addEventListener("click", () => { activeCategory = btn.dataset.cat; renderChips(); renderGrid(); });
  });
}

function renderGrid() {
  const query = searchQuery.trim().toLowerCase();
  const visible = [...videos].reverse().filter(v => {
    const inCategory = !activeCategory || (v.category || "").trim() === activeCategory;
    const inSearch = !query ||
      (v.title || "").toLowerCase().includes(query) ||
      (v.description || "").toLowerCase().includes(query);
    return inCategory && inSearch;
  });

  if (videos.length === 0) {
    stateEl.hidden = false;
    stateEl.textContent = "لسه مفيش فيديوهات، ضيف أول فيديو وهيظهر هنا.";
    gridEl.innerHTML = "";
    return;
  }
  if (visible.length === 0) {
    stateEl.hidden = false;
    stateEl.textContent = "مفيش نتائج مطابقة لبحثك.";
    gridEl.innerHTML = "";
    return;
  }
  stateEl.hidden = true;

  gridEl.innerHTML = visible.map(v => `
    <article class="card" data-index="${v._index}">
      <div class="thumb">
        ${v.thumbnail ? `<img src="${escapeHtml(v.thumbnail)}" alt="" loading="lazy" onerror="this.remove()">` : ""}
        <span class="play">▶</span>
      </div>
      <div class="card-body">
        <div class="card-title">${escapeHtml(v.title)}</div>
        ${v.category ? `<span class="badge">${escapeHtml(v.category)}</span>` : ""}
      </div>
    </article>
  `).join("");

  gridEl.querySelectorAll(".card").forEach(card => {
    card.addEventListener("click", () => openVideo(Number(card.dataset.index), true));
  });
}

function openVideo(index, push) {
  const video = videos[index];
  if (!video) { showHome(false); return; }
  homeView.hidden = true;
  watchView.hidden = false;
  document.getElementById("playerWrap").innerHTML =
    `<iframe src="${escapeHtml(extractEmbedSrc(video.embedUrl))}" allowfullscreen ` +
    `allow="autoplay; fullscreen; picture-in-picture; encrypted-media" ` +
    `referrerpolicy="strict-origin-when-cross-origin"></iframe>`;
  document.getElementById("watchTitle").textContent = video.title || "";
  const badge = document.getElementById("watchCategory");
  badge.textContent = video.category || "";
  badge.style.display = video.category ? "" : "none";
  document.getElementById("watchDesc").textContent = video.description || "";
  document.title = (video.title || SITE_NAME) + " | " + SITE_NAME;
  window.scrollTo({ top: 0 });
  if (push) history.pushState({}, "", "?v=" + index);
}

function showHome(push) {
  watchView.hidden = true;
  homeView.hidden = false;
  document.getElementById("playerWrap").innerHTML = ""; // Stops playback
  document.title = SITE_NAME;
  if (push) history.pushState({}, "", location.pathname);
}

function applyUrl() {
  const param = new URLSearchParams(location.search).get("v");
  if (param !== null && videos[Number(param)]) openVideo(Number(param), false);
  else showHome(false);
}

document.getElementById("backBtn").addEventListener("click", () => showHome(true));
document.getElementById("logoLink").addEventListener("click", e => { e.preventDefault(); showHome(true); });
document.getElementById("searchInput").addEventListener("input", e => {
  searchQuery = e.target.value;
  if (!watchView.hidden) showHome(true);
  renderGrid();
});
document.getElementById("shareBtn").addEventListener("click", async e => {
  try {
    await navigator.clipboard.writeText(location.href);
    e.target.textContent = "اتنسخ الرابط ✓";
    setTimeout(() => e.target.textContent = "نسخ رابط الفيديو", 2000);
  } catch { prompt("انسخ الرابط:", location.href); }
});
window.addEventListener("popstate", applyUrl);

async function init() {
  try {
    const res = await fetch("videos.json", { cache: "no-cache" });
    if (!res.ok) throw new Error("HTTP " + res.status);
    const data = await res.json();
    videos = (Array.isArray(data) ? data : []).map((v, i) => ({ ...v, _index: i }));
    renderChips();
    renderGrid();
    applyUrl();
  } catch (err) {
    stateEl.hidden = false;
    stateEl.innerHTML = "حصلت مشكلة في تحميل الفيديوهات.<br>" +
      '<button onclick="location.reload()">حاول تاني</button>';
  }
}
init();

// PWA service worker (only works over http/https, not from a local file)
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}
