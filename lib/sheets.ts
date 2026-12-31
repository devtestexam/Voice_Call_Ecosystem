import { google } from "googleapis";
import type { CatalogItem } from "./types";
import { SAMPLE_CATALOG } from "./sample";

export const sheetsConfigured = () =>
  !!(
    process.env.GOOGLE_SHEET_ID &&
    process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL &&
    process.env.GOOGLE_PRIVATE_KEY
  );

function client() {
  const auth = new google.auth.JWT({
    email: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
    key: process.env.GOOGLE_PRIVATE_KEY!.replace(/\\n/g, "\n"),
    scopes: ["https://www.googleapis.com/auth/spreadsheets"],
  });
  return google.sheets({ version: "v4", auth });
}

/** Append one row to a tab (Leads / Calls). Silently no-ops if Sheets isn't configured. */
export async function appendRow(tab: "Leads" | "Calls", row: (string | number)[]) {
  if (!sheetsConfigured()) {
    console.warn(`[sheets] not configured – skipped write to ${tab}`, row);
    return false;
  }
  await client().spreadsheets.values.append({
    spreadsheetId: process.env.GOOGLE_SHEET_ID!,
    range: `${tab}!A:Z`,
    valueInputOption: "USER_ENTERED",
    requestBody: { values: [row] },
  });
  return true;
}

/** Reads the Catalog tab (header row required: id,title,category,price,image,description,tags,status). */
export async function getCatalog(): Promise<CatalogItem[]> {
  if (!sheetsConfigured()) return SAMPLE_CATALOG;
  try {
    const res = await client().spreadsheets.values.get({
      spreadsheetId: process.env.GOOGLE_SHEET_ID!,
      range: "Catalog!A:H",
    });
    const [header, ...rows] = res.data.values ?? [];
    if (!header || !rows.length) return SAMPLE_CATALOG;
    const idx = (k: string) => header.map((h) => String(h).trim().toLowerCase()).indexOf(k);
    const get = (r: string[], k: string) => r[idx(k)] ?? "";
    return rows
      .filter((r) => get(r, "id"))
      .map((r) => ({
        id: get(r, "id"),
        title: get(r, "title"),
        category: get(r, "category"),
        price: Number(String(get(r, "price")).replace(/[^0-9.]/g, "")) || 0,
        image: get(r, "image"),
        description: get(r, "description"),
        tags: String(get(r, "tags") || "").split(",").map((t) => t.trim()).filter(Boolean),
        status: get(r, "status") || "Available",
      }));
  } catch (e) {
    console.error("[sheets] read failed, using sample data", e);
    return SAMPLE_CATALOG;
  }
}

export const money = (n: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(n);

/** Compact text catalog handed to the Retell agent as a dynamic variable. */
export function catalogText(items: CatalogItem[]) {
  return items
    .filter((p) => p.status.toLowerCase() !== "unavailable")
    .map((p) => `${p.id}: ${p.title} (${p.category}), ${money(p.price)}. ${p.description}`)
    .join("\n");
}
