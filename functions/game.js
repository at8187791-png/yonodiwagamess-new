function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

function upsertMeta(html, key, value, tag) {
  const metaPattern = /<meta\b[^>]*>/gi;
  let found = false;

  html = html.replace(metaPattern, (existingTag) => {
    if (found) return existingTag;

    const keyMatch = existingTag.match(
      new RegExp(`\\b${key}\\s*=\\s*(["'])(.*?)\\1`, "i")
    );

    if (keyMatch && keyMatch[2].toLowerCase() === value.toLowerCase()) {
      found = true;
      return tag;
    }

    return existingTag;
  });

  if (!found) {
    html = html.replace(/<\/head>/i, `${tag}\n</head>`);
  }

  return html;
}

function upsertCanonical(html, canonical) {
  const tag = `<link rel="canonical" href="${escapeHtml(canonical)}">`;

  const pattern =
    /<link\b(?=[^>]*\brel\s*=\s*(["'])canonical\1)[^>]*>/i;

  return pattern.test(html)
    ? html.replace(pattern, tag)
    : html.replace(/<\/head>/i, `${tag}\n</head>`);
}

function safeImageUrl(value, origin) {
  if (!value) return "";

  try {
    const imageUrl = new URL(value, origin);

    return ["https:", "http:"].includes(imageUrl.protocol)
      ? imageUrl.href
      : "";
  } catch {
    return "";
  }
}

function makeArticleSchema(game, title, description, canonical, image) {
  const schema = {
    "@context": "https://schema.org",
    "@type": "Article",
    "headline": title,
    "description": description,
    "inLanguage": "en",
    "mainEntityOfPage": {
      "@type": "WebPage",
      "@id": canonical
    },
    "author": {
      "@type": "Organization",
      "name": "YonoDiwa Games",
      "url": "https://yonodiwagamess.com/"
    },
    "publisher": {
      "@type": "Organization",
      "name": "YonoDiwa Games",
      "url": "https://yonodiwagamess.com/"
    }
  };

  if (image) {
    schema.image = [image];
  }

  const published = game.created_at
    ? new Date(game.created_at)
    : null;

  const modified = game.updated_at || game.created_at
    ? new Date(game.updated_at || game.created_at)
    : null;

  if (published && !Number.isNaN(published.getTime())) {
    schema.datePublished = published.toISOString();
  }

  if (modified && !Number.isNaN(modified.getTime())) {
    schema.dateModified = modified.toISOString();
  }

  return JSON.stringify(schema).replace(/</g, "\\u003c");
}
export async function onRequest(context) {
  const { request, env } = context;

  const pageResponse = await context.next();

  if (request.method !== "GET") {
    return pageResponse;
  }

  const url = new URL(request.url);

  // URL se slug read karo
  let slug = url.searchParams.get("slug");

  // Example: /game/money-rummy
  if (!slug) {
    const pathMatch = url.pathname.match(/^\/game\/([^/]+)\/?$/);

    if (pathMatch) {
      try {
        slug = decodeURIComponent(pathMatch[1]);
      } catch {
        slug = pathMatch[1];
      }
    }
  }

  if (!slug || !env.DB) {
    return pageResponse;
  }

  const safeFallback = pageResponse.clone();

  try {
    const game = await env.DB.prepare(
      "SELECT * FROM games WHERE slug = ? AND status = 'published'"
    ).bind(slug).first();

    if (!game || !game.name || !game.slug) {
      return safeFallback;
    }

    const contentType =
      pageResponse.headers.get("Content-Type") || "";

    if (!contentType.toLowerCase().includes("text/html")) {
      return safeFallback;
    }

    let html = await pageResponse.text();

    const gameName = String(game.name).trim();

    const title =
      `${gameName} Download – Features & Game Information | YonoDiwa Games`;

    const rawDescription =
      game.description ||
      game.short_description ||
      game.full_description ||
      `Explore ${gameName} game information, features and download details on YonoDiwa Games.`;

    const description = String(rawDescription)
      .replace(/<[^>]*>/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 160);

    // New clean canonical URL
    const canonical =
      `https://yonodiwagamess.com/game/${encodeURIComponent(game.slug)}`;

    const image = safeImageUrl(
      game.image || game.logo_url,
      url.origin
    );

    // SEO Title
    html = html.replace(
      /<title\b[^>]*>[\s\S]*?<\/title>/i,
      `<title>${escapeHtml(title)}</title>`
    );

    // Meta Description
    html = upsertMeta(
      html,
      "name",
      "description",
      `<meta name="description" content="${escapeHtml(description)}">`
    );

    // Robots
    html = upsertMeta(
      html,
      "name",
      "robots",
      '<meta name="robots" content="index,follow,max-image-preview:large">'
    );

    // Canonical
    html = upsertCanonical(html, canonical);

    // Open Graph
    html = upsertMeta(
      html,
      "property",
      "og:type",
      '<meta property="og:type" content="article">'
    );

    html = upsertMeta(
      html,
      "property",
      "og:site_name",
      '<meta property="og:site_name" content="YonoDiwa Games">'
    );

    html = upsertMeta(
      html,
      "property",
      "og:title",
      `<meta property="og:title" content="${escapeHtml(title)}">`
    );

    html = upsertMeta(
      html,
      "property",
      "og:description",
      `<meta property="og:description" content="${escapeHtml(description)}">`
    );

    html = upsertMeta(
      html,
      "property",
      "og:url",
      `<meta property="og:url" content="${escapeHtml(canonical)}">`
    );

    if (image) {
      html = upsertMeta(
        html,
        "property",
        "og:image",
        `<meta property="og:image" content="${escapeHtml(image)}">`
      );
    }

    // Twitter metadata
    html = upsertMeta(
      html,
      "name",
      "twitter:card",
      '<meta name="twitter:card" content="summary_large_image">'
    );

    html = upsertMeta(
      html,
      "name",
      "twitter:title",
      `<meta name="twitter:title" content="${escapeHtml(title)}">`
    );

    html = upsertMeta(
      html,
      "name",
      "twitter:description",
      `<meta name="twitter:description" content="${escapeHtml(description)}">`
    );

    if (image) {
      html = upsertMeta(
        html,
        "name",
        "twitter:image",
        `<meta name="twitter:image" content="${escapeHtml(image)}">`
      );
    }

    // Article Schema
    const schema = makeArticleSchema(
      game,
      title,
      description,
      canonical,
      image
    );

    const schemaTag =
      `<script type="application/ld+json" id="game-schema">${schema}</script>`;

    const schemaPattern =
      /<script\b(?=[^>]*\bid\s*=\s*(["'])game-schema\1)[^>]*>[\s\S]*?<\/script>/i;

    html = schemaPattern.test(html)
      ? html.replace(schemaPattern, schemaTag)
      : html.replace(/<\/head>/i, `${schemaTag}\n</head>`);

    const headers = new Headers(pageResponse.headers);

    headers.set("Content-Type", "text/html; charset=utf-8");
    headers.set("Cache-Control", "no-store");

    return new Response(html, {
      status: pageResponse.status,
      statusText: pageResponse.statusText,
      headers
    });

  } catch (error) {
    return safeFallback;
  }
}
