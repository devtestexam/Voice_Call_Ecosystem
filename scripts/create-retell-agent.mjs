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
    tool("search_catalog", "Look up current plans, services or products. All filters are optional.", {
      category: str("Category to filter by"), max_price: num("Maximum price in US dollars"),
    }),
    tool("save_lead", "Save the caller's details once they agree to a follow-up, demo or booking.", {
      name: str("Caller name"), phone: str("Phone number"), email: str("Email"),
      interest: str("What they're interested in"), message: str("Preferred time and notes"),
    }, ["name"]),
  );
}

const prompt = `You are Aria, the voice assistant for WANGOES.
You are on a voice call with {{customer_name}}. Reply in one to three short spoken sentences and ask one question at a time.
Learn what they need, then suggest one or two matching options. Say prices naturally.
Never invent an item, price or availability.
${sheetUrl
  ? "Use search_catalog for current plans and services. To arrange a follow-up, collect name, phone or email, and preferred time, confirm them back, then call save_lead. Tell the caller the team will confirm the time."
  : "Use only the catalog below. You cannot save details or book follow-ups on this call, so never say that you have."}

Catalog:
{{catalog}}`;

const llm = await retell("/create-retell-llm", {
  model_config: { type: "cascading", primary: { model: "claude-5.5-haiku" } },
  general_prompt: prompt,
  start_speaker: "agent",
  begin_message: "Hi {{customer_name}}, this is Aria from WANGOES. How can I help you today?",
  general_tools: tools,
  default_dynamic_variables: {
    customer_name: "there",
    catalog: sheetUrl ? "(use search_catalog)" : "(no catalog loaded)",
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
