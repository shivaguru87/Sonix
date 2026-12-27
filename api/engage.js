import { neon } from "@neondatabase/serverless";

function getSql() {
  const url = process.env.SONIX_DB_DATABASE_URL || process.env.SONIX_DB_POSTGRES_URL || process.env.DATABASE_URL;
  if (!url) throw new Error("Database URL env var is missing");
  return neon(url);
}

const ALLOWED = {
  listen: "listens",
  like: "likes",
  favorite_inc: "favorites",
  favorite_dec: "favorites",
  save: "saves",
  download: "downloads"
};

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  const sql = getSql();

  try {
    const { track_id, action, license, device_type } = req.body || {};
    if (!track_id || !ALLOWED[action]) {
      return res.status(400).json({ error: "Invalid track_id or action" });
    }

    const country = req.headers["x-vercel-ip-country"] || req.headers["cf-ipcountry"] || "Global";
    const region = req.headers["x-vercel-ip-country-region"] || "Unknown";

    let rows;
    if (action === "listen") {
      rows = await sql`UPDATE tracks SET listens = listens + 1 WHERE id = ${track_id} RETURNING *`;
    } else if (action === "like") {
      rows = await sql`UPDATE tracks SET likes = likes + 1 WHERE id = ${track_id} RETURNING *`;
    } else if (action === "favorite_inc") {
      rows = await sql`UPDATE tracks SET favorites = favorites + 1 WHERE id = ${track_id} RETURNING *`;
    } else if (action === "favorite_dec") {
      rows = await sql`UPDATE tracks SET favorites = GREATEST(0, favorites - 1) WHERE id = ${track_id} RETURNING *`;
    } else if (action === "save") {
      rows = await sql`UPDATE tracks SET saves = saves + 1 WHERE id = ${track_id} RETURNING *`;
    } else if (action === "download") {
      rows = await sql`UPDATE tracks SET downloads = downloads + 1 WHERE id = ${track_id} RETURNING *`;

      try {
        await sql`
          INSERT INTO download_events (track_id, country, region, device_type)
          VALUES (${track_id}, ${country}, ${region}, ${device_type || "Desktop"})
        `;
      } catch {}

      if (license?.code) {
        try {
          await sql`
            INSERT INTO track_licenses (code, track_id, title, price_pi, memo, txid, master_hash, country, region)
            VALUES (${license.code}, ${track_id}, ${license.title}, ${Number(license.pricePi) || 0.1}, ${license.memo}, ${license.txid}, ${license.hash || null}, ${country}, ${region})
            ON CONFLICT (code) DO NOTHING
          `;
        } catch {
          await sql`
            INSERT INTO track_licenses (code, track_id, title, price_pi, memo, txid, master_hash)
            VALUES (${license.code}, ${track_id}, ${license.title}, ${Number(license.pricePi) || 0.1}, ${license.memo}, ${license.txid}, ${license.hash || null})
            ON CONFLICT (code) DO NOTHING
          `;
        }
        try {
          await sql`
            INSERT INTO activity_log (event_type, track_id, track_title, details, country, region)
            VALUES ('license_issued', ${track_id}, ${license.title || track_id}, ${`${Number(license.pricePi) || 0.1} Pi • ${license.code}`}, ${country}, ${region})
          `;
        } catch {}
      }
    }

    if (!rows?.length) return res.status(404).json({ error: "Track not found" });
    return res.status(200).json({ track: rows[0] });
  } catch (err) {
    console.error("Engage API error:", err);
    return res.status(500).json({ error: err.message || "Server error" });
  }
}
