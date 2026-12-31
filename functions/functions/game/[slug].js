export async function onRequest(context) {
  const { request, params } = context;
  const slug = params.slug;

  if (!slug) {
    return new Response("Game not found", { status: 404 });
  }

  const url = new URL(request.url);
  const target = new URL("/game.html", url.origin);
  target.searchParams.set("slug", slug);

  return context.env.ASSETS.fetch(
    new Request(target.toString(), request)
  );
}
