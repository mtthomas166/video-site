
import { SITE_ORIGIN, escapeHtml, videoUrl, loadVideos, cleanTitle } from "./_lib/videos.js";

export async function onRequestGet(context) {
  let videos = [];
  try { videos = await loadVideos(context); } catch (e) {}

  const urls = [{
    loc: SITE_ORIGIN + "/",
    lastmod: new Date().toISOString().slice(0, 10),
    changefreq: "daily",
    priority: "1.0"
  }];

  videos.forEach((video, i) => {
    urls.push({
      loc: videoUrl(video, i),
      lastmod: video.date ? String(video.date).slice(0, 10) : null,
      changefreq: "weekly",
      priority: "0.8",
      image: String(video.thumbnail || "").trim() || null,
      title: cleanTitle(video.title)
    });
  });

  const body = urls.map(u => `  <url>
    <loc>${escapeHtml(u.loc)}</loc>${u.lastmod ? `\n    <lastmod>${u.lastmod}</lastmod>` : ""}
    <changefreq>${u.changefreq}</changefreq>
    <priority>${u.priority}</priority>${u.image ? `
    <image:image>
      <image:loc>${escapeHtml(u.image)}</image:loc>
      <image:title>${escapeHtml(u.title)}</image:title>
    </image:image>` : ""}
  </url>`).join("\n");

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${body}
</urlset>`;

  return new Response(xml, {
    headers: {
      "content-type": "application/xml; charset=utf-8",
      "cache-control": "public, max-age=300"
    }
  });
}
