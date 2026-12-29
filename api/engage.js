import { neon } from "@neondatabase/serverless";

function getSql() {
  const url =
    process.env.SONIX_DB_DATABASE_URL ||
    process.env.SONIX_DB_POSTGRES_URL ||
    process.env.DATABASE_URL;
  if (!url) throw new Error("Database URL env var is missing");
  return neon(url);
}

function isTestnetMode() {
  const sandbox = String(process.env.PI_SANDBOX ?? "true").trim().toLowerCase();
  const network = String(process.env.PI_NETWORK ?? process.env.NETWORK_MODE ?? "testnet")
    .trim()
    .toLowerCase();
  if (network === "mainnet" && sandbox === "false") return false;
  return sandbox !== "false" || network !== "mainnet";
}

const ALLOWED = {
  listen: "listens",
  like: "likes",
  favorite_inc: "favorites",
  favorite_dec: "favorites",
  save: "saves",
  download: "downloads",
  testnet_license_record: "downloads"
};

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  const sql = getSql();

  try {
    const { track_id, action, license, device_type, pi_auth } = req.body || {};
    if (!track_id || !ALLOWED[action]) {
      return res.status(400).json({ error: "Invalid track_id or action" });
    }

    const testnet = isTestnetMode();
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
    } else if (action === "download" || action === "testnet_license_record") {
      if (testnet) {
        // Testnet rule: keep everything else working, record test license metadata,
        // and strictly block download increments, download_events, and file URLs.
        rows = await sql`SELECT * FROM tracks WHERE id = ${track_id}`;
      } else {
        rows = await sql`UPDATE tracks SET downloads = downloads + 1 WHERE id = ${track_id} RETURNING *`;
        try {
          await sql`
            INSERT INTO download_events (track_id, country, region, device_type)
            VALUES (${track_id}, ${country}, ${region}, ${device_type || "Desktop"})
          `;
        } catch {}
      }

      if (license?.code) {
        const pricePi = Number(license.pricePi) || 0.1;
        const bundleId = license.bundleId || null;
        const discountPct = Number(license.discountPct) || 0;
        const buyerName = license.buyer || pi_auth?.username || null;
        const piUid = license.piUid || pi_auth?.uid || null;
        const verified = Boolean(license.verified) && !testnet;

        try {
          await sql`
            INSERT INTO track_licenses (
              code, track_id, title, price_pi, memo, txid, master_hash,
              country, region, bundle_id, discount_pct, buyer_name, pi_uid, verified
            )
            VALUES (
              ${license.code}, ${track_id}, ${license.title}, ${pricePi}, ${license.memo},
              ${license.txid}, ${license.hash || null}, ${country}, ${region},
              ${bundleId}, ${discountPct}, ${buyerName}, ${piUid}, ${verified}
            )
            ON CONFLICT (code) DO NOTHING
          `;
        } catch {
          try {
            await sql`
              INSERT INTO track_licenses (code, track_id, title, price_pi, memo, txid, master_hash, country, region)
              VALUES (${license.code}, ${track_id}, ${license.title}, ${pricePi}, ${license.memo}, ${license.txid}, ${license.hash || null}, ${country}, ${region})
              ON CONFLICT (code) DO NOTHING
            `;
          } catch {
            await sql`
              INSERT INTO track_licenses (code, track_id, title, price_pi, memo, txid, master_hash)
              VALUES (${license.code}, ${track_id}, ${license.title}, ${pricePi}, ${license.memo}, ${license.txid}, ${license.hash || null})
              ON CONFLICT (code) DO NOTHING
            `;
          }
        }

        try {
          const bundleLabel = bundleId ? ` • ${bundleId}` : "";
          const discLabel = discountPct ? ` (${discountPct}% off)` : "";
          const modeLabel = testnet ? " • TESTNET_RECORD_ONLY" : "";
          await sql`
            INSERT INTO activity_log (event_type, track_id, track_title, details, country, region)
            VALUES (
              ${testnet ? "testnet_license_recorded" : "license_issued"},
              ${track_id},
              ${license.title || track_id},
              ${`${pricePi} Pi${discLabel} • ${license.code}${bundleLabel}${modeLabel}`},
              ${country},
              ${region}
            )
          `;
        } catch {}
      }

      if (!rows?.length) return res.status(404).json({ error: "Track not found" });

      const safeTrack = testnet ? { ...rows[0], audio_url: null } : rows[0];
      return res.status(200).json({
        track: safeTrack,
        network: testnet ? "testnet" : "mainnet",
        download_blocked: testnet,
        testnet_record_only: testnet,
        download_url: testnet ? null : rows[0].audio_url || null
      });
    }

    if (!rows?.length) return res.status(404).json({ error: "Track not found" });
    return res.status(200).json({ track: rows[0] });
  } catch (err) {
    console.error("Engage API error:", err);
    return res.status(500).json({ error: err.message || "Server error" });
  }
}
