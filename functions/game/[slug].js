export async function onRequest(context) {
  const { request, params } = context;
  const slug = params.slug;

  if (!slug) {
    return new Response("Game not found", { status: 404 });
  }

  const url = new URL(request.url);
  url.pathname = "/game.html";
  url.searchParams.set("slug", slug);

  return context.next(new Request(url, request));
}
