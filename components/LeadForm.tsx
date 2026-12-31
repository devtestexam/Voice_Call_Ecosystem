"use client";
import { useState } from "react";

export default function LeadForm() {
  const [state, setState] = useState<"idle" | "sending" | "done" | "error">("idle");

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    setState("sending");
    const res = await fetch("/api/leads", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(Object.fromEntries(new FormData(form))),
    });
    if (res.ok) { setState("done"); form.reset(); } else setState("error");
  }

  return (
    <form className="form" onSubmit={submit}>
      <input name="name" placeholder="Full name" required />
      <div className="row">
        <input name="email" type="email" placeholder="Email" />
        <input name="phone" type="tel" placeholder="Phone" />
      </div>
      <select name="interest" defaultValue="Sales">
        <option>Sales</option><option>Support</option><option>Book a demo</option><option>Partnership</option>
      </select>
      <textarea name="message" rows={3} placeholder="Tell us a bit about your business" />
      <button className="btn btn-gold" disabled={state === "sending"}>{state === "sending" ? "Sending…" : "Request a call back"}</button>
      {state === "done" && <p className="ok">Thank you — we’ll be in touch shortly.</p>}
      {state === "error" && <p className="err">Something went wrong. Add a name plus email or phone and retry.</p>}
    </form>
  );
}
