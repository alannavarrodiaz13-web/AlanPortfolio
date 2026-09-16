import { getGelatoTemplate } from "../lib/gelato.js";

export default async function handler(req, res) {
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const { templateId } = req.query;

  if (!templateId) {
    return res.status(400).json({ error: "Missing templateId" });
  }

  try {
    const template = await getGelatoTemplate(templateId);

    return res.status(200).json(template);
  } catch (error) {
    console.error("Gelato template error:", error);

    return res.status(500).json({
      error: error.message,
    });
  }
}