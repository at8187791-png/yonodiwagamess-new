function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    }
  });
}

function makeSlug(name) {
  return String(name || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "game";
}

function isAdmin(request, env) {
  const password = env.ADMIN_PASSWORD;
  const auth = request.headers.get("Authorization") || "";

  return Boolean(password) && auth === `Bearer ${password}`;
}

export async function onRequest(context) {
  const { request, env } = context;
  const db = env.DB;
  const method = request.method;
  const url = new URL(request.url);

  if (!db) {
    return json({ error: "Database binding DB is missing." }, 500);
  }

  try {
    // PUBLIC: Show published games
    if (method === "GET" && url.searchParams.get("admin") !== "1") {
      const slug = url.searchParams.get("slug");

      if (slug) {
        const game = await db.prepare(
          "SELECT * FROM games WHERE slug = ? AND status = 'published'"
        ).bind(slug).first();

        if (!game) {
          return json({ error: "Game not found" }, 404);
        }

        return json({ game });
      }

      const result = await db.prepare(
        "SELECT * FROM games WHERE status = 'published' ORDER BY created_at DESC"
      ).all();

      return json({ games: result.results || [] });
    }

    // ADMIN AUTHENTICATION
    if (!isAdmin(request, env)) {
      return json({
        error: "Unauthorized. Admin password is incorrect."
      }, 401);
    }

    // ADMIN: Get all games
    if (method === "GET") {
      const result = await db.prepare(
        "SELECT * FROM games ORDER BY created_at DESC"
      ).all();

      return json({ games: result.results || [] });
    }

    // ADMIN: Add new game
    if (method === "POST") {
      const data = await request.json();

      if (!data.name) {
        return json({
          error: "Game name is required."
        }, 400);
      }

      const result = await db.prepare(`
        INSERT INTO games (
          name,
          slug,
          category_slug,
          logo_url,
          screenshot1_url,
          screenshot2_url,
          signup_bonus,
          min_withdrawal,
          apk_size,
          total_downloads,
          app_version,
          download_url,
          short_description,
          full_description,
          status
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).bind(
        data.name,
        makeSlug(data.name),
        data.category_slug || "",
        data.logo_url || "",
        data.screenshot1_url || "",
        data.screenshot2_url || "",
        data.signup_bonus || "",
        data.min_withdrawal || "",
        data.apk_size || "",
        data.total_downloads || "",
        data.app_version || "",
        data.download_url || "",
        data.short_description || "",
        data.full_description || "",
        data.status || "draft"
      ).run();

      return json({
        success: true,
        id: result.meta.last_row_id,
        message: "Game added successfully."
      }, 201);
    }

    // ADMIN: Update existing game
    if (method === "PUT") {
      const data = await request.json();

      if (!data.name) {
  return json({
    error: "Game name is required."
  }, 400);
}

const slug = makeSlug(data.name);

      if (!data.id) {
        return json({
          error: "Game ID is required."
        }, 400);
      }

      await db.prepare(`
        UPDATE games SET
          name = ?,
          slug = ?,
          category_slug = ?,
          logo_url = ?,
          screenshot1_url = ?,
          screenshot2_url = ?,
          signup_bonus = ?,
          min_withdrawal = ?,
          apk_size = ?,
          total_downloads = ?,
          app_version = ?,
          download_url = ?,
          short_description = ?,
          full_description = ?,
          status = ?,
          updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).bind(
        data.name,
        slug,
        data.category_slug || "",
        data.logo_url || "",
        data.screenshot1_url || "",
        data.screenshot2_url || "",
        data.signup_bonus || "",
        data.min_withdrawal || "",
        data.apk_size || "",
        data.total_downloads || "",
        data.app_version || "",
        data.download_url || "",
        data.short_description || "",
        data.full_description || "",
        data.status || "draft",
        data.id
      ).run();

      return json({
        success: true,
        message: "Game updated successfully."
      });
    }

    // ADMIN: Delete game
    if (method === "DELETE") {
      const id = url.searchParams.get("id");

      if (!id) {
        return json({
          error: "Game ID is required."
        }, 400);
      }

      await db.prepare(
        "DELETE FROM games WHERE id = ?"
      ).bind(id).run();

      return json({
        success: true,
        message: "Game deleted successfully."
      });
    }

    return json({
      error: "Method not allowed."
    }, 405);

  } catch (error) {
    return json({
      error: error.message || "Server error."
    }, 500);
  }
}
