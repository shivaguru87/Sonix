import { neon } from "@neondatabase/serverless";

function getSql() {
  const url =
    process.env.SONIX_DB_DATABASE_URL ||
    process.env.SONIX_DB_POSTGRES_URL ||
    process.env.DATABASE_URL;
  if (!url) throw new Error("Database URL env var is missing");
  return neon(url);
}

function detectDevice(ua = "") {
  const s = String(ua).toLowerCase();
  if (/android/.test(s)) return "Android";
  if (/iphone|ipad|ipod/.test(s)) return "iOS";
  return "Desktop";
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const sql = getSql();

  try {
    const { session_id, track_id, is_playing, device_type } = req.body || {};
    if (!session_id || typeof session_id !== "string") {
      return res.status(400).json({ error: "session_id is required" });
    }

    const playing = Boolean(is_playing);
    const region =
      req.headers["x-vercel-ip-country"] ||
      req.headers["cf-ipcountry"] ||
      "Global";
    const subRegion = req.headers["x-vercel-ip-country-region"] || null;
    const device = ["Android", "iOS", "Desktop"].includes(device_type)
      ? device_type
      : detectDevice(req.headers["user-agent"]);

    // Record all-time unique app open once
    try {
      await sql`
        INSERT INTO app_sessions (session_id, device_type, country, region)
        VALUES (${session_id}, ${device}, ${region}, ${subRegion})
        ON CONFLICT (session_id) DO NOTHING
      `;
    } catch {}

    await sql`
      INSERT INTO live_listeners (session_id, track_id, is_playing, region, sub_region, device_type, updated_at)
      VALUES (${session_id}, ${track_id || null}, ${playing}, ${region}, ${subRegion}, ${device}, NOW())
      ON CONFLICT (session_id) DO UPDATE SET
        track_id = EXCLUDED.track_id,
        is_playing = EXCLUDED.is_playing,
        region = COALESCE(NULLIF(EXCLUDED.region, 'Global'), live_listeners.region),
        sub_region = COALESCE(EXCLUDED.sub_region, live_listeners.sub_region),
        device_type = EXCLUDED.device_type,
        updated_at = NOW()
    `;

    const activeRows = await sql`
      SELECT session_id, region
      FROM live_listeners
      WHERE is_playing = TRUE
        AND updated_at > NOW() - INTERVAL '45 seconds'
    `;

    const uniqueRegions = [
      ...new Set(activeRows.map((r) => r.region).filter(Boolean))
    ];
    const visibleRegions = uniqueRegions.slice(0, 4);
    const extraRegions = uniqueRegions.length - visibleRegions.length;
    const regions =
      extraRegions > 0
        ? `${visibleRegions.join(", ")} +${extraRegions}`
        : visibleRegions.join(", ");

    return res.status(200).json({
      live_count: activeRows.length,
      regions: regions || "No active listeners"
    });
  } catch (err) {
    console.error("Heartbeat API error:", err);
    return res.status(500).json({ error: err.message || "Server error" });
  }
}
