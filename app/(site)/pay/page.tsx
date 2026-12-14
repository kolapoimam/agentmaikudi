"use client";
import { useEffect, useState } from "react";
import { Icon } from "@/components/Icon";
import { usePoll } from "@/components/usePoll";
import { checks, useValidate } from "@/components/useValidate";

type Status = { mode: "sandbox" | "live"; paused: boolean; maxPayment: number; minPayment: number };
const PRESETS = [500, 2000, 5000, 15000];
const fmt = (n: number) => "₦" + n.toLocaleString("en-NG");

export default function PayPage() {
  const { data: status } = usePoll<Status>("/api/status", 20000);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [amount, setAmount] = useState("2000");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cancelled, setCancelled] = useState(false);

  useEffect(() => {
    setCancelled(new URLSearchParams(window.location.search).has("cancelled"));
  }, []);

  const max = status?.maxPayment ?? 5000;
  const presets = PRESETS.filter((p) => p <= max);
  const value = Number(amount);
  const min = status?.minPayment ?? 100;
  const nameV = useValidate(name, checks.name);
  const emailV = useValidate(email, checks.email);
  const amountV = useValidate(amount, (v) => {
    const n = Number(v);
    if (v.trim() === "" || !Number.isFinite(n) || n <= 0) return "Enter an amount.";
    if (n < min) return `The smallest amount is ${fmt(min)}.`;
    if (n > max) return `The most you can pay right now is ${fmt(max)}.`;
    return null;
  }, 300);
  const allValid = nameV.valid && emailV.valid && amountV.valid;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!allValid) {
      nameV.touch();
      emailV.touch();
      amountV.touch();
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/pay", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, amount: value })
      });
      const j = await res.json().catch(() => ({ error: "Something went wrong on our side. Try again in a moment." }));
      if (!res.ok) throw new Error(j.error ?? "Something went wrong");
      window.location.href = j.url;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
      setBusy(false);
    }
  }

  return (
    <div className="narrow stack">
      <div>
        <h1 style={{ fontSize: 40 }}>Make a payment</h1>
        <p className="lead" style={{ marginTop: 10 }}>Pay any amount by card. You’ll use your reference to ask for a refund.</p>
      </div>

      {cancelled && (
        <div className="notice" role="status"><Icon name="alert" /> <p>You left the payment page. Nothing was charged.</p></div>
      )}
      {status?.mode === "live" && (
        <div className="notice"><Icon name="alert" /><p><b>Live.</b> This charges your card for real. Refunds take 5 to 7 working days to reach your bank.</p></div>
      )}

      <form className="card stack" onSubmit={submit} noValidate>
        <div className="field">
          <label htmlFor="name">Your name</label>
          <input id="name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} onBlur={nameV.onBlur} aria-invalid={!!nameV.error} aria-describedby="name-msg" required maxLength={80} />
          {nameV.error && <span id="name-msg" className="field-err">{nameV.error}</span>}
        </div>
        <div className="field">
          <label htmlFor="email">Email</label>
          <input id="email" type="email" inputMode="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value.trim())} onBlur={emailV.onBlur} aria-invalid={!!emailV.error} aria-describedby="email-msg" required />
          {emailV.error ? <span id="email-msg" className="field-err">{emailV.error}</span> : <span id="email-msg" className="hint">Your receipt goes here.</span>}
        </div>
        <div className="field">
          <label htmlFor="amount">Amount in naira</label>
          <input id="amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ""))} onBlur={amountV.onBlur} aria-invalid={!!amountV.error} aria-describedby="amount-msg" required />
          {amountV.error && <span id="amount-msg" className="field-err">{amountV.error}</span>}
          <div className="chips" role="group" aria-label="Quick amounts">
            {presets.map((p) => (
              <button type="button" className="chip" key={p} aria-pressed={value === p} onClick={() => setAmount(String(p))}>
                {fmt(p)}
              </button>
            ))}
          </div>
        </div>
        {error && <div className="notice err" role="alert"><Icon name="alert" /><p>{error}</p></div>}
        <button className="btn block" type="submit" disabled={busy || status?.paused}>
          {busy ? <span className="spin" aria-hidden="true" /> : <Icon name="card" />}
          {status?.paused ? "Payments are paused" : busy ? "Opening secure checkout" : `Pay ${value > 0 ? fmt(value) : ""}`}
        </button>
      </form>
    </div>
  );
}
