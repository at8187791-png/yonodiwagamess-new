function escapeHTML(value = "") {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function safeJSON(data) {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);

  // Only process public game detail pages
  if (
    request.method !== "GET" ||
    url.pathname !== "/game" ||
    !url.searchParams.get("slug")
  ) {
    return context.next();
  }

  try {
    const slug = url.searchParams.get("slug");

    // Fetch published game from D1
    const game = await env.DB.prepare(
      "SELECT * FROM games WHERE slug = ? AND status = 'published'"
    ).bind(slug).first();

    if (!game) {
      return new Response("Game not found", {
        status: 404,
        headers: { "Content-Type": "text/plain; charset=utf-8" }
      });
    }

    // Load existing game.html design
    const pageURL = new URL(request.url);
    pageURL.pathname = "/game.html";

    const pageRequest = new Request(pageURL.toString(), request);
    const response = await context.next(pageRequest);

    if (!response.ok) return response;

    const contentType = response.headers.get("content-type") || "";

    if (!contentType.includes("text/html")) return response;

    let html = await response.text();

    const name = String(game.name || "Game").trim();

    const title =
      `${name} Download – Features, Bonus & App Guide | YonoDiwa Games`;

    const description = String(
      game.short_description ||
      `${name} download, app information, features and latest details on YonoDiwa Games.`
    ).replace(/\s+/g, " ").trim().slice(0, 155);

    const canonical =
      `https://yonodiwagamess.com/game?slug=${encodeURIComponent(game.slug)}`;

    const image = game.logo_url || "";

    // Update original HTML title
    html = html.replace(
      /<title[^>]*>[\s\S]*?<\/title>/i,
      `<title>${escapeHTML(title)}</title>`
    );

    function setMeta(name, content) {
      const escaped = escapeHTML(content);
      const regex = new RegExp(
        `<meta\\s+[^>]*name=["']${name}["'][^>]*>`,
        "i"
      );

      if (regex.test(html)) {
        html = html.replace(regex, `<meta name="${name}" content="${escaped}">`);
      } else {
        html = html.replace(
          /<\/head>/i,
          `<meta name="${name}" content="${escaped}"></head>`
        );
      }
    }

    function setProperty(property, content) {
      const escaped = escapeHTML(content);
      const regex = new RegExp(
        `<meta\\s+[^>]*property=["']${property}["'][^>]*>`,
        "i"
      );

      if (regex.test(html)) {
        html = html.replace(
          regex,
          `<meta property="${property}" content="${escaped}">`
        );
      } else {
        html = html.replace(
          /<\/head>/i,
          `<meta property="${property}" content="${escaped}"></head>`
        );
      }
    }

    setMeta("description", description);
    setMeta("robots", "index,follow,max-image-preview:large");
    setMeta("twitter:card", "summary_large_image");
    setMeta("twitter:title", title);
    setMeta("twitter:description", description);

    setProperty("og:type", "article");
    setProperty("og:site_name", "YonoDiwa Games");
    setProperty("og:title", title);
    setProperty("og:description", description);
    setProperty("og:url", canonical);

    if (image) {
      setMeta("twitter:image", image);
      setProperty("og:image", image);
    }

    // Update canonical URL
    const canonicalTag =
      `<link rel="canonical" href="${escapeHTML(canonical)}">`;

    if (/<link\s+[^>]*rel=["']canonical["'][^>]*>/i.test(html)) {
      html = html.replace(
        /<link\s+[^>]*rel=["']canonical["'][^>]*>/i,
        canonicalTag
      );
    } else {
      html = html.replace(/<\/head>/i, `${canonicalTag}</head>`);
    }

    // Add game-specific Article schema
    const schema = {
      "@context": "https://schema.org",
      "@type": "Article",
      "headline": title,
      "description": description,
      "mainEntityOfPage": canonical,
      "image": image ? [image] : undefined,
      "publisher": {
        "@type": "Organization",
        "name": "YonoDiwa Games",
        "url": "https://yonodiwagamess.com/"
      }
    };

    const schemaTag =
      `<script type="application/ld+json" id="server-game-schema">${safeJSON(schema)}</script>`;

    html = html.replace(
      /<\/head>/i,
      `${schemaTag}</head>`
    );

    const headers = new Headers(response.headers);
    headers.set("Content-Type", "text/html; charset=utf-8");
    headers.set("Cache-Control", "no-cache");

    return new Response(html, {
      status: response.status,
      statusText: response.statusText,
      headers
    });

  } catch (error) {
    return new Response("Game page temporarily unavailable.", {
      status: 500,
      headers: { "Content-Type": "text/plain; charset=utf-8" }
    });
  }
}
