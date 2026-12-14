"use client";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/Icon";

export default function VerifyPage() {
  const [id, setId] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [expired, setExpired] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setId(new URLSearchParams(window.location.search).get("case"));
    input.current?.focus();
  }, []);

  async function verify(value: string) {
    if (!id || value.length !== 6) return;
    setBusy(true);
    setError(null);
    setNote(null);
    try {
      const res = await fetch("/api/refund/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, code: value })
      });
      const j = await res.json().catch(() => ({ error: "Something went wrong on our side. Try again in a moment." }));
      if (!res.ok) {
        if (res.status === 410) setExpired(true);
        throw new Error(j.error ?? "Something went wrong");
      }
      window.location.href = `/case/${id}`;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
      setCode("");
      setBusy(false);
      input.current?.focus();
    }
  }

  async function resend() {
    if (!id) return;
    setError(null);
    setNote(null);
    const res = await fetch("/api/refund/resend", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id })
    });
    const j = await res.json().catch(() => ({ error: "Something went wrong on our side. Try again in a moment." }));
    if (!res.ok) return setError(j.error ?? "Could not send a new code");
    setExpired(false);
    setNote("We sent a new code. Check your inbox.");
  }

  if (id === null) return <div className="narrow"><p className="lead">Loading…</p></div>;

  return (
    <div className="narrow stack">
      <div>
        <h1 style={{ fontSize: 40 }}>Check your email</h1>
        <p className="lead" style={{ marginTop: 10 }}>
          We sent a 6 digit code to the email you entered. Type it here to confirm the refund request is from you.
        </p>
      </div>
      <form
        className="card stack"
        onSubmit={(e) => {
          e.preventDefault();
          verify(code);
        }}
      >
        <div className="field">
          <label htmlFor="code">Your code</label>
          <input
            id="code"
            ref={input}
            className="code-input"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="\d{6}"
            maxLength={6}
            value={code}
            disabled={busy}
            aria-invalid={!!error}
            onChange={(e) => {
              const v = e.target.value.replace(/\D/g, "").slice(0, 6);
              setCode(v);
              if (v.length === 6) verify(v);
            }}
          />
          <span className="hint">It expires in 10 minutes.</span>
        </div>
        {error && <div className="notice err" role="alert"><Icon name="alert" /><p>{error}</p></div>}
        {note && <div className="notice" role="status"><Icon name="mail" /><p>{note}</p></div>}
        <button className="btn block" type="submit" disabled={busy || code.length !== 6}>
          {busy ? <span className="spin" aria-hidden="true" /> : <Icon name="lock" />}
          {busy ? "Checking" : "Confirm and request refund"}
        </button>
        <button className="btn ghost block" type="button" onClick={resend}>
          <Icon name="mail" /> {expired ? "Send a new code" : "Didn’t get it? Send again"}
        </button>
      </form>
    </div>
  );
}
