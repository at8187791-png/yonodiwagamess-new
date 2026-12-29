function normalizeSlug(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/\.html$/, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function cleanOldTitle(value) {
  return normalizeSlug(value)
    .replace(/(^|-)(download|app|features|android|ios|latest|new|game|games)(-|$)/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);

  const match = url.pathname.match(
    /^\/\d{4}\/\d{1,2}\/(.+)\.html$/i
  );

  if (!match) {
    return context.next();
  }

  if (request.method !== "GET" || !env.DB) {
    return context.next();
  }

  try {
    const oldSlug = normalizeSlug(match[1]);
    const cleanedSlug = cleanOldTitle(match[1]);

    const result = await env.DB.prepare(
      "SELECT slug, name FROM games WHERE status = 'published'"
    ).all();

    const games = result.results || [];

    let selected = games.find(game =>
      normalizeSlug(game.slug) === oldSlug
    );

    if (!selected) {
      selected = games.find(game => {
        const slug = normalizeSlug(game.slug);
        return slug && (
          cleanedSlug === slug ||
          cleanedSlug.startsWith(slug + "-")
        );
      });
    }

    if (!selected) {
      selected = games.find(game =>
        normalizeSlug(game.name) === cleanedSlug
      );
    }

    if (!selected) {
      return context.next();
    }

    const target = new URL(
      "/game/" + encodeURIComponent(selected.slug),
      url.origin
    );

    return Response.redirect(target.toString(), 301);

  } catch (error) {
    console.error("Old URL redirect error:", error);
    return context.next();
  }
}
