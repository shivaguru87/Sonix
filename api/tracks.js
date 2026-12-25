import { neon } from "@neondatabase/serverless";
import { del } from "@vercel/blob";

function getSql() {
  const url = process.env.SONIX_DB_DATABASE_URL || process.env.SONIX_DB_POSTGRES_URL || process.env.DATABASE_URL;
  if (!url) throw new Error("Database URL env var is missing");
  return neon(url);
}

function isFounder(req) {
  const expected = process.env.FOUNDER_ADMIN_KEY;
  if (!expected) return false;
  const given = req.headers["x-founder-key"] || "";
  return given === expected;
}

export default async function handler(req, res) {
  const sql = getSql();

  try {
    // GET is public for catalog; ?verify=1 checks Founder key
    if (req.method === "GET") {
      if (req.query.verify === "1") {
        return res.status(isFounder(req) ? 200 : 401).json({ ok: isFounder(req) });
      }
      const rows = await sql`SELECT * FROM tracks ORDER BY created_at DESC`;
      return res.status(200).json({ tracks: rows });
    }

    if (req.method === "POST") {
      if (!isFounder(req)) {
        return res.status(401).json({ error: "Unauthorized: Founder key required." });
      }

      const {
        title, audio_url, cover_url = null, track_type = "song",
        primary_section = "work", category, mood = "Calm",
        language = "Instrumental", has_vocals = false, bpm = 110,
        duration_sec = 0, download_price_pi = 0.1, master_hash
      } = req.body || {};

      if (!title || !audio_url || !category) {
        return res.status(400).json({ error: "Title, audio file, and category are required." });
      }

      const existing = await sql`SELECT id FROM tracks WHERE id LIKE 'SNX-%'`;
      let maxNum = 0;
      for (const row of existing) {
        const n = parseInt(row.id.replace("SNX-", ""), 10);
        if (!Number.isNaN(n) && n > maxNum) maxNum = n;
      }
      const nextId = `SNX-${String(maxNum + 1).padStart(3, "0")}`;

      const [created] = await sql`
        INSERT INTO tracks (
          id, title, media_type, audio_url, cover_url, track_type, primary_section, category,
          mood, language, has_vocals, bpm, duration_sec, download_price_pi, master_hash, is_active
        ) VALUES (
          ${nextId}, ${title}, 'audio', ${audio_url}, ${cover_url || null}, ${track_type}, ${primary_section}, ${category},
          ${mood}, ${language}, ${Boolean(has_vocals)}, ${Number(bpm) || 110}, ${Number(duration_sec) || 0},
          ${Math.max(0.1, Number(download_price_pi) || 0.1)}, ${master_hash || "pending"}, TRUE
        )
        RETURNING *
      `;
      return res.status(201).json({ track: created });
    }

    // PATCH: Add or replace cover_url on any existing track
    if (req.method === "PATCH") {
      if (!isFounder(req)) {
        return res.status(401).json({ error: "Unauthorized: Founder key required." });
      }
      const { id, cover_url } = req.body || {};
      if (!id) return res.status(400).json({ error: "Track id is required" });

      const [updated] = await sql`
        UPDATE tracks
        SET cover_url = ${cover_url || null}
        WHERE id = ${id}
        RETURNING *
      `;
      if (!updated) return res.status(404).json({ error: "Track not found" });
      return res.status(200).json({ track: updated });
    }

    if (req.method === "DELETE") {
      if (!isFounder(req)) {
        return res.status(401).json({ error: "Unauthorized: Founder key required." });
      }

      const id = req.query.id;
      if (!id) return res.status(400).json({ error: "Track id is required" });

      const [existing] = await sql`SELECT audio_url, cover_url FROM tracks WHERE id = ${id}`;
      if (!existing) return res.status(404).json({ error: "Track not found" });

      await sql`DELETE FROM tracks WHERE id = ${id}`;
      for (const blobUrl of [existing.audio_url, existing.cover_url]) {
        if (blobUrl && blobUrl.includes("blob.vercel-storage.com")) {
          try { await del(blobUrl); } catch (e) { console.warn("Blob delete skipped:", e.message); }
        }
      }
      return res.status(200).json({ deleted: id });
    }

    return res.status(405).json({ error: "Method not allowed" });
  } catch (err) {
    console.error("Tracks API error:", err);
    return res.status(500).json({ error: err.message || "Server error" });
  }
}
