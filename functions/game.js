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
  const raw = String(game.category_slug || game.family || game.category || "").toLowerCase();
  if (raw.includes("diwa")) return { label: "Diwa Games", url: "https://yonodiwagamess.com/?category=diwa#games" };
  if (raw.includes("yono")) return { label: "Yono Games", url: "https://yonodiwagamess.com/?category=yono#games" };
  return { label: "Games", url: "https://yonodiwagamess.com/#games" };
}

function makeBreadcrumbSchema(game, canonical) {
  const category = getCategoryInfo(game);
  return JSON.stringify({
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    "itemListElement": [
      { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://yonodiwagamess.com/" },
      { "@type": "ListItem", "position": 2, "name": category.label, "item": category.url },
      { "@type": "ListItem", "position": 3, "name": String(game.name || "Game"), "item": canonical }
    ]
  });
}

export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);

  // Redirect legacy query URLs to the single preferred clean URL.
  if (request.method === "GET" && url.pathname === "/game" && url.searchParams.has("slug")) {
    const oldSlug = url.searchParams.get("slug");
    if (oldSlug) {
      const target = new URL("/game/" + encodeURIComponent(oldSlug), url.origin);
      return new Response(null, { status: 301, headers: { Location: target.toString(), "Cache-Control": "public, max-age=3600" } });
    }
  }

  const response = await context.next();
  if (request.method !== "GET" || !env.DB) return response;

  const match = url.pathname.match(/^\/game\/([^/]+)\/?$/);
  const slug = match ? decodeURIComponent(match[1]) : null;
  if (!slug) return response;

  try {
    const game = await env.DB.prepare(
      "SELECT * FROM games WHERE slug = ? AND status = 'published'"
    ).bind(slug).first();
    if (!game) return response;

    const contentType = response.headers.get("Content-Type") || "";
    if (!contentType.includes("text/html")) return response;

    let html = await response.text();
    const name = String(game.name || "Game");
    const canonical = `https://yonodiwagamess.com/game/${encodeURIComponent(game.slug)}`;
    const category = getCategoryInfo(game);
    const breadcrumb = `<nav class="breadcrumb-nav" id="breadcrumbs" aria-label="Breadcrumb"><ol><li><a href="/">Home</a></li><li><a href="${category.url}">${escapeHtml(category.label)}</a></li><li><span aria-current="page">${escapeHtml(name)}</span></li></ol></nav>`;

    if (html.includes('id="breadcrumbs"')) {
      html = html.replace(/<nav\b[^>]*id=(['"])breadcrumbs\1[^>]*>[\s\S]*?<\/nav>/i, breadcrumb);
    } else {
      html = html.replace(/<main\b[^>]*>/i, tag => tag + breadcrumb);
    }

    const schemaTag = `<script type="application/ld+json" id="breadcrumb-schema">${makeBreadcrumbSchema(game, canonical)}</script>`;
    html = html.replace(/<\/head>/i, `${schemaTag}\n</head>`);

    const canonicalTag = `<link rel="canonical" href="${canonical}">`;
    if (/<link\b(?=[^>]*rel=["']canonical["'])[^>]*>/i.test(html)) {
      html = html.replace(/<link\b(?=[^>]*rel=["']canonical["'])[^>]*>/i, canonicalTag);
    } else {
      html = html.replace(/<\/head>/i, `${canonicalTag}\n</head>`);
    }

    const headers = new Headers(response.headers);
    headers.set("Content-Type", "text/html; charset=utf-8");
    return new Response(html, { status: response.status, headers });
  } catch (error) {
    console.error("Game SEO middleware error:", error);
    return response;
  }
}
