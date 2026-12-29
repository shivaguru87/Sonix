// api/payments/status.js
const PI_API_BASE = "https://api.minepi.com/v2";

export default async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });

  const apiKey = process.env.PI_API_KEY;
  if (!apiKey) return res.status(500).json({ error: "PI_API_KEY is not configured" });

  const paymentId = String(req.query?.paymentId || "").trim();
  if (!paymentId) return res.status(400).json({ error: "paymentId is required" });

  try {
    const r = await fetch(`${PI_API_BASE}/payments/${encodeURIComponent(paymentId)}`, {
      method: "GET",
      headers: {
        Authorization: `Key ${apiKey}`,
        "Content-Type": "application/json"
      }
    });
    const data = await r.json().catch(() => ({}));
    return res.status(r.status).json(data);
  } catch (err) {
    return res.status(500).json({ error: err.message || "Status check failed" });
  }
}
