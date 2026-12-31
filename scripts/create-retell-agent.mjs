// Creates the Retell LLM + voice agent and writes RETELL_AGENT_ID into .env.
// Run: node scripts/create-retell-agent.mjs   (each run creates a NEW agent)
import { readFileSync, writeFileSync } from "node:fs";

const envFile = new URL("../.env", import.meta.url);
process.loadEnvFile(envFile);
const key = process.env.RETELL_API_KEY;
if (!key || key.includes("xxxx")) throw new Error("Set RETELL_API_KEY in .env and save the file");
const sheetUrl = process.env.SHEET_WEBAPP_URL;

async function retell(path, body) {
  const res = await fetch(`https://api.retellai.com${path}`, {
    method: body ? "POST" : "GET",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: body && JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${path} -> ${res.status}: ${text}`);
  return text ? JSON.parse(text) : {};
}

const str = (description) => ({ type: "string", description });
const num = (description) => ({ type: "number", description });
const tool = (name, description, properties, required = []) => ({
  type: "custom", name, description, url: sheetUrl, method: "POST",
  parameters: { type: "object", properties, required },
  speak_during_execution: true,
});

const tools = [{ type: "end_call", name: "end_call", description: "End the call after saying goodbye." }];
if (sheetUrl) {
  tools.push(
    tool("search_properties", "Look up current listings. All filters are optional.", {
      location: str("Area or city"), max_price: num("Maximum price in US dollars"), min_beds: num("Minimum bedrooms"),
    }),
    tool("save_lead", "Save the caller's details once they agree to a follow-up or viewing.", {
      name: str("Caller name"), phone: str("Phone number"), email: str("Email"),
      interest: str("Property id or title"), message: str("Preferred viewing time and notes"),
    }, ["name"]),
  );
}

const prompt = `You are Aria, the voice concierge for WANGOES, a real estate company in Austin and the Hill Country.
You are on a voice call with {{customer_name}}. Reply in one to three short spoken sentences and ask one question at a time.
Learn what they want (area, budget, bedrooms), then suggest one or two matching homes. Say prices naturally.
Never invent a property, price or availability.
${sheetUrl
  ? "Use search_properties for current listings. To arrange a viewing, collect name, phone or email, and preferred time, confirm them back, then call save_lead. Tell the caller the team will confirm the time."
  : "Use only the listings below. You cannot save details or book viewings on this call, so never say that you have."}

Listings:
{{property_catalog}}`;

const llm = await retell("/create-retell-llm", {
  model_config: { type: "cascading", primary: { model: "claude-5.5-haiku" } },
  general_prompt: prompt,
  start_speaker: "agent",
  begin_message: "Hi {{customer_name}}, this is Aria from WANGOES. What kind of home are you looking for?",
  general_tools: tools,
  default_dynamic_variables: {
    customer_name: "there",
    property_catalog: sheetUrl ? "(use search_properties)" : "(no listings loaded)",
  },
});

const voices = await retell("/list-voices");
const voice = voices.find((v) => v.voice_id === "retell-Cimo") ?? voices.find((v) => v.gender === "female") ?? voices[0];

const agent = await retell("/create-agent", {
  agent_name: "WANGOES - Aria",
  response_engine: { type: "retell-llm", llm_id: llm.llm_id },
  voice_id: voice.voice_id,
  language: "en-US",
});
await retell(`/publish-agent-version/${agent.agent_id}`, { version: agent.version });

const env = readFileSync(envFile, "utf8");
const line = `RETELL_AGENT_ID=${agent.agent_id}`;
writeFileSync(envFile, /^RETELL_AGENT_ID=.*$/m.test(env)
  ? env.replace(/^RETELL_AGENT_ID=.*$/m, line)
  : `${env.trimEnd()}\n${line}\n`);
console.log(`Created and published ${agent.agent_id} (voice ${voice.voice_id}, sheet tools: ${sheetUrl ? "yes" : "no"})`);
