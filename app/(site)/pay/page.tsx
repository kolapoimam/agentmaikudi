"use client";
import { useEffect, useState } from "react";
import { Icon } from "@/components/Icon";
import { usePoll } from "@/components/usePoll";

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

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/pay", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, amount: value })
      });
      const j = await res.json();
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
      {status?.mode === "sandbox" && (
        <div className="notice"><Icon name="lock" /><p><b>Test mode.</b> No real money moves. Use any card number, such as 4242 4242 4242 4242.</p></div>
      )}
      {status?.mode === "live" && (
        <div className="notice"><Icon name="alert" /><p><b>Live.</b> This charges your card for real. Refunds take 5 to 7 working days to reach your bank.</p></div>
      )}

      <form className="card stack" onSubmit={submit} noValidate>
        <div className="field">
          <label htmlFor="name">Your name</label>
          <input id="name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} />
        </div>
        <div className="field">
          <label htmlFor="email">Email</label>
          <input id="email" type="email" inputMode="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          <span className="hint">Your receipt and refund updates go here.</span>
        </div>
        <div className="field">
          <label htmlFor="amount">Amount in naira</label>
          <input id="amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ""))} required />
          <div className="chips" role="group" aria-label="Quick amounts">
            {presets.map((p) => (
              <button type="button" className="chip" key={p} aria-pressed={value === p} onClick={() => setAmount(String(p))}>
                {fmt(p)}
              </button>
            ))}
          </div>
          <span className="hint">
            Between {fmt(status?.minPayment ?? 100)} and {fmt(max)}. Payments above ₦10,000 can’t be refunded automatically.
          </span>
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
