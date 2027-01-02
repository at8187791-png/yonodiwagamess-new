export async function onRequest(context) {
  const { request, env, params } = context;

  const slug = String(params.slug || "").trim();

  if (!slug) {
    return new Response("Game not found", { status: 404 });
  }

  // Keep existing HTML pages working
  if (slug.includes(".")) {
    return env.ASSETS.fetch(request);
  }

  // Load game.html with the requested slug
  const target = new URL("/game.html", request.url);
  target.searchParams.set("slug", slug);

  return env.ASSETS.fetch(
    new Request(target.toString(), request)
  );
}
