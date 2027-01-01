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
    const url = new URL(context.request.url);

  if (
    context.request.method === "GET" &&
    url.pathname === "/game" &&
    url.searchParams.has("slug")
  ) {
    const slug = url.searchParams.get("slug");

    if (slug) {
      const cleanUrl = new URL(
        "/game/" + encodeURIComponent(slug),
        url.origin
      );

      return Response.redirect(cleanUrl.toString(), 302);
    }
  }
  
  const { request, env } = context;
  const response = await context.next();

  if (request.method !== "GET" || !env.DB) {
    return response;
  }

  const currentUrl = new URL(request.url);

  let slug = currentUrl.searchParams.get("slug");

  const match = currentUrl.pathname.match(/^\/game\/([^/]+)\/?$/);

  if (!slug && match) {
    slug = decodeURIComponent(match[1]);
  }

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

    const schemaTag = `
<script type="application/ld+json" id="breadcrumb-schema">
${schema}
</script>`;

    html = html.replace(
      /<\/head>/i,
      `${schemaTag}\n</head>`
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
    return response;
  }
}
