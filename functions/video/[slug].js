
import { SITE_NAME, SITE_ORIGIN, escapeHtml, extractEmbedSrc, videoSegment, videoPath, videoUrl, metaDescription, loadVideos, cleanTitle } from "../_lib/videos.js";

// Keep the <title> tag at 70 characters or less (Bing flags longer titles).
// The full title still appears in the H1, Open Graph and schema.
function pageTitle(title) {
  const suffix = " | " + SITE_NAME;
  const full = title + suffix;
  if (full.length <= 70) return full;
  if (title.length <= 70) return title;

  // Titles often mix Arabic + the full English name. The Arabic part alone
  // (with the site name) usually fits and reads better than a cut-off title.
  const latinAt = title.search(/[A-Za-z]/);
  if (latinAt > 0) {
    const arabicPart = title.slice(0, latinAt).replace(/[\s|،,:؛-]+$/u, "").trim();
    if (arabicPart.length >= 25 && (arabicPart + suffix).length <= 70) {
      return arabicPart + suffix;
    }
    const latinPart = title.slice(latinAt).trim();
    if (arabicPart.length < 25 && (latinPart + suffix).length <= 70) {
      return latinPart + suffix;
    }
  }

  // Fallback: cut at the last space before the limit, never mid-word.
  let cut = title.slice(0, 70);
  const lastSpace = cut.lastIndexOf(" ");
  if (lastSpace > 40) cut = cut.slice(0, lastSpace);
  return cut.replace(/[\s|،,:؛-]+$/u, "").trim();
}

function notFound() {
  return new Response(`<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="robots" content="noindex"><title>الفيديو مش موجود | ${SITE_NAME}</title></head>
<body style="font-family:system-ui;background:#0f1115;color:#fff;text-align:center;padding:60px 20px">
<h1>الفيديو ده مش موجود</h1><p>ممكن يكون اتحذف أو الرابط غلط.</p>
<p><a href="/" style="color:#4da3ff">ارجع للصفحة الرئيسية</a></p></body></html>`,
    { status: 404, headers: { "content-type": "text/html; charset=utf-8" } });
}

export async function onRequestGet(context) {
  let segment = context.params.slug || "";
  try { segment = decodeURIComponent(segment); } catch (e) {}

  let videos;
  try { videos = await loadVideos(context); } catch (e) { return notFound(); }

  let index = videos.findIndex(v => String(v.slug || "").toLowerCase() === segment.toLowerCase() && segment !== "");
  if (index === -1) {
    const match = segment.match(/^(\d+)(?:-|$)/);
    if (match) index = Number(match[1]);
  }
  const video = videos[index];
  if (!video) return notFound();

  // One canonical URL per video: redirect any other form of the link to it
  if (segment !== videoSegment(video, index)) {
    return Response.redirect(videoUrl(video, index), 301);
  }

  const title = cleanTitle(video.title) || "فيديو";
  const docTitle = pageTitle(title);
  const desc = metaDescription(video);
  const canonical = videoUrl(video, index);
  const thumb = String(video.thumbnail || "").trim();
  const embed = extractEmbedSrc(video.embedUrl);

  const related = videos
    .map((v, i) => ({ v, i }))
    .filter(x => x.i !== index)
    .sort((a, b) => {
      const sameA = (a.v.category || "") === (video.category || "") && video.category ? 0 : 1;
      const sameB = (b.v.category || "") === (video.category || "") && video.category ? 0 : 1;
      return sameA - sameB || b.i - a.i;
    })
    .slice(0, 12);

  const schema = {
    "@context": "https://schema.org",
    "@type": "VideoObject",
    "name": title,
    "description": desc,
    "embedUrl": embed,
    "url": canonical
  };
  if (thumb) schema.thumbnailUrl = [thumb];
  if (video.date) schema.uploadDate = String(video.date);

  const relatedHtml = related.map(({ v, i }) => `
    <a class="rel-card" href="${videoPath(v, i)}">
      <span class="rel-thumb">${v.thumbnail ? `<img src="${escapeHtml(v.thumbnail)}" alt="${escapeHtml(cleanTitle(v.title))}" loading="lazy" onerror="this.remove()">` : ""}<span class="play">▶</span></span>
      <h3 class="rel-title">${escapeHtml(cleanTitle(v.title))}</h3>
    </a>`).join("");

  const html = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${escapeHtml(docTitle)}</title>
<meta name="description" content="${escapeHtml(desc)}">
<link rel="canonical" href="${canonical}">
<meta name="robots" content="index, follow">
<meta property="og:type" content="video.other">
<meta property="og:site_name" content="${SITE_NAME}">
<meta property="og:title" content="${escapeHtml(title)}">
<meta property="og:description" content="${escapeHtml(desc)}">
<meta property="og:url" content="${canonical}">
${thumb ? `<meta property="og:image" content="${escapeHtml(thumb)}">` : ""}
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${escapeHtml(title)}">
<meta name="twitter:description" content="${escapeHtml(desc)}">
${thumb ? `<meta name="twitter:image" content="${escapeHtml(thumb)}">` : ""}
<meta name="theme-color" content="#0f1115">
<link rel="icon" href="/icon.svg" type="image/svg+xml">
<link rel="manifest" href="/manifest.webmanifest">
<link rel="apple-touch-icon" href="/icon-192.png">
<script type="application/ld+json">${JSON.stringify(schema).replace(/</g, "\\u003c")}</script>
<style>
*{box-sizing:border-box}body{margin:0;font-family:system-ui,-apple-system,"Segoe UI",Tahoma,Arial,sans-serif;background:#0f1115;color:#f2f4f8}
a{color:inherit;text-decoration:none}
.header{background:#161a21;border-bottom:1px solid #232833;position:sticky;top:0;z-index:10}
.header-inner{max-width:1100px;margin:auto;padding:14px 16px;display:flex;align-items:center;gap:16px}
.logo{font-size:22px;font-weight:800}.logo-icon{color:#e50914}
.container{max-width:1100px;margin:auto;padding:18px 16px 40px}
.crumbs{font-size:14px;color:#9aa4b2;margin-bottom:12px}.crumbs a{color:#4da3ff}
.player-wrap{position:relative;width:100%;aspect-ratio:16/9;background:#000;border-radius:14px;overflow:hidden}
.player-wrap iframe{position:absolute;inset:0;width:100%;height:100%;border:0}
h1{font-size:24px;line-height:1.5;margin:18px 0 10px}
.meta{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:14px}
.badge{background:#232833;color:#cfd6e1;padding:4px 12px;border-radius:999px;font-size:13px}
.share-btn{background:#e50914;color:#fff;border:0;padding:8px 16px;border-radius:999px;cursor:pointer;font-size:14px;font-family:inherit}
.desc{color:#c7cedb;line-height:1.9;white-space:pre-line}
h2{font-size:20px;margin:34px 0 14px}
.rel-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:16px}
.rel-card{background:#161a21;border:1px solid #232833;border-radius:14px;overflow:hidden;display:block}
.rel-thumb{position:relative;display:block;aspect-ratio:16/9;background:#232833}
.rel-thumb img{width:100%;height:100%;object-fit:cover;display:block}
.play{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:34px;color:#fff;text-shadow:0 2px 10px rgba(0,0,0,.7)}
.rel-title{display:block;padding:12px;font-size:15px;line-height:1.6;margin:0;font-weight:600}
.footer{text-align:center;color:#9aa4b2;padding:24px 16px;border-top:1px solid #232833;font-size:14px}
</style>
</head>
<body>
<header class="header"><div class="header-inner">
<a class="logo" href="/"><span class="logo-icon">▶</span> ${SITE_NAME}</a>
</div></header>
<main class="container">
<nav class="crumbs"><a href="/">الرئيسية</a>${video.category ? ` › ${escapeHtml(video.category)}` : ""} › ${escapeHtml(title)}</nav>
<div class="player-wrap"><iframe src="${escapeHtml(embed)}" title="${escapeHtml(title)}" allowfullscreen allow="autoplay; fullscreen; picture-in-picture; encrypted-media" referrerpolicy="strict-origin-when-cross-origin"></iframe></div>
<h1>${escapeHtml(title)}</h1>
<div class="meta">
${video.category ? `<span class="badge">${escapeHtml(video.category)}</span>` : ""}
<button class="share-btn" id="shareBtn">نسخ رابط الفيديو</button>
</div>
${video.description ? `<p class="desc">${escapeHtml(video.description)}</p>` : ""}
${related.length ? `<h2>فيديوهات تانية ممكن تعجبك</h2><div class="rel-grid">${relatedHtml}</div>` : ""}
</main>
<footer class="footer">${SITE_NAME} · موقع لمشاهدة الفيديوهات، لا نطلب كلمات سر أو بيانات دفع</footer>
<script>
document.getElementById("shareBtn").addEventListener("click", async function () {
  try { await navigator.clipboard.writeText(location.href); this.textContent = "اتنسخ الرابط ✓"; }
  catch (e) { prompt("انسخ الرابط:", location.href); }
  setTimeout(() => this.textContent = "نسخ رابط الفيديو", 2000);
});
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  navigator.serviceWorker.register("/sw.js").catch(() => {});
}
</script>
</body>
</html>`;

  return new Response(html, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "public, max-age=60"
    }
  });
}
