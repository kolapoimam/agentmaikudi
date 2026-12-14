"use client";
import { useEffect, useState } from "react";
import { Icon } from "@/components/Icon";

const REASONS = ["I changed my mind", "I paid twice", "I paid the wrong amount", "The service wasn’t delivered"];

export default function RefundPage() {
  const [email, setEmail] = useState("");
  const [ref, setRef] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const r = new URLSearchParams(window.location.search).get("ref");
    if (r) setRef(r.toUpperCase());
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/refund", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, payment_ref: ref, reason })
      });
      const j = await res.json().catch(() => ({ error: "Something went wrong on our side. Try again in a moment." }));
      if (!res.ok) throw new Error(j.error ?? "Something went wrong");
      window.location.href = `/refund/verify?case=${j.id}`;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
      setBusy(false);
    }
  }

  return (
    <div className="narrow stack">
      <div>
        <h1 style={{ fontSize: 40 }}>Request a refund</h1>
        <p className="lead" style={{ marginTop: 10 }}>We’ll email you a 6 digit code to confirm it’s you. Then Mai Kudi checks your request and replies in under two minutes.</p>
      </div>
      <form className="card stack" onSubmit={submit} noValidate>
        <div className="field">
          <label htmlFor="email">Email you paid with</label>
          <input id="email" type="email" inputMode="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </div>
        <div className="field">
          <label htmlFor="ref">Payment reference</label>
          <input
            id="ref"
            value={ref}
            onChange={(e) => setRef(e.target.value.toUpperCase())}
            placeholder="MK-7Q4ZPA"
            autoCapitalize="characters"
            spellCheck={false}
            style={{ fontFamily: "var(--mono)", letterSpacing: 1 }}
            required
          />
          <span className="hint">It’s in your receipt email.</span>
        </div>
        <div className="field">
          <label htmlFor="reason">Why do you want a refund?</label>
          <textarea id="reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} required />
          <div className="chips" role="group" aria-label="Common reasons">
            {REASONS.map((r) => (
              <button type="button" className="chip" key={r} aria-pressed={reason === r} onClick={() => setReason(r)}>
                {r}
              </button>
            ))}
          </div>
        </div>
        {error && <div className="notice err" role="alert"><Icon name="alert" /><p>{error}</p></div>}
        <button className="btn block" type="submit" disabled={busy}>
          {busy ? <span className="spin" aria-hidden="true" /> : <Icon name="refund" />}
          {busy ? "Sending your code" : "Continue"}
        </button>
      </form>
    </div>
  );
}
