"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { RetellWebClient } from "retell-client-js-sdk";

type Status = "idle" | "connecting" | "live" | "ended";
type Turn = { role: "agent" | "user"; content: string };

export default function VoiceAgent() {
  const client = useRef<RetellWebClient | null>(null);
  const callId = useRef("");
  const startedAt = useRef(0);
  const transcript = useRef<Turn[]>([]);
  const feed = useRef<HTMLDivElement>(null);
  const liveFeed = useRef<EventSource | null>(null);

  const [status, setStatus] = useState<Status>("idle");
  const [speaking, setSpeaking] = useState(false);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [name, setName] = useState("");
  const [language, setLanguage] = useState("en");
  const [error, setError] = useState("");
  const [secs, setSecs] = useState(0);
  const [loadingTranscript, setLoadingTranscript] = useState(false);

  useEffect(() => {
    const c = new RetellWebClient();
    client.current = c;
    c.on("call_started", () => {
      startedAt.current = Date.now(); setStatus("live");
      // The web-call connection itself carries no transcript events, so a separate
      // server-relayed stream (our own SSE proxy for Retell's monitor-call socket) feeds the live transcript.
      const es = new EventSource(`/api/retell/live-transcript?call_id=${encodeURIComponent(callId.current)}`);
      es.onmessage = (ev) => {
        const real = JSON.parse(ev.data) as Turn[];
        if (real.length) { transcript.current = real; setTurns(real); }
      };
      liveFeed.current = es;
    });
    c.on("call_ended", () => {
      setStatus("ended"); setSpeaking(false);
      liveFeed.current?.close(); liveFeed.current = null;
      (async () => {
        if (!transcript.current.length) {
          // Live stream missed the call (e.g. connected too late); fall back to the finished call record.
          setLoadingTranscript(true);
          for (const delayMs of [500, 2500]) {
            await new Promise((r) => setTimeout(r, delayMs));
            try {
              const res = await fetch(`/api/retell/call?call_id=${encodeURIComponent(callId.current)}`);
              const data = await res.json();
              const real: Turn[] = (data.transcript_object ?? [])
                .filter((u: { role?: string }) => u.role === "agent" || u.role === "user")
                .map((u: { role: "agent" | "user"; content: string }) => ({ role: u.role, content: u.content }));
              if (real.length) { transcript.current = real; setTurns(real); break; }
            } catch { /* try again after the next delay */ }
          }
          setLoadingTranscript(false);
        }
        const text = transcript.current.map((t) => `${t.role === "agent" ? "Aria" : "Caller"}: ${t.content}`).join("\n");
        fetch("/api/calls", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ callId: callId.current, durationS: Math.round((Date.now() - startedAt.current) / 1000), transcript: text }),
        }).catch(() => {});
      })();
    });
    c.on("agent_start_talking", () => setSpeaking(true));
    c.on("agent_stop_talking", () => setSpeaking(false));
    c.on("error", (e: unknown) => { console.error(e); setError("Call error — please try again."); setStatus("ended"); c.stopCall(); });
    return () => { c.stopCall(); liveFeed.current?.close(); };
  }, []);

  useEffect(() => { feed.current?.scrollTo({ top: feed.current.scrollHeight, behavior: "smooth" }); }, [turns]);

  useEffect(() => {
    if (status !== "live") return;
    setSecs(0);
    const t = setInterval(() => setSecs((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [status]);

  const start = useCallback(async () => {
    setError(""); setTurns([]); transcript.current = []; setStatus("connecting");
    try {
      const res = await fetch("/api/retell/web-call", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, language }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not start call");
      callId.current = data.call_id;
      await client.current!.startCall({
        callId: data.call_id,
        accessToken: data.access_token,
        transport: data.transport,
        iceServers: data.ice_servers,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not start call"); setStatus("idle");
    }
  }, [name, language]);

  const stop = () => client.current?.stopCall();
  const active = status === "live" || status === "connecting";
  const mm = `${String(Math.floor(secs / 60)).padStart(2, "0")}:${String(secs % 60).padStart(2, "0")}`;

  return (
    <div className="agent-widget">
      <aside className="agent-side">
        <p className="agent-side-label">Choose an agent</p>
        <div className="agent-list-item active">
          <span className="agent-list-icon">🏠</span>
          <div>
            <strong>Real Estate</strong>
            <small>Aria · listings &amp; viewings</small>
          </div>
        </div>
      </aside>

      <div className="agent-stage">
        <button
          className={`agent-circle ${status === "live" ? (speaking ? "talk" : "listen") : ""}`}
          onClick={active ? stop : start}
          disabled={status === "connecting"}
        >
          {active ? "■ End Call" : status === "ended" ? "Call again" : "🎙 Start Speaking"}
        </button>
        <p className="agent-stage-status">
          {status === "idle" && "Press Start Speaking to call Aria."}
          {status === "connecting" && "Connecting…"}
          {status === "live" && `In call · ${mm}`}
          {status === "ended" && "Call ended"}
        </p>
        {error && <p className="err">{error}</p>}
        {!active && (
          <div className="agent-settings">
            <input className="name" placeholder="Your first name (optional)" value={name} onChange={(e) => setName(e.target.value)} />
            <select className="name" aria-label="Call language" value={language} onChange={(e) => setLanguage(e.target.value)}>
              <option value="en">Call language: English</option>
              <option value="hi">कॉल की भाषा: हिन्दी</option>
            </select>
          </div>
        )}
      </div>

      <div className="transcript-panel">
        <div className="transcript-head">
          <span>Illustrative transcript</span>
          <span className="transcript-user">👤 {name || "You"}</span>
        </div>
        <div className="feed" ref={feed}>
          {turns.length === 0 && (
            <p className="hint">
              {active && "Say hello…"}
              {!active && loadingTranscript && "Fetching transcript…"}
              {!active && !loadingTranscript && "Call transcripts are in your Retell dashboard."}
            </p>
          )}
          {turns.map((t, i) => (
            <div key={i} className={`bubble ${t.role}`}>{t.content}</div>
          ))}
        </div>
      </div>
    </div>
  );
}
