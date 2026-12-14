"use client";
import Link from "next/link";
import { use } from "react";
import { Icon } from "@/components/Icon";
import { FINAL, statusPill, Timeline, type StepView } from "@/components/Timeline";
import { usePoll } from "@/components/usePoll";
import { when } from "@/lib/time";

type CaseView = {
  case: {
    ref: string;
    payment_ref: string;
    mode: string;
    status: string;
    decision: string | null;
    explanation: string | null;
    amount: number | null;
    reason: string;
    created_at: string;
  };
  steps: StepView[];
};
const fmt = (n: number) => "₦" + n.toLocaleString("en-NG");

export default function CasePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { data, error } = usePoll<CaseView>(`/api/case/${id}`, (d) => (d && FINAL.includes(d.case.status) ? 8000 : 1000));

  if (error && !data)
    return (
      <div className="narrow card stack">
        <h1 style={{ fontSize: 32 }}>We can’t find that request</h1>
        <Link className="btn" href="/refund">Start a new request</Link>
      </div>
    );
  if (!data) return <div className="narrow" style={{ display: "flex", gap: 12 }}><span className="spin" /><p>Loading…</p></div>;

  const c = data.case;
  const pill = statusPill(c.status);
  const working = c.status === "received" || c.status === "working";

  return (
    <div className="narrow stack">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
        <div>
          <p className="small">Refund request {c.ref} · {when(c.created_at)}</p>
          <h1 style={{ fontSize: 34, marginTop: 4 }}>
            {c.amount ? fmt(c.amount) : "Refund"} for <span style={{ whiteSpace: "nowrap" }}>{c.payment_ref}</span>
          </h1>
        </div>
        <span className={`pill ${pill.cls}`}>{pill.label}</span>
      </div>

      {c.status === "verifying" && (
        <div className="notice">
          <Icon name="mail" />
          <p>
            Waiting for the 6 digit code from the customer’s email. <Link href={`/refund/verify?case=${id}`}>Enter the code</Link>
          </p>
        </div>
      )}
      {c.status === "cancelled" && (
        <div className="decision no">
          <h2>Cancelled by the customer</h2>
          <p>The customer said they didn’t ask for this refund, so nothing was refunded.</p>
        </div>
      )}
      {c.status === "expired" && (
        <div className="decision no">
          <h2>Request closed</h2>
          <p>The code wasn’t confirmed, so nothing was refunded. Start a new request to try again.</p>
        </div>
      )}
      {c.decision === "approve" && (
        <div className="decision ok">
          <h2>{c.status === "refunded" ? "Refund sent" : "Approved, refund on its way"}</h2>
          <p>{c.explanation}</p>
        </div>
      )}
      {c.decision === "reject" && (
        <div className="decision no">
          <h2>Not approved</h2>
          <p>{c.explanation}</p>
        </div>
      )}

      <div className="card">
        <Timeline
          steps={data.steps}
          working={c.status === "verifying" ? "Waiting for the customer’s code" : working ? "Mai Kudi is working" : c.status === "refund_processing" ? "Waiting for the refund to complete" : false}
        />
      </div>

      {c.mode === "sandbox" && <p className="small"><Icon name="lock" size={14} /> Test mode. No real money moved.</p>}
    </div>
  );
}
