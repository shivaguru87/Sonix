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

async function logActivity(sql, eventType, trackId, trackTitle, details = "") {
  try {
    await sql`
      INSERT INTO activity_log (event_type, track_id, track_title, details)
      VALUES (${eventType}, ${trackId || null}, ${trackTitle || null}, ${details || null})
    `;
  } catch {}
}

export default async function handler(req, res) {
  const sql = getSql();

  try {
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

      const body = req.body || {};

      if (body.action === "restore") {
        const tracks = Array.isArray(body.tracks) ? body.tracks : [];
        const licenses = Array.isArray(body.licenses) ? body.licenses : [];
        let restoredTracks = 0;
        let restoredLicenses = 0;

        for (const t of tracks) {
          if (!t?.id || !t?.title || !t?.audio_url) continue;
          let inserted = [];
          try {
            inserted = await sql`
              INSERT INTO tracks (
                id, title, media_type, audio_url, cover_url, track_type, primary_section, category,
                mood, language, has_vocals, bpm, duration_sec, download_price_pi, master_hash, lyrics, is_active
              ) VALUES (
                ${t.id}, ${t.title}, ${t.media_type || "audio"}, ${t.audio_url}, ${t.cover_url || null},
                ${t.track_type || "song"}, ${t.primary_section || "work"}, ${t.category || "General"},
                ${t.mood || "Calm"}, ${t.language || "Instrumental"}, ${Boolean(t.has_vocals)},
                ${Number(t.bpm) || 110}, ${Number(t.duration_sec) || 0},
                ${Math.max(0.1, Number(t.download_price_pi) || 0.1)}, ${t.master_hash || "restored"}, ${t.lyrics || null}, TRUE
              )
              ON CONFLICT (id) DO NOTHING
              RETURNING id
            `;
          } catch {
            inserted = await sql`
              INSERT INTO tracks (
                id, title, media_type, audio_url, cover_url, track_type, primary_section, category,
                mood, language, has_vocals, bpm, duration_sec, download_price_pi, master_hash, is_active
              ) VALUES (
                ${t.id}, ${t.title}, ${t.media_type || "audio"}, ${t.audio_url}, ${t.cover_url || null},
                ${t.track_type || "song"}, ${t.primary_section || "work"}, ${t.category || "General"},
                ${t.mood || "Calm"}, ${t.language || "Instrumental"}, ${Boolean(t.has_vocals)},
                ${Number(t.bpm) || 110}, ${Number(t.duration_sec) || 0},
                ${Math.max(0.1, Number(t.download_price_pi) || 0.1)}, ${t.master_hash || "restored"}, TRUE
              )
              ON CONFLICT (id) DO NOTHING
              RETURNING id
            `;
          }
          if (inserted.length) restoredTracks += 1;
        }

        for (const l of licenses) {
          if (!l?.code || !l?.trackId) continue;
          try {
            const insertedLic = await sql`
              INSERT INTO track_licenses (track_id, code, memo, amount_pi, txid)
              VALUES (${l.trackId}, ${l.code}, ${l.memo || ""}, ${Number(l.pricePi) || 0.1}, ${l.txid || "restored"})
              ON CONFLICT (code) DO NOTHING
              RETURNING code
            `;
            if (insertedLic.length) restoredLicenses += 1;
          } catch {}
        }

        await logActivity(sql, "backup_restored", null, null, `${restoredTracks} tracks, ${restoredLicenses} licenses`);
        return res.status(200).json({ ok: true, restored_tracks: restoredTracks, restored_licenses: restoredLicenses });
      }

      const {
        title, audio_url, cover_url = null, track_type = "song",
        primary_section = "work", category, mood = "Calm",
        language = "Instrumental", has_vocals = false, bpm = 110,
        duration_sec = 0, download_price_pi = 0.1, master_hash, lyrics = null
      } = body;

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

      let created;
      try {
        [created] = await sql`
          INSERT INTO tracks (
            id, title, media_type, audio_url, cover_url, track_type, primary_section, category,
            mood, language, has_vocals, bpm, duration_sec, download_price_pi, master_hash, lyrics, is_active
          ) VALUES (
            ${nextId}, ${title}, 'audio', ${audio_url}, ${cover_url || null}, ${track_type}, ${primary_section}, ${category},
            ${mood}, ${language}, ${Boolean(has_vocals)}, ${Number(bpm) || 110}, ${Number(duration_sec) || 0},
            ${Math.max(0.1, Number(download_price_pi) || 0.1)}, ${master_hash || "pending"}, ${lyrics || null}, TRUE
          )
          RETURNING *
        `;
      } catch {
        [created] = await sql`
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
      }
      await logActivity(sql, "track_added", created.id, created.title, `${language} • ${track_type}`);
      return res.status(201).json({ track: created });
    }

    if (req.method === "PATCH") {
      if (!isFounder(req)) {
        return res.status(401).json({ error: "Unauthorized: Founder key required." });
      }
      const body = req.body || {};
      const { id } = body;
      if (!id) return res.status(400).json({ error: "Track id is required" });

      const [current] = await sql`SELECT * FROM tracks WHERE id = ${id}`;
      if (!current) return res.status(404).json({ error: "Track not found" });

      let updated;
      try {
        [updated] = await sql`
          UPDATE tracks
          SET
            title = ${body.title ?? current.title},
            track_type = ${body.track_type ?? current.track_type},
            primary_section = ${body.primary_section ?? current.primary_section},
            category = ${body.category ?? current.category},
            language = ${body.language ?? current.language},
            mood = ${body.mood ?? current.mood},
            bpm = ${body.bpm !== undefined ? Number(body.bpm) : current.bpm},
            duration_sec = ${body.duration_sec !== undefined ? Number(body.duration_sec) : current.duration_sec},
            download_price_pi = ${body.download_price_pi !== undefined ? Math.max(0.1, Number(body.download_price_pi)) : current.download_price_pi},
            has_vocals = ${body.has_vocals !== undefined ? Boolean(body.has_vocals) : current.has_vocals},
            lyrics = ${body.lyrics !== undefined ? body.lyrics : (current.lyrics ?? null)},
            cover_url = ${body.cover_url !== undefined ? body.cover_url : current.cover_url},
            audio_url = ${body.audio_url !== undefined ? body.audio_url : current.audio_url},
            master_hash = ${body.master_hash !== undefined ? body.master_hash : current.master_hash}
          WHERE id = ${id}
          RETURNING *
        `;
      } catch {
        [updated] = await sql`
          UPDATE tracks
          SET
            title = ${body.title ?? current.title},
            track_type = ${body.track_type ?? current.track_type},
            primary_section = ${body.primary_section ?? current.primary_section},
            category = ${body.category ?? current.category},
            language = ${body.language ?? current.language},
            mood = ${body.mood ?? current.mood},
            bpm = ${body.bpm !== undefined ? Number(body.bpm) : current.bpm},
            duration_sec = ${body.duration_sec !== undefined ? Number(body.duration_sec) : current.duration_sec},
            download_price_pi = ${body.download_price_pi !== undefined ? Math.max(0.1, Number(body.download_price_pi)) : current.download_price_pi},
            has_vocals = ${body.has_vocals !== undefined ? Boolean(body.has_vocals) : current.has_vocals},
            cover_url = ${body.cover_url !== undefined ? body.cover_url : current.cover_url},
            audio_url = ${body.audio_url !== undefined ? body.audio_url : current.audio_url},
            master_hash = ${body.master_hash !== undefined ? body.master_hash : current.master_hash}
          WHERE id = ${id}
          RETURNING *
        `;
      }
      await logActivity(sql, "track_updated", updated.id, updated.title, "Metadata/cover/lyrics updated");
      return res.status(200).json({ track: updated });
    }

    if (req.method === "DELETE") {
      if (!isFounder(req)) {
        return res.status(401).json({ error: "Unauthorized: Founder key required." });
      }

      const id = req.query.id;
      if (!id) return res.status(400).json({ error: "Track id is required" });

      const [existing] = await sql`SELECT id, title, audio_url, cover_url FROM tracks WHERE id = ${id}`;
      if (!existing) return res.status(404).json({ error: "Track not found" });

      await sql`DELETE FROM tracks WHERE id = ${id}`;
      await logActivity(sql, "track_deleted", existing.id, existing.title, "Removed from catalog");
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
