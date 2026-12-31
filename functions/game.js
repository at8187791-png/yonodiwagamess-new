function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

function getCategoryInfo(game) {
  const raw = String(
    game.category_slug || game.family || game.category || ""
  ).toLowerCase();

  if (raw.includes("diwa")) {
    return {
      label: "Diwa Games",
      url: "https://yonodiwagamess.com/?category=diwa#games"
    };
  }

  if (raw.includes("yono")) {
    return {
      label: "Yono Games",
      url: "https://yonodiwagamess.com/?category=yono#games"
    };
  }

  return {
    label: "Games",
    url: "https://yonodiwagamess.com/#games"
  };
}

function makeBreadcrumbSchema(game, canonical) {
  const category = getCategoryInfo(game);

  return JSON.stringify({
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    "itemListElement": [
      {
        "@type": "ListItem",
        "position": 1,
        "name": "Home",
        "item": "https://yonodiwagamess.com/"
      },
      {
        "@type": "ListItem",
        "position": 2,
        "name": category.label,
        "item": category.url
      },
      {
        "@type": "ListItem",
        "position": 3,
        "name": String(game.name || "Game"),
        "item": canonical
      }
    ]
  });
}

export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);

  // Redirect old query URL to clean URL
  const oldSlug = url.searchParams.get("slug");

  if (
    request.method === "GET" &&
    url.pathname === "/game" &&
    oldSlug
  ) {
    return Response.redirect(
      `https://yonodiwagamess.com/game/${encodeURIComponent(oldSlug)}`,
      301
    );
  }

  const response = await context.next();

  if (request.method !== "GET" || !env.DB) {
    return response;
  }

  const match = url.pathname.match(/^\/game\/([^/]+)\/?$/);
  const slug = match ? decodeURIComponent(match[1]) : "";

  if (!slug) return response;

  try {
    const game = await env.DB.prepare(
      "SELECT * FROM games WHERE slug = ? AND status = 'published'"
    ).bind(slug).first();

    if (!game) return response;

    const contentType = response.headers.get("Content-Type") || "";

    if (!contentType.includes("text/html")) {
      return response;
    }

    let html = await response.text();

    const name = String(game.name || "Game");
    const canonical =
      `https://yonodiwagamess.com/game/${encodeURIComponent(game.slug)}`;

    const category = getCategoryInfo(game);

    const breadcrumb = `
<nav class="breadcrumb-nav" id="breadcrumbs" aria-label="Breadcrumb">
<ol>
<li><a href="/">Home</a></li>
<li><a href="${category.url}">${escapeHtml(category.label)}</a></li>
<li><span aria-current="page">${escapeHtml(name)}</span></li>
</ol>
</nav>`;

    if (html.includes('id="breadcrumbs"')) {
      html = html.replace(
        /<nav\b[^>]*id=(['"])breadcrumbs\1[^>]*>[\s\S]*?<\/nav>/i,
        breadcrumb
      );
    } else {
      html = html.replace(
        /<main\b[^>]*>/i,
        match => match + breadcrumb
      );
    }

    const schema = makeBreadcrumbSchema(game, canonical);

    html = html.replace(
      /<\/head>/i,
      `<script type="application/ld+json" id="breadcrumb-schema">${schema}</script>\n</head>`
    );

    html = html.replace(
      /<link\b(?=[^>]*rel=["']canonical["'])[^>]*>/i,
      `<link rel="canonical" href="${canonical}">`
    );

    const headers = new Headers(response.headers);
    headers.set("Content-Type", "text/html; charset=utf-8");

    return new Response(html, {
      status: response.status,
      headers
    });

  } catch (error) {
    console.error("Game page error:", error);
    return response;
  }
}
