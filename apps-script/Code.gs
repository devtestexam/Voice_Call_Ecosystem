// Paste into your Google Sheet: Extensions > Apps Script.
// Deploy > New deployment > Web app. Execute as: Me. Who has access: Anyone.
// Then add to .env:  SHEET_WEBAPP_URL=<web app URL>?token=<TOKEN below>
const TOKEN = "79e89a0d052ec5a138833dbfc49899bcc754f44fd518f082";

function doPost(e) {
  if (e.parameter.token !== TOKEN) return reply({ error: "unauthorized" });
  const body = JSON.parse(e.postData.contents);
  const args = body.args || {};
  const book = SpreadsheetApp.getActiveSpreadsheet();

  if (body.name === "search_catalog") {
    const [head, ...rows] = book.getSheetByName("Catalog").getDataRange().getValues();
    const results = rows
      .map((r) => Object.fromEntries(head.map((h, i) => [String(h).trim().toLowerCase(), r[i]])))
      .filter((p) => p.id && String(p.status).toLowerCase() !== "unavailable")
      .filter((p) => !args.category || String(p.category).toLowerCase().includes(String(args.category).toLowerCase()))
      .filter((p) => !args.max_price || Number(p.price) <= args.max_price)
      .map(({ image, ...p }) => p);
    return reply({ count: results.length, results: results.slice(0, 5) });
  }

  if (body.name === "save_lead") {
    // A leading apostrophe stops the sheet from running caller text as a formula.
    const safe = (v) => (/^[=+\-@]/.test(String(v || "")) ? "'" + v : v || "");
    book.getSheetByName("Leads").appendRow([
      new Date().toISOString(), safe(args.name), safe(args.email), safe(args.phone),
      safe(args.interest), safe(args.message), "voice-agent",
    ]);
    return reply({ ok: true });
  }

  return reply({ error: "unknown tool" });
}

const reply = (o) => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
