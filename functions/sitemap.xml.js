export async function onRequest(context) {
  const { env } = context;
  const domain = "https://yonodiwagamess.com";

  try {
    const result = await env.DB.prepare(
      `SELECT slug, updated_at, created_at
       FROM games
       WHERE status = 'published'
       ORDER BY created_at DESC`
    ).all();

    const games = result.results || [];

    const staticPages = [
      `${domain}/`,
      `${domain}/about.html`,
      `${domain}/contact.html`,
      `${domain}/privacy.html`,
      `${domain}/disclaimer.html`
    ];

    const urls = staticPages.map(url => `
  <url>
    <loc>${url}</loc>
  </url>`);

    for (const game of games) {
      if (!game.slug) continue;

      const slug = encodeURIComponent(game.slug);

      urls.push(`
  <url>
    <loc>${domain}/game/${slug}</loc>
    <lastmod>${new Date(
      game.updated_at || game.created_at || Date.now()
    ).toISOString()}</lastmod>
  </url>`);
    }

    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join("")}
</urlset>`;

    return new Response(xml, {
      headers: {
        "Content-Type": "application/xml; charset=utf-8",
        "Cache-Control": "public, max-age=300"
      }
    });

  } catch (error) {
    console.error("Sitemap error:", error);

    return new Response("Sitemap generation failed", {
      status: 500
    });
  }
}
