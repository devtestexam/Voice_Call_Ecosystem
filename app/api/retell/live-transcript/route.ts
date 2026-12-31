import WebSocket from "ws";

export const runtime = "nodejs";

type Role = "agent" | "user";
type Item = { id: string; role: string; content?: string; time_sec?: number };

// Retell's live web-call connection carries no transcript events, so this relays the
// separate server-to-server monitor-call socket (wss://.../v2/monitor-call/{call_id}) to the
// browser as Server-Sent Events. The secret API key never leaves the server.
export async function GET(req: Request) {
  const apiKey = process.env.RETELL_API_KEY;
  if (!apiKey) return new Response("Set RETELL_API_KEY in .env", { status: 500 });

  const callId = new URL(req.url).searchParams.get("call_id");
  if (!callId) return new Response("call_id is required", { status: 400 });

  const encoder = new TextEncoder();
  const items = new Map<string, Item>();
  let socket: WebSocket | undefined;

  const stream = new ReadableStream({
    start(controller) {
      let closed = false;
      const send = (turns: { role: Role; content: string }[]) => {
        if (closed) return;
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(turns)}\n\n`));
      };
      const finish = () => {
        if (closed) return;
        closed = true;
        try { controller.close(); } catch { /* already closed */ }
        socket?.close();
      };

      const pushTurns = () => {
        const turns = [...items.values()]
          .filter((u): u is Item & { role: Role } => u.role === "agent" || u.role === "user")
          .sort((a, b) => (a.time_sec ?? 0) - (b.time_sec ?? 0))
          .map((u) => ({ role: u.role, content: u.content ?? "" }));
        send(turns);
      };

      socket = new WebSocket(`wss://api.retellai.com/v2/monitor-call/${callId}`, {
        headers: { Authorization: `Bearer ${apiKey}` },
      });
      socket.on("message", (raw) => {
        try {
          const msg = JSON.parse(raw.toString());
          if (msg.type === "transcript_snapshot" || msg.type === "transcript_updated") {
            for (const item of msg.transcripts ?? []) if (item?.id) items.set(item.id, item);
            pushTurns();
          } else if (msg.type === "call_ended") {
            finish();
          }
        } catch { /* ignore malformed frame */ }
      });
      socket.on("error", finish);
      socket.on("close", finish);
    },
    cancel() { socket?.close(); },
  });

  return new Response(stream, {
    headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform", Connection: "keep-alive" },
  });
}
