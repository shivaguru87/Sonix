import { neon } from "@neondatabase/serverless";

const TOTAL_SONGS_BASELINE = 32;

function getSql() {
  const url =
    process.env.SONIX_DB_DATABASE_URL ||
    process.env.SONIX_DB_POSTGRES_URL ||
    process.env.DATABASE_URL;
  if (!url) throw new Error("Database URL env var is missing");
  return neon(url);
}

function formatRegionsLabel(codes) {
  const unique = [...new Set(codes.filter(Boolean))];
  const visible = unique.slice(0, 4);
  const extra = unique.length - visible.length;
  if (!unique.length) return "No active listeners";
  return extra > 0 ? `${visible.join(", ")} +${extra}` : visible.join(", ");
}

export default async function handler(req, res) {
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const sql = getSql();

  try {
    const activeRows = await sql`
      SELECT session_id, track_id, region, sub_region, device_type
      FROM live_listeners
      WHERE is_playing = TRUE
        AND updated_at > NOW() - INTERVAL '45 seconds'
    `;

    const tracks = await sql`
      SELECT id, title, language, track_type, listens, likes, favorites, saves, downloads, created_at
      FROM tracks
    `;

    const liveCountryMap = {};
    const liveDeviceMap = { Android: 0, iOS: 0, Desktop: 0 };
    for (const r of activeRows) {
      const c = (r.region || "Global").trim();
      liveCountryMap[c] = (liveCountryMap[c] || 0) + 1;
      const d = r.device_type || "Desktop";
      liveDeviceMap[d] = (liveDeviceMap[d] || 0) + 1;
    }

    let allSessions = [];
    try {
      allSessions = await sql`SELECT session_id, device_type, country, region FROM app_sessions`;
    } catch {}

    const allCountryMap = {};
    const allDeviceMap = { Android: 0, iOS: 0, Desktop: 0 };
    for (const s of allSessions) {
      const c = (s.country || "Global").trim();
      allCountryMap[c] = (allCountryMap[c] || 0) + 1;
      const d = s.device_type || "Desktop";
      allDeviceMap[d] = (allDeviceMap[d] || 0) + 1;
    }

    let licenses = [];
    try {
      licenses = await sql`
        SELECT code, track_id, title, price_pi, txid, country, region, created_at
        FROM track_licenses
      `;
    } catch {}

    const totalPiEarned = licenses.reduce((sum, l) => sum + (Number(l.price_pi) || 0), 0);
    const verifiedLicenses = licenses.filter((l) => l.txid && !String(l.txid).startsWith("pi_demo_tx_"));

    let downloadEvents = [];
    try {
      downloadEvents = await sql`SELECT track_id, country, region FROM download_events`;
    } catch {}

    const dlCountryMap = {};
    const dlRegionMap = {};
    for (const ev of downloadEvents) {
      const c = (ev.country || "Global").trim();
      const reg = (ev.region || "Unknown").trim();
      dlCountryMap[c] = (dlCountryMap[c] || 0) + 1;
      const key = `${c} - ${reg}`;
      dlRegionMap[key] = (dlRegionMap[key] || 0) + 1;
    }

    const top5Downloads = [...tracks]
      .sort((a, b) => (Number(b.downloads) || 0) - (Number(a.downloads) || 0))
      .slice(0, 5)
      .map((t) => ({
        id: t.id,
        title: t.title,
        language: t.language || "Instrumental",
        downloads: Number(t.downloads) || 0,
        listens: Number(t.listens) || 0
      }));

    let activity = [];
    try {
      activity = await sql`
        SELECT event_type, track_id, track_title, details, created_at
        FROM activity_log
        ORDER BY created_at DESC
        LIMIT 200
      `;
    } catch {}

    const now = Date.now();
    const dayMs = 86400000;
    const year2027Start = Date.UTC(2027, 0, 1, 0, 0, 0, 0);
    const periods = {
      today: Math.max(now - dayMs, year2027Start),
      week: Math.max(now - 7 * dayMs, year2027Start),
      month: Math.max(now - 30 * dayMs, year2027Start),
      year: year2027Start
    };

    const countPeriod = (type) => ({
      today: activity.filter((a) => a.event_type === type && new Date(a.created_at).getTime() >= periods.today).length,
      week: activity.filter((a) => a.event_type === type && new Date(a.created_at).getTime() >= periods.week).length,
      month: activity.filter((a) => a.event_type === type && new Date(a.created_at).getTime() >= periods.month).length,
      year: activity.filter((a) => a.event_type === type && new Date(a.created_at).getTime() >= periods.year).length
    });

    const added = countPeriod("track_added");
    const deleted = countPeriod("track_deleted");
    const subEvents = activity.filter((a) => a.event_type === "subscription_activated" || a.event_type === "pro_subscribed");
    const activeSubs = subEvents.filter((a) => new Date(a.created_at).getTime() >= periods.month).length;

    const totalDownloads = tracks.reduce((sum, t) => sum + (Number(t.downloads) || 0), 0);
    const totalListens = tracks.reduce((sum, t) => sum + (Number(t.listens) || 0), 0);

    return res.status(200).json({
      live_listeners: {
        count: activeRows.length,
        regions_label: formatRegionsLabel(activeRows.map((r) => r.region))
      },
      countries: {
        live_total: Object.keys(liveCountryMap).length,
        all_time_total: Object.keys(allCountryMap).length,
        live: Object.entries(liveCountryMap).sort((a, b) => b[1] - a[1]),
        all_time: Object.entries(allCountryMap).sort((a, b) => b[1] - a[1])
      },
      subscribers: {
        total: subEvents.length,
        active: activeSubs
      },
      licenses: {
        total: licenses.length,
        issued_verified: verifiedLicenses.length,
        demo_or_local: Math.max(0, licenses.length - verifiedLicenses.length),
        total_pi_earned: Number(totalPiEarned.toFixed(4))
      },
      downloads: {
        total: totalDownloads,
        format: "mp3",
        wav_coming_soon: true,
        by_country: Object.entries(dlCountryMap).sort((a, b) => b[1] - a[1]),
        by_region: Object.entries(dlRegionMap).sort((a, b) => b[1] - a[1]),
        top5: top5Downloads
      },
      songs: {
        total: Math.max(tracks.length, TOTAL_SONGS_BASELINE),
        raw_total: tracks.length,
        baseline: TOTAL_SONGS_BASELINE,
        year_start: "2027-01-01",
        net_delta: added.year - deleted.year,
        added,
        deleted,
        recent_activity: activity.slice(0, 20)
      },
      devices: {
        total_opens: allSessions.length,
        live: liveDeviceMap,
        all_time: allDeviceMap
      },
      totals: {
        listens: totalListens,
        downloads: totalDownloads
      }
    });
  } catch (err) {
    console.error("Full analytics API error:", err);
    return res.status(500).json({ error: err.message || "Server error" });
  }
}
