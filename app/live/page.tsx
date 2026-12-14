"use client";
import { Footer } from "@/components/Footer";
import { FINAL, statusPill, Timeline, type StepView } from "@/components/Timeline";
import { useState } from "react";
import { usePoll } from "@/components/usePoll";

type LiveCase = {
  id: string;
  ref: string;
  payment_ref: string;
  email: string;
  status: string;
  decision: string | null;
  explanation: string | null;
  amount: number | null;
  steps: StepView[];
};
type Live = {
  mode: "sandbox" | "live";
  paused: boolean;
  cases: LiveCase[];
  payments: { ref: string; name: string; amount: number; status: string; at: string }[];
  totals: { payments: number; refunded: number; rejected: number };
};
const fmt = (n: number) => "₦" + n.toLocaleString("en-NG");

export default function LiveBoard() {
  const { data } = usePoll<Live>("/api/live", 1500);
  const [picked, setPicked] = useState<string | null>(null);
  const current = (picked && data?.cases.find((c) => c.id === picked)) || data?.cases[0];
  const showingLatest = !picked || current?.id === data?.cases[0]?.id;
  const host = typeof window !== "undefined" ? window.location.host : "";

  return (
    <div className="board">
      <div className="board-top">
        <img src="/logo.svg" alt="" width={36} height={36} />
        <h1>Mai Kudi, live</h1>
        <span className={`mode ${data?.mode ?? "sandbox"}`} style={{ color: "var(--ink)" }}>
          {data?.paused ? "Paused" : data?.mode === "live" ? "Live" : "Test mode"}
        </span>
        <span className="url">{host}</span>
      </div>
      <div className="board-main">
        <section className="card" aria-label="Current refund case">
          {!current ? (
            <div style={{ display: "grid", gridTemplateColumns: "180px 1fr", gap: 24, alignItems: "center" }}>
              <img src="/robot-think.svg" alt="" width={180} height={206} />
              <div>
                <h2 style={{ fontSize: 34 }}>Waiting for the first refund request</h2>
                <p className="lead" style={{ marginTop: 10 }}>Scan the code, pay, then ask for your money back.</p>
              </div>
            </div>
          ) : (
            <>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 16, alignItems: "flex-start", marginBottom: 20 }}>
                <div>
                  <p className="small">
                    {showingLatest ? "Latest case" : "Earlier case"} · {current.ref} · {current.email}
                    {!showingLatest && (
                      <>
                        {" · "}
                        <button type="button" className="linkish" onClick={() => setPicked(null)}>Back to latest</button>
                      </>
                    )}
                  </p>
                  <h2 style={{ fontSize: 36, marginTop: 4 }}>
                    {current.amount ? fmt(current.amount) : "Refund"} for {current.payment_ref}
                  </h2>
                </div>
                <span className={`pill ${statusPill(current.status).cls}`} style={{ fontSize: 16 }}>{statusPill(current.status).label}</span>
              </div>
              <Timeline
                key={current.id}
                compact
                steps={current.steps}
                working={
                  FINAL.includes(current.status)
                    ? false
                    : current.status === "verifying"
                      ? "Waiting for the customer’s code"
                      : current.status === "refund_processing"
                      ? "Waiting for the refund to complete"
                      : "Mai Kudi is working"
                }
              />
            </>
          )}
        </section>

        <aside className="stack" aria-label="Activity">
          <div className="stat-row">
            <div className="stat"><b>{data?.totals.payments ?? 0}</b><span>Payments</span></div>
            <div className="stat"><b>{data?.totals.refunded ?? 0}</b><span>Refunded</span></div>
            <div className="stat"><b>{data?.totals.rejected ?? 0}</b><span>Rejected</span></div>
          </div>
          <div className="card">
            <h2 style={{ fontSize: 24, marginBottom: 14 }}>Recent cases</h2>
            <div className="feed">
              {(data?.cases ?? []).slice(0, 8).map((c) => {
                const p = statusPill(c.status);
                return (
                  <button
                    type="button"
                    className={`feed-row feed-btn${current?.id === c.id ? " on" : ""}`}
                    key={c.id}
                    onClick={() => setPicked(c.id)}
                    aria-pressed={current?.id === c.id}
                  >
                    <div>
                      <strong>{c.amount ? fmt(c.amount) : c.payment_ref}</strong>
                      <p className="small">{c.ref}</p>
                    </div>
                    <span className={`pill ${p.cls}`}>{p.label}</span>
                  </button>
                );
              })}
              {data && data.cases.length === 0 && <p className="small">No refund requests yet.</p>}
            </div>
          </div>
          <div className="card">
            <h2 style={{ fontSize: 24, marginBottom: 14 }}>Latest payments</h2>
            <div className="feed">
              {(data?.payments ?? []).slice(0, 4).map((p) => (
                <div className="feed-row" key={p.ref}>
                  <div>
                    <strong>{fmt(p.amount)}</strong>
                    <p className="small">{p.name} · {p.ref}</p>
                  </div>
                  <span className={`pill ${p.status === "paid" ? "ok" : "info"}`}>{p.status === "refunded" ? "Refunded" : p.status === "refund_processing" ? "Refunding" : p.status === "refund_failed" ? "Needs a person" : "Paid"}</span>
                </div>
              ))}
              {data && data.payments.length === 0 && <p className="small">No payments yet.</p>}
            </div>
          </div>
        </aside>
      </div>
      <Footer />
    </div>
  );
}
