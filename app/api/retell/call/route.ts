import { NextResponse } from "next/server";

// Fetches the finished call record (transcript included) from Retell after a call ends.
// The transcript isn't available over the live web-call connection, only via this REST lookup.
export async function GET(req: Request) {
  const apiKey = process.env.RETELL_API_KEY;
  if (!apiKey) return NextResponse.json({ error: "Set RETELL_API_KEY in .env" }, { status: 500 });

  const callId = new URL(req.url).searchParams.get("call_id");
  if (!callId) return NextResponse.json({ error: "call_id is required" }, { status: 400 });

  const res = await fetch(`https://api.retellai.com/v2/get-call/${callId}`, {
    headers: { Authorization: `Bearer ${apiKey}` },
  });
  const data = await res.json();
  if (!res.ok) return NextResponse.json({ error: data?.message ?? "Retell error" }, { status: res.status });

  return NextResponse.json({
    transcript: data.transcript ?? "",
    transcript_object: data.transcript_object ?? [],
  });
}
