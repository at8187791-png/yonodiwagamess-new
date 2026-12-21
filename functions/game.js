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

  if (request.method !== "GET") {
    return context.next();
  }

  const slug = url.searchParams.get("slug");

  // /game without slug: return to games homepage
  if (!slug) {
    return Response.redirect(url.origin + "/", 302);
  }

  try {
    if (!env.DB) {
      throw new Error("D1 database binding DB is missing");
    }

    const game = await env.DB.prepare(
      "SELECT * FROM games WHERE slug = ? AND status = 'published'"
    ).bind(slug).first();

    if (!game) {
      return new Response(
        "Game not found. Please check the game slug.",
        {
          status: 404,
          headers: {
            "Content-Type": "text/plain; charset=utf-8",
            "Cache-Control": "no-store"
          }
        }
      );
    }

    // Fetch the existing game page design
    const assetURL = new URL("/game.html", url.origin);

    const assetRequest = new Request(assetURL.toString(), {
      method: "GET",
      headers: request.headers
    });

    const response = await context.next(assetRequest);

    if (!response.ok) {
      return new Response("Game page template could not be loaded.", {
        status: 500,
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "Cache-Control": "no-store"
        }
      });
    }

    const contentType = response.headers.get("content-type") || "";

    if (!contentType.includes("text/html")) {
      return response;
    }

    let html = await response.text();

    const name = String(game.name || "Game").trim();

    const title =
      name + " Download – Features, Bonus & App Guide | YonoDiwa Games";

    const description = String(
      game.short_description ||
      "Explore " + name +
      " app information, features and download details on YonoDiwa Games."
    ).replace(/\s+/g, " ").trim().slice(0, 155);

    const canonical =
      "https://yonodiwagamess.com/game?slug=" +
      encodeURIComponent(game.slug);

    const image = String(game.logo_url || game.image || "").trim();

    // Update title
    html = html.replace(
      /<title[^>]*>[\s\S]*?<\/title>/i,
      "<title>" + escapeHTML(title) + "</title>"
    );

    // Update meta tags
    function setMeta(name, content) {
      const tag =
        '<meta name="' + name +
        '" content="' + escapeHTML(content) + '">';

      const regex = new RegExp(
        "<meta\\s+[^>]*name=[\"']" + name + "[\"'][^>]*>",
        "i"
      );

      if (regex.test(html)) {
        html = html.replace(regex, tag);
      } else {
        html = html.replace("</head>", tag + "\n</head>");
      }
    }

    // Update Open Graph tags
    function setProperty(property, content) {
      const tag =
        '<meta property="' + property +
        '" content="' + escapeHTML(content) + '">';

      const regex = new RegExp(
        "<meta\\s+[^>]*property=[\"']" + property + "[\"'][^>]*>",
        "i"
      );

      if (regex.test(html)) {
        html = html.replace(regex, tag);
      } else {
        html = html.replace("</head>", tag + "\n</head>");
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
      '<link rel="canonical" id="page-canonical" href="' +
      escapeHTML(canonical) + '">';

    if (/id=["']page-canonical["']/i.test(html)) {
      html = html.replace(
        /<link\b(?=[^>]*id=["']page-canonical["'])[^>]*>/i,
        canonicalTag
      );
    } else {
      html = html.replace("</head>", canonicalTag + "\n</head>");
    }

    // Game-specific Article schema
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
        "name": "YonoDiwa Games"
      },
      "publisher": {
        "@type": "Organization",
        "name": "YonoDiwa Games",
        "url": "https://yonodiwagamess.com/"
      }
    };

    if (image) {
      schema.image = image;
    }

    if (game.created_at) {
      schema.datePublished = game.created_at;
    }

    if (game.updated_at || game.created_at) {
      schema.dateModified = game.updated_at || game.created_at;
    }

    const schemaTag =
      '<script type="application/ld+json" id="game-schema">' +
      safeJSON(schema) +
      '</script>';

    if (/id=["']game-schema["']/i.test(html)) {
      html = html.replace(
        /<script\b(?=[^>]*id=["']game-schema["'])[^>]*>[\s\S]*?<\/script>/i,
        schemaTag
      );
    } else {
      html = html.replace("</head>", schemaTag + "\n</head>");
    }

    const headers = new Headers(response.headers);

    headers.set("Content-Type", "text/html; charset=utf-8");
    headers.set("Cache-Control", "no-store");

    return new Response(html, {
      status: 200,
      headers
    });

  } catch (error) {
    console.error("Game page error:", error);

    return new Response("Game page temporarily unavailable.", {
      status: 500,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store"
      }
    });
  }
}
