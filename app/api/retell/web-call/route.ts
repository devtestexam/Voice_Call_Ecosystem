import { NextResponse } from "next/server";
import { catalogText, getCatalog } from "@/lib/sheets";

export async function POST(req: Request) {
  const apiKey = process.env.RETELL_API_KEY;
  const agentId = process.env.RETELL_AGENT_ID;
  if (!apiKey || !agentId) {
    return NextResponse.json(
      { error: "Set RETELL_API_KEY and RETELL_AGENT_ID in .env.local" },
      { status: 500 }
    );
  }
  const { name, language } = (await req.json().catch(() => ({}))) as { name?: string; language?: string };
  const hindi = language === "hi";
  const caller = name?.trim();
  const catalog = await getCatalog();

  const res = await fetch("https://api.retellai.com/v3/create-web-call", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      agent_id: agentId,
      // Use {{customer_name}} and {{catalog}} inside your Retell agent prompt.
      // Hindi calls switch speech recognition, voice language and the opening line.
      ...(hindi && {
        agent_override: {
          agent: { language: "hi-IN" },
          retell_llm: {
            begin_message: `नमस्ते${caller ? ` ${caller}` : ""}, मैं WANGOES से Aria बोल रही हूँ। मैं आपकी कैसे मदद कर सकती हूँ?`,
          },
        },
      }),
      retell_llm_dynamic_variables: {
        preferred_language: hindi ? "Hindi" : "English",
        customer_name: caller || "there",
        catalog: catalogText(catalog),
      },
    }),
  });
  const data = await res.json();
  if (!res.ok) return NextResponse.json({ error: data?.message ?? "Retell error" }, { status: res.status });
  return NextResponse.json(data);
}
