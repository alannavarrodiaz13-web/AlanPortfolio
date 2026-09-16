const GELATO_CATALOG_URL = "https://product.gelatoapis.com/v3/catalogs";

function getGelatoApiKey() {
  // GELATO_API_KEY is used locally. API preserves the name already configured
  // in Vercel until it is renamed there.
  const apiKey = process.env.GELATO_API_KEY ?? process.env.API;

  if (!apiKey) {
    throw new Error("Gelato API key is not configured.");
  }

  return apiKey;
}

export async function getGelatoCatalogs() {
  const response = await fetch(GELATO_CATALOG_URL, {
    headers: {
      Accept: "application/json",
      "X-API-KEY": getGelatoApiKey(),
    },
  });

  if (!response.ok) {
    throw new Error(`Gelato catalog request failed with status ${response.status}.`);
  }

  const payload = await response.json();
  const catalogs = Array.isArray(payload) ? payload : payload.data;

  if (!Array.isArray(catalogs)) {
    throw new Error("Gelato catalog response had an unexpected format.");
  }

  return catalogs.map(({ catalogUid, title }) => ({ catalogUid, title }));
}
const GELATO_API_URL = "https://ecommerce.gelatoapis.com";

export async function getGelatoTemplate(templateId) {
  const response = await fetch(
    `${GELATO_API_URL}/v1/templates/${encodeURIComponent(templateId)}`,
    {
      headers: {
        Accept: "application/json",
        "X-API-KEY": getGelatoApiKey(),
      },
    }
  );

  if (!response.ok) {
    throw new Error(
      `Gelato template request failed with status ${response.status}.`
    );
  }

  return response.json();
}