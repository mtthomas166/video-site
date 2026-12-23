
export const SITE_NAME = "فيديوهاتي";
export const SITE_ORIGIN = "https://videohaty.dpdns.org";

export function escapeHtml(text) {
  return String(text || "")
    .replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;").replaceAll("'", "&#39;");
}

export function extractEmbedSrc(value) {
  const text = String(value || "").trim();
  const match = text.match(/<iframe[^>]*\ssrc=["']([^"']+)["']/i);
  return match ? match[1] : text;
}


// Titles are often pasted from file names, e.g. "مسلسل ليلى الحلقة 1 .mp4"
export function cleanTitle(title) {
  return String(title || "")
    .replace(/\.(mp4|mkv|avi|mov|webm|m4v|flv|wmv)\b/gi, " ")
    .replace(/_/g, " ")
    .replace(/\s+/g, " ")
    .replace(/[\s.\-_]+$/g, "")
    .trim();
}

export function slugify(title) {
  return cleanTitle(title)
    .toLowerCase()
    .replace(/[\u064B-\u0652]/g, "")
    .replace(/[^\u0600-\u06FFa-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");
}

export function videoSegment(video, index) {
  const custom = String(video.slug || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  if (custom) return custom;
  return index + "-" + (slugify(video.title) || "video");
}

export function videoPath(video, index) {
  return "/video/" + encodeURIComponent(videoSegment(video, index));
}

export function videoUrl(video, index) {
  return SITE_ORIGIN + videoPath(video, index);
}

export function metaDescription(video) {
  const desc = String(video.description || "").trim().replace(/\s+/g, " ");
  const fallback = "شاهد " + (cleanTitle(video.title) || "الفيديو") + " مترجم بجودة عالية على موقع فيديوهاتي، مع إشعارات عند نزول حلقات جديدة.";
  const text = desc || fallback;
  return text.length > 160 ? text.slice(0, 157).trim() + "..." : text;
}

export async function loadVideos(context) {
  const url = new URL("/videos.json", context.request.url);
  const res = await context.env.ASSETS.fetch(new Request(url));
  if (!res.ok) throw new Error("videos.json HTTP " + res.status);
  const data = await res.json();
  return Array.isArray(data) ? data : [];
}
