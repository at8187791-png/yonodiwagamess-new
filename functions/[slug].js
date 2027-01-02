export async function onRequest(context) {
  const { request, env, params } = context;

  if (request.method !== "GET") {
    return new Response("Method not allowed", { status: 405 });
  }

  const slug = String(params.slug || "").trim();

  if (!slug || !env.DB || !env.ASSETS) {
    return new Response("Game not found", { status: 404 });
  }

  try {
    // Check game in D1 database
    const game = await env.DB.prepare(
      "SELECT slug FROM games WHERE slug = ? AND status = 'published'"
    ).bind(slug).first();

    if (!game) {
      return new Response("Game not found", { status: 404 });
    }

    // Load game.html with the game slug
    const target = new URL("/game.html", request.url);
    target.searchParams.set("slug", game.slug);

    return await env.ASSETS.fetch(
      new Request(target.toString(), request)
    );

  } catch (error) {
    return new Response("Server error", { status: 500 });
  }
}
