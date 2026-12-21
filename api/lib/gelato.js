const GELATO_CATALOG_URL = "https://product.gelatoapis.com/v3/catalogs";

export function getGelatoApiKey() {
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
// Store products are separate from Gelato's catalogue of blank products.
export async function listStoreProducts(storeId) {
  const url = new URL("/v1/stores/" + encodeURIComponent(storeId) + "/products", GELATO_API_URL);
  const result = await fetch(url, {
    headers: { Accept: "application/json", "X-API-KEY": getGelatoApiKey() },
    signal: AbortSignal.timeout(7000)
  });
  if (!result.ok) throw new Error("Store request failed: " + result.status);
  const { products } = await result.json();
  if (!Array.isArray(products)) throw new Error("Unexpected store response");
  return products;
}
