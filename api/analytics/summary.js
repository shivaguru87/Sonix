import { neon } from "@neondatabase/serverless";

function getSql() {
  const url =
    process.env.SONIX_DB_DATABASE_URL ||
    process.env.SONIX_DB_POSTGRES_URL ||
    process.env.DATABASE_URL;
  if (!url) throw new Error("Database URL env var is missing");
  return neon(url);
}

export default async function handler(req, res) {
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const sql = getSql();

  try {
    const activeRows = await sql`
      SELECT session_id, region
      FROM live_listeners
      WHERE is_playing = TRUE
        AND updated_at > NOW() - INTERVAL '45 seconds'
    `;

    const trackRows = await sql`
      SELECT id, listens, likes, favorites, saves, downloads
      FROM tracks
    `;

    let subscribersCount = 0;
    try {
      const subRows = await sql`
        SELECT COUNT(*)::int AS cnt
        FROM activity_log
        WHERE event_type IN ('subscription_activated', 'pro_subscribed')
      `;
      subscribersCount = Number(subRows?.[0]?.cnt || 0);
    } catch {}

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
      regions: regions || "No active listeners",
      subscribers_count: subscribersCount,
      tracks: trackRows
    });
  } catch (err) {
    console.error("Analytics summary API error:", err);
    return res.status(500).json({ error: err.message || "Server error" });
  }
}
