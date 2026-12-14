"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Icon } from "@/components/Icon";

type Result = { state: "cancelled" | "reported" | "nothing"; ref: string };

export default function CancelPage() {
  const [params, setParams] = useState<{ id: string; t: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    setParams({ id: q.get("case") ?? "", t: q.get("t") ?? "" });
  }, []);

  async function cancel() {
    if (!params) return;
    setBusy(true);
    setError(null);
    const res = await fetch("/api/cancel", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(params)
    });
    const j = await res.json().catch(() => ({ error: "Something went wrong on our side. Try again in a moment." }));
    setBusy(false);
    if (!res.ok) return setError(j.error ?? "Something went wrong");
    setResult(j);
  }

  if (result)
    return (
      <div className="narrow card stack">
        <div className="big-check"><Icon name={result.state === "reported" ? "alert" : "check"} size={32} /></div>
        {result.state === "cancelled" && (
          <>
            <h1 style={{ fontSize: 32 }}>Request cancelled</h1>
            <p className="lead">Nothing was refunded. Your payment stays as it is. We’ve emailed you a confirmation.</p>
          </>
        )}
        {result.state === "reported" && (
          <>
            <h1 style={{ fontSize: 32 }}>Thanks for telling us</h1>
            <p className="lead">
              This refund had already started. It can only go back to the card that made the payment, so the money stays with you. We’ve flagged it for
              the team.
            </p>
          </>
        )}
        {result.state === "nothing" && (
          <>
            <h1 style={{ fontSize: 32 }}>Nothing to cancel</h1>
            <p className="lead">This request was already closed and no money moved.</p>
          </>
        )}
        <Link className="btn ghost" href="/">Back to Mai Kudi</Link>
      </div>
    );

  return (
    <div className="narrow stack">
      <div>
        <h1 style={{ fontSize: 40 }}>Didn’t ask for this refund?</h1>
        <p className="lead" style={{ marginTop: 10 }}>
          If someone else requested a refund on your payment, cancel it here. Refunds only ever go back to the card that paid.
        </p>
      </div>
      <div className="card stack">
        {error && <div className="notice err" role="alert"><Icon name="alert" /><p>{error}</p></div>}
        <button className="btn danger block" type="button" disabled={busy || !params} onClick={cancel}>
          {busy ? <span className="spin" aria-hidden="true" /> : <Icon name="x" />}
          {busy ? "Cancelling" : "Cancel this refund request"}
        </button>
        <Link className="btn ghost block" href="/">Keep it, this was me</Link>
      </div>
    </div>
  );
}
