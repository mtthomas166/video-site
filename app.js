// Site name shown in the header, footer and browser tab
const SITE_NAME = "فيديوهاتي";
const HOME_TITLE = "فيديوهاتي | مشاهدة أحدث الحلقات والمسلسلات المترجمة";

// Welcome notification text shown once a day on open. Leave empty to disable it.
const ANNOUNCEMENT = "أهلاً بيك في فيديوهاتي، تابع أحدث الفيديوهات أول بأول";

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
document.title = HOME_TITLE;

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



// Titles are often pasted from file names, e.g. "مسلسل ليلى الحلقة 1 .mp4"
function cleanTitle(title) {
  return String(title || "")
    .replace(/\.(mp4|mkv|avi|mov|webm|m4v|flv|wmv)\b/gi, " ")
    .replace(/_/g, " ")
    .replace(/\s+/g, " ")
    .replace(/[\s.\-_]+$/g, "")
    .trim();
}

// Build the permanent page link for a video, e.g. /video/5-مسلسل-الحلقة-16
function slugify(title) {
  return cleanTitle(title)
    .toLowerCase()
    .replace(/[\u064B-\u0652]/g, "")
    .replace(/[^\u0600-\u06FFa-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");
}
function videoPath(video) {
  const custom = String(video.slug || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  const segment = custom || (video._index + "-" + (slugify(video.title) || "video"));
  return "/video/" + encodeURIComponent(segment);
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
    <a class="card" href="${videoPath(v)}">
      <div class="thumb">
        ${v.thumbnail ? `<img src="${escapeHtml(v.thumbnail)}" alt="${escapeHtml(cleanTitle(v.title))}" loading="lazy" onerror="this.remove()">` : ""}
        <span class="play">▶</span>
      </div>
      <div class="card-body">
        <h2 class="card-title">${escapeHtml(cleanTitle(v.title))}</h2>
        ${v.category ? `<span class="badge">${escapeHtml(v.category)}</span>` : ""}
      </div>
    </a>
  `).join("");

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
  document.getElementById("watchTitle").textContent = cleanTitle(video.title) || "";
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
  document.title = HOME_TITLE;
  if (push) history.pushState({}, "", location.pathname);
}

function applyUrl() {
  // Old shared links looked like ?v=5, send them to the video's own page
  const param = new URLSearchParams(location.search).get("v");
  if (param !== null && videos[Number(param)]) {
    location.replace(videoPath(videos[Number(param)]));
    return;
  }
  showHome(false);
}

document.getElementById("backBtn").addEventListener("click", () => showHome(true));
document.getElementById("logoLink").addEventListener("click", e => { e.preventDefault(); showHome(true); });
document.getElementById("searchInput").addEventListener("input", e => {
  searchQuery = e.target.value;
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
    checkOpenNotifications();
  } catch (err) {
    stateEl.hidden = false;
    stateEl.innerHTML = "حصلت مشكلة في تحميل الفيديوهات.<br>" +
      '<button onclick="location.reload()">حاول تاني</button>';
  }
}
init();

// Service worker caching was removed: it kept serving old copies of the
// site after updates. Unregister any old one and clear its caches.
// OneSignal has its own worker under /push/onesignal/ and is left alone.
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.getRegistrations().then(regs => {
    regs.forEach(reg => {
      if (!reg.scope.includes("/push/onesignal/")) reg.unregister();
    });
  }).catch(() => {});
}
if ("caches" in window) {
  caches.keys().then(keys => keys.forEach(k => caches.delete(k))).catch(() => {});
}


// ---- App install banner and notifications ----
const appBanner = document.getElementById("appBanner");
const notifyBtn = document.getElementById("notifyBtn");
let deferredInstallPrompt = null;
const isStandaloneApp =
  window.matchMedia("(display-mode: standalone)").matches ||
  window.navigator.standalone === true;
const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
const isAndroid = /android/i.test(navigator.userAgent);

function setupAppBanner() {
  if (isStandaloneApp) return; // Already opened from the installed app
  const dismissedAt = Number(localStorage.getItem("appBannerDismissedAt") || 0);
  if (Date.now() - dismissedAt < 3 * 24 * 60 * 60 * 1000) return; // Hidden for 3 days after closing
  // Show the banner only after the visitor has seen the site for a while
  setTimeout(() => { if (!isStandaloneApp) appBanner.hidden = false; }, 20000);
}

window.addEventListener("beforeinstallprompt", e => {
  e.preventDefault();
  deferredInstallPrompt = e; // Banner appears later via setupAppBanner
});

window.addEventListener("appinstalled", () => {
  appBanner.hidden = true;
  deferredInstallPrompt = null;
  showToast("اتضاف الموقع للشاشة الرئيسية بنجاح");
});

document.getElementById("closeBannerBtn").addEventListener("click", () => {
  appBanner.hidden = true;
  localStorage.setItem("appBannerDismissedAt", String(Date.now()));
});

document.getElementById("installBtn").addEventListener("click", async () => {
  if (deferredInstallPrompt) {
    deferredInstallPrompt.prompt();
    const choice = await deferredInstallPrompt.userChoice;
    if (choice.outcome === "accepted") appBanner.hidden = true;
    deferredInstallPrompt = null;
    return;
  }
  openInstallModal(); // Browser did not offer a direct install prompt
});

function openInstallModal() {
  const steps = document.getElementById("installSteps");
  if (isIOS) {
    steps.innerHTML = "على الآيفون التثبيت بيكون من المتصفح نفسه:<br>" +
      "1. اضغط زر <b>المشاركة</b> اللي تحت في سفاري<br>" +
      "2. اختر <b>إضافة إلى الشاشة الرئيسية</b><br>" +
      "3. اضغط <b>إضافة</b>";
  } else if (isAndroid) {
    steps.innerHTML = "من قائمة المتصفح اللي فوق (⋮) اختر <b>تثبيت التطبيق</b> " +
      "أو <b>إضافة إلى الشاشة الرئيسية</b>، وبعدين أكد التثبيت.";
  } else {
    steps.innerHTML = "من أيقونة التثبيت اللي في شريط العنوان فوق، " +
      "أو من قائمة المتصفح اختر <b>تثبيت التطبيق</b>.";
  }
  document.getElementById("installModal").hidden = false;
}

document.getElementById("closeModalBtn").addEventListener("click", () => {
  document.getElementById("installModal").hidden = true;
});
document.getElementById("installModal").addEventListener("click", e => {
  if (e.target.id === "installModal") e.target.hidden = true;
});

// In-site toast notification
let toastTimer;
function showToast(message, actionLabel, actionFn) {
  const toast = document.getElementById("toast");
  const actionBtn = document.getElementById("toastAction");
  document.getElementById("toastMsg").textContent = message;
  if (actionLabel && actionFn) {
    actionBtn.hidden = false;
    actionBtn.textContent = actionLabel;
    actionBtn.onclick = () => { hideToast(); actionFn(); };
  } else {
    actionBtn.hidden = true;
  }
  toast.hidden = false;
  requestAnimationFrame(() => toast.classList.add("show"));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, 7000);
}
function hideToast() {
  const toast = document.getElementById("toast");
  toast.classList.remove("show");
  setTimeout(() => { toast.hidden = true; }, 300);
}
document.getElementById("closeToastBtn").addEventListener("click", hideToast);

// Browser notifications: permission must come from a user tap, browsers
// block permission requests fired automatically on page open.
let oneSignalOptedIn = null; // null until the OneSignal SDK reports back

function updateNotifyBtn() {
  if (!("Notification" in window)) { notifyBtn.hidden = true; return; }
  if (Notification.permission === "denied") {
    notifyBtn.textContent = "الإشعارات محجوبة";
    notifyBtn.disabled = false;
  } else if (oneSignalOptedIn === true) {
    notifyBtn.textContent = "الإشعارات مفعلة ✓";
    notifyBtn.disabled = true;
  } else if (Notification.permission === "granted" && oneSignalOptedIn === false) {
    notifyBtn.textContent = "🔔 اشترك في الإشعارات";
    notifyBtn.disabled = false;
  } else {
    notifyBtn.textContent = "🔔 فعّل الإشعارات";
    notifyBtn.disabled = false;
  }
}

function oneSignalOptIn() {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("timeout")), 10000);
    window.OneSignalDeferred = window.OneSignalDeferred || [];
    OneSignalDeferred.push(async function (OneSignal) {
      try {
        await OneSignal.User.PushSubscription.optIn();
        clearTimeout(timer);
        resolve(OneSignal.User.PushSubscription.optedIn);
      } catch (err) {
        clearTimeout(timer);
        reject(err);
      }
    });
  });
}

async function requestNotifications() {
  if (!("Notification" in window)) {
    showToast("المتصفح ده مش بيدعم الإشعارات");
    return;
  }
  if (Notification.permission === "denied") {
    showToast("الإشعارات محجوبة من إعدادات المتصفح، فعّلها من أيقونة القفل اللي جنب لينك الموقع");
    return;
  }
  try {
    const optedIn = await oneSignalOptIn();
    oneSignalOptedIn = optedIn;
    updateNotifyBtn();
    if (Notification.permission === "granted" && optedIn) {
      showToast("تمام، اشتركت في الإشعارات");
    } else if (Notification.permission === "granted") {
      showToast("الإذن متفعل، لو الإشعارات موصلتش جرب تاني بعد شوية");
    } else {
      showToast("تمام، تقدر تفعلها في أي وقت من زرار الإشعارات اللي فوق");
    }
  } catch (err) {
    showToast("خدمة الإشعارات مش شغالة في المتصفح ده، جرب من متصفح تاني أو وقف مانع الإعلانات عن الموقع");
  }
}
notifyBtn.addEventListener("click", requestNotifications);

// Keep the button in sync with the real OneSignal subscription state
window.OneSignalDeferred = window.OneSignalDeferred || [];
OneSignalDeferred.push(async function (OneSignal) {
  try {
    oneSignalOptedIn = OneSignal.User.PushSubscription.optedIn;
    updateNotifyBtn();
    OneSignal.User.PushSubscription.addEventListener("change", () => {
      oneSignalOptedIn = OneSignal.User.PushSubscription.optedIn;
      updateNotifyBtn();
    });
    OneSignal.Notifications.addEventListener("permissionChange", () => updateNotifyBtn());
  } catch (err) { /* SDK blocked or unavailable, button falls back to native state */ }
});

function showSystemNotification(title, body) {
  if (!("Notification" in window) || Notification.permission !== "granted") return;
  const options = { body, icon: "icon-192.png", badge: "icon-192.png", dir: "rtl", lang: "ar" };
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.ready
      .then(reg => reg.showNotification(title, options))
      .catch(() => new Notification(title, options));
  } else {
    new Notification(title, options);
  }
}

// Runs on open after videos load: new-video alert, else daily welcome
function checkOpenNotifications() {
  const storedCount = localStorage.getItem("lastVideoCount");
  const previousCount = storedCount === null ? null : Number(storedCount);
  localStorage.setItem("lastVideoCount", String(videos.length));

  if (previousCount !== null && videos.length > previousCount) {
    const diff = videos.length - previousCount;
    const message = diff === 1
      ? "اتضاف فيديو جديد من آخر زيارة"
      : diff === 2
        ? "اتضاف فيديوهين جداد من آخر زيارة"
        : "اتضاف " + diff + " فيديو جديد من آخر زيارة";
    showToast(message, "شوف الجديد", () => {
      showHome(true);
      document.getElementById("grid").scrollIntoView({ behavior: "smooth" });
    });
    return;
  }

  const today = new Date().toDateString();
  if (ANNOUNCEMENT && localStorage.getItem("lastAnnouncementDate") !== today) {
    localStorage.setItem("lastAnnouncementDate", today);
    if ("Notification" in window && Notification.permission === "default") {
      showToast(ANNOUNCEMENT, "فعّل الإشعارات", requestNotifications);
    } else {
      showToast(ANNOUNCEMENT);
    }
  }
}

setupAppBanner();
updateNotifyBtn();
