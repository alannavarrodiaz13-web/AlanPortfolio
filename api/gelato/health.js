import { getGelatoCatalogs } from "../../server/lib/gelato.js";

export default async function handler(request, response) {
  if (request.method !== "GET") {
    response.setHeader("Allow", "GET");
    return response.status(405).json({ error: "Method not allowed." });
  }

  try {
    const catalogs = await getGelatoCatalogs();

    return response.status(200).json({
      connected: true,
      catalogCount: catalogs.length,
      catalogs,
    });
  } catch (error) {
    console.error("Gelato connection check failed:", error.message);

    return response.status(502).json({
      connected: false,
      error: "Unable to connect to Gelato. Check the server environment configuration.",
    });
  }
}
