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

  // Sirf purane Blogger URLs handle karo:
  // /2026/12/download-diwa-vip-app-features-android.html

  const match = url.pathname.match(
    /^\/\d{4}\/\d{1,2}\/(.+)\.html$/i
  );

  if (!match) {
    return context.next();
  }

  if (request.method !== "GET" || !env.DB) {
    return new Response("Page not found", { status: 404 });
  }

  const oldSlug = normalizeSlug(match[1]);
  const cleanedSlug = cleanOldTitle(match[1]);

  try {
    const result = await env.DB.prepare(
      "SELECT slug, name FROM games WHERE status = 'published'"
    ).all();

    const games = result.results || [];

    // 1. Exact slug match
    let selected = games.find(
      game => normalizeSlug(game.slug) === oldSlug
    );

    // 2. Game slug old Blogger URL ke andar ho
    if (!selected) {
      selected = games.find(game => {
        const gameSlug = normalizeSlug(game.slug);
        return gameSlug && (
          oldSlug.includes(gameSlug) ||
          cleanedSlug === gameSlug
        );
      });
    }

    // 3. Game name se match
    if (!selected) {
      selected = games.find(game => {
        const nameSlug = normalizeSlug(game.name);
        return nameSlug && (
          cleanedSlug === nameSlug ||
          cleanedSlug.includes(nameSlug)
        );
      });
    }

    if (!selected || !selected.slug) {
      return new Response("Article not found", {
        status: 404,
        headers: {
          "Content-Type": "text/plain; charset=utf-8"
        }
      });
    }

    // Purane Blogger URL se naye game article par 301 redirect
    const newUrl = new URL(
      "/game/" + encodeURIComponent(selected.slug),
      url.origin
    );

    return Response.redirect(newUrl.toString(), 301);

  } catch (error) {
    return new Response("Unable to load article", {
      status: 500
    });
  }
}
