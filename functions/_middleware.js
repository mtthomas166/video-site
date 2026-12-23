export async function onRequest(context) {
  const url = new URL(context.request.url);
  if (url.hostname === "video-site-3ju.pages.dev" || url.hostname === "www.videohaty.dpdns.org") {
    url.hostname = "videohaty.dpdns.org";
    url.protocol = "https:";
    return Response.redirect(url.toString(), 301);
  }
  return context.next();
}
