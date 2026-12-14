export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method;

    if (!["GET", "POST", "PUT", "DELETE"].includes(method)) {
      return json({ error: "Method not allowed" }, 405);
    }

    try {
      // ===== DANH SÁCH PHIM =====
      if (path === "/api/movies" && method === "GET") {
        const { results } = await env.DB.prepare(
          `SELECT * FROM movies ORDER BY rowid DESC`
        ).all();
        return json({ movies: results });
      }

      // ===== TẠO PHIM =====
      if (path === "/api/movies" && method === "POST") {
        const body = await request.json();
        const { id, title, cover, badge, description, genre, country, director, actors } = body;

        if (!id || !title) return json({ error: "Thiếu id hoặc title" }, 400);

        const year = body.year === undefined || body.year === null || body.year === ""
          ? null : parseInt(body.year, 10);

        await env.DB.prepare(
          `INSERT INTO movies (id, title, cover, badge, description, year, genre, country, director, actors)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).bind(id, title, cover || "", badge || "", description || "",
               year, genre || "", country || "", director || "", actors || "").run();

        return json({ success: true, id }, 201);
      }

      // ===== CHI TIẾT / SỬA / XÓA PHIM =====
      const movieMatch = path.match(/^\/api\/movies\/([^/]+)$/);

      if (movieMatch) {
        const movieId = movieMatch[1];

        if (method === "GET") {
          const movie = await env.DB.prepare(`SELECT * FROM movies WHERE id = ?`).bind(movieId).first();
          if (!movie) return json({ error: "Movie not found" }, 404);
          return json({ movie });
        }

        if (method === "PUT") {
          const body = await request.json();
          const existing = await env.DB.prepare(`SELECT id FROM movies WHERE id = ?`).bind(movieId).first();
          if (!existing) return json({ error: "Movie not found" }, 404);

          const fields = ["title", "cover", "badge", "description", "year", "genre", "country", "director", "actors"];
          const updates = [];
          const values = [];
          for (const f of fields) {
            if (body[f] !== undefined) {
              let v = body[f];
              if (f === "year") v = (v === "" || v === null) ? null : parseInt(v, 10);
              updates.push(`${f} = ?`);
              values.push(v);
            }
          }
          if (!updates.length) return json({ error: "Không có trường nào để cập nhật" }, 400);

          values.push(movieId);
          await env.DB.prepare(`UPDATE movies SET ${updates.join(", ")} WHERE id = ?`).bind(...values).run();
          return json({ success: true });
        }

        if (method === "DELETE") {
          const result = await env.DB.prepare(`DELETE FROM movies WHERE id = ?`).bind(movieId).run();
          if (result.meta.changes === 0) return json({ error: "Movie not found" }, 404);
          return json({ success: true });
        }
      }

      // ===== DANH SÁCH TẬP =====
      const episodesMatch = path.match(/^\/api\/movies\/([^/]+)\/episodes$/);
      if (episodesMatch) {
        const movieId = episodesMatch[1];

        if (method === "GET") {
          const movie = await env.DB.prepare(`SELECT id FROM movies WHERE id = ?`).bind(movieId).first();
          if (!movie) return json({ error: "Movie not found" }, 404);

          const { results } = await env.DB.prepare(
            `SELECT id, movie_id, episode_name, video_url, sort_order
             FROM episodes WHERE movie_id = ? ORDER BY sort_order ASC, id ASC`
          ).bind(movieId).all();
          return json({ episodes: results });
        }

        if (method === "POST") {
          const body = await request.json();
          const { episode_name, video_url, sort_order } = body;
          if (!episode_name || !video_url) return json({ error: "Thiếu episode_name hoặc video_url" }, 400);

          const movie = await env.DB.prepare(`SELECT id FROM movies WHERE id = ?`).bind(movieId).first();
          if (!movie) return json({ error: "Movie not found" }, 404);

          const result = await env.DB.prepare(
            `INSERT INTO episodes (movie_id, episode_name, video_url, sort_order)
             VALUES (?, ?, ?, ?)`
          ).bind(movieId, episode_name, video_url, sort_order || 0).run();

          return json({ success: true, id: result.meta.last_row_id }, 201);
        }
      }

      // ===== SỬA / XÓA TẬP =====
      const episodeMatch = path.match(/^\/api\/episodes\/(\d+)$/);
      if (episodeMatch) {
        const epId = parseInt(episodeMatch[1], 10);

        if (method === "PUT") {
          const body = await request.json();
          const existing = await env.DB.prepare(`SELECT id FROM episodes WHERE id = ?`).bind(epId).first();
          if (!existing) return json({ error: "Episode not found" }, 404);

          const fields = ["episode_name", "video_url", "sort_order"];
          const updates = [];
          const values = [];
          for (const f of fields) {
            if (body[f] !== undefined) {
              updates.push(`${f} = ?`);
              values.push(body[f]);
            }
          }
          if (!updates.length) return json({ error: "Không có trường nào để cập nhật" }, 400);

          values.push(epId);
          await env.DB.prepare(`UPDATE episodes SET ${updates.join(", ")} WHERE id = ?`).bind(...values).run();
          return json({ success: true });
        }

        if (method === "DELETE") {
          const result = await env.DB.prepare(`DELETE FROM episodes WHERE id = ?`).bind(epId).run();
          if (result.meta.changes === 0) return json({ error: "Episode not found" }, 404);
          return json({ success: true });
        }
      }

      // ===== TỆP TĨNH =====
      if (env.ASSETS) return env.ASSETS.fetch(request);

      return json({ error: "Not found" }, 404);
    } catch (error) {
      return json({ error: "Internal server error", message: error.message }, 500);
    }
  }
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    }
  });
}