export async function onRequest({ request, env, params }) {
  const slug = String(params?.slug || "").trim();

  if (!slug || !env?.ASSETS) {
    return new Response("Game not found", { status: 404 });
  }

  const target = new URL("/game.html", request.url);
  target.searchParams.set("slug", slug);

  return env.ASSETS.fetch(
    new Request(target.toString(), request)
  );
}
