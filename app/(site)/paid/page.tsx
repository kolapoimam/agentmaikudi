"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Icon } from "@/components/Icon";
import { usePoll } from "@/components/usePoll";

type P = { ref: string; status: string; amount: number; mode: string; name: string; email: string };
const fmt = (n: number) => "₦" + n.toLocaleString("en-NG");

export default function PaidPage() {
  const [ref, setRef] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => setRef(new URLSearchParams(window.location.search).get("ref")), []);
  const { data, error } = usePoll<P>(ref ? `/api/payment/${ref}` : null, (d) => (d && d.status !== "pending" ? 0 : 2000));

  if (!ref) return <div className="narrow"><p className="lead">Loading your payment…</p></div>;
  if (error && !data) return (
    <div className="narrow card stack">
      <h1 style={{ fontSize: 32 }}>We can’t find that payment</h1>
      <p className="lead">Check the link in your email, or start again.</p>
      <Link className="btn" href="/pay">Make a payment</Link>
    </div>
  );
  if (!data || data.status === "pending") return (
    <div className="narrow card stack" aria-live="polite">
      <div style={{ display: "flex", gap: 12, alignItems: "center" }}><span className="spin" /><h1 style={{ fontSize: 28 }}>Confirming your payment</h1></div>
      <p className="lead">This usually takes a few seconds. Keep this page open.</p>
    </div>
  );
  if (data.status === "failed") return (
    <div className="narrow card stack">
      <h1 style={{ fontSize: 32 }}>The payment didn’t go through</h1>
      <p className="lead">Nothing was charged. You can try again.</p>
      <Link className="btn" href="/pay">Try again</Link>
    </div>
  );

  return (
    <div className="narrow stack" aria-live="polite">
      <div className="card stack">
        <div className="big-check"><Icon name="check" size={32} /></div>
        <h1 style={{ fontSize: 34 }}>Payment successful</h1>
        <p className="lead">Thank you, {data.name}. Your payment of {fmt(data.amount)} went through and your receipt is on its way to {data.email}.</p>
        <div className="ref-box">
          <div>
            <p className="small">Payment reference</p>
            <strong>{data.ref}</strong>
          </div>
          <button
            className="btn ghost"
            type="button"
            onClick={async () => {
              await navigator.clipboard?.writeText(data.ref).catch(() => {});
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
          >
            <Icon name={copied ? "check" : "copy"} /> {copied ? "Copied" : "Copy"}
          </button>
        </div>
        <Link className="btn block" href={`/refund?ref=${data.ref}`}><Icon name="refund" /> Request a refund</Link>
      </div>
    </div>
  );
}
