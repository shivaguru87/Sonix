import { put } from "@vercel/blob";

export const config = {
  api: {
    bodyParser: false
  }
};

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const filename = (req.query.filename || `track-${Date.now()}.mp3`).replace(/[^a-zA-Z0-9._-]/g, "_");
    const blob = await put(`audio/${filename}`, req, {
      access: "public",
      addRandomSuffix: true
    });
    return res.status(200).json({ url: blob.url });
  } catch (err) {
    console.error("Blob upload error:", err);
    return res.status(500).json({ error: err.message || "Upload failed" });
  }
}
