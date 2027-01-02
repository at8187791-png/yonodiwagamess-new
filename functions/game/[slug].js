export async function onRequest({ request, params }) {
  const slug = String(params.slug || "").trim();

  if (!slug) {
    return new Response("Game not found", { status: 404 });
  }

  const newUrl = new URL(request.url);
  newUrl.pathname = "/" + encodeURIComponent(slug);
  newUrl.search = "";

  return Response.redirect(newUrl.toString(), 301);
}
