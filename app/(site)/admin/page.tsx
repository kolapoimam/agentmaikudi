"use client";
import Link from "next/link";
import { Fragment, useCallback, useEffect, useState } from "react";
import { Icon } from "@/components/Icon";
import { statusPill } from "@/components/Timeline";

type Overview = {
  settings: { mode: "sandbox" | "live"; paused: boolean };
  setup: Record<string, boolean>;
  cases: { id: string; ref: string; payment_ref: string; email: string; status: string; amount: number | null; created_at: string; mode: string; reason: string }[];
  payments: { ref: string; mode: string; name: string; email: string; amount: number; status: string; created_at: string }[];
};

const SETUP_LABELS: Record<string, string> = {
  database: "Database connected",
  model: "AI model",
  email: "Email key",
  sandboxKey: "Sandbox payment key",
  sandboxWebhook: "Sandbox webhook secret",
  liveKey: "Live payment key",
  liveWebhook: "Live webhook secret"
};
const fmt = (n: number) => "₦" + n.toLocaleString("en-NG");
const time = (s: string) => new Date(s).toLocaleTimeString("en-NG", { hour: "2-digit", minute: "2-digit" });

export default function Admin() {
  const [data, setData] = useState<Overview | null>(null);
  const [needLogin, setNeedLogin] = useState(false);
  const [pass, setPass] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [reviewMsg, setReviewMsg] = useState<string | null>(null);

  async function review(id: string, action: "approve" | "reject") {
    if (action === "reject" && note.trim().length < 5) return setReviewMsg("Write a short reason for the customer first.");
    if (action === "approve" && !confirm("Approve and refund this payment in full?")) return;
    setBusy(true);
    setReviewMsg(null);
    const res = await fetch(`/api/admin/cases/${id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, note })
    });
    const j = await res.json().catch(() => ({ error: "Something went wrong on our side. Try again in a moment." }));
    setBusy(false);
    if (!res.ok) return setReviewMsg(j.error ?? "Could not save");
    setOpenId(null);
    setNote("");
    load();
  }

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/overview", { cache: "no-store" });
    if (res.status === 401) {
      setNeedLogin(true);
      return;
    }
    if (!res.ok) return;
    setNeedLogin(false);
    setData(await res.json().catch(() => null));
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 4000);
    return () => clearInterval(t);
  }, [load]);

  async function login(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const res = await fetch("/api/admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ passcode: pass })
    });
    const j = await res.json().catch(() => ({ error: "Something went wrong on our side. Try again in a moment." }));
    if (!res.ok) return setMsg(j.error ?? "Could not sign in");
    setPass("");
    load();
  }

  async function update(patch: { mode?: "sandbox" | "live"; paused?: boolean }) {
    if (patch.mode === "live" && !confirm("Switch to Live? New payments will charge real cards, up to ₦5,000 each.")) return;
    setBusy(true);
    setMsg(null);
    const res = await fetch("/api/admin/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch)
    });
    const j = await res.json().catch(() => ({ error: "Something went wrong on our side. Try again in a moment." }));
    setBusy(false);
    if (!res.ok) return setMsg(j.error ?? "Could not save");
    load();
  }

  if (needLogin)
    return (
      <form className="narrow card stack" onSubmit={login}>
        <h1 style={{ fontSize: 32 }}>Admin</h1>
        <div className="field">
          <label htmlFor="pass">Passcode</label>
          <input id="pass" type="password" autoComplete="current-password" value={pass} onChange={(e) => setPass(e.target.value)} />
        </div>
        {msg && <div className="notice err" role="alert"><Icon name="alert" /><p>{msg}</p></div>}
        <button className="btn block" type="submit"><Icon name="lock" /> Sign in</button>
      </form>
    );
  if (!data) return <div style={{ display: "flex", gap: 12 }}><span className="spin" /><p>Loading…</p></div>;

  const s = data.settings;
  return (
    <div className="stack">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
        <h1 style={{ fontSize: 40 }}>Control room</h1>
        <div style={{ display: "flex", gap: 8 }}>
          <Link className="btn ghost" href="/live" target="_blank"><Icon name="live" /> Open live board</Link>
          <button className="btn ghost" type="button" onClick={async () => { await fetch("/api/admin/logout", { method: "POST" }); load(); }}>Sign out</button>
        </div>
      </div>

      {msg && <div className="notice err" role="alert"><Icon name="alert" /><p>{msg}</p></div>}
      {data.cases.some((c) => c.status === "refund_failed" || c.status === "error") && (
        <div className="notice err" role="status">
          <Icon name="alert" />
          <p>
            <b>{data.cases.filter((c) => c.status === "refund_failed" || c.status === "error").length} case(s) need a person.</b> Open Review on
            the case below to approve or reject it.
          </p>
        </div>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 24 }}>
        <div className="card stack">
          <h2 style={{ fontSize: 24 }}>Money mode</h2>
          <div className="seg" role="group" aria-label="Money mode">
            <button type="button" aria-pressed={s.mode === "sandbox"} disabled={busy} onClick={() => update({ mode: "sandbox" })}>Sandbox</button>
            <button type="button" className="live" aria-pressed={s.mode === "live"} disabled={busy} onClick={() => update({ mode: "live" })}>Live</button>
          </div>
          <p className="small">Applies to new payments. Each refund always uses the mode its payment was made in.</p>
          <label className="switch">
            <input type="checkbox" checked={s.paused} disabled={busy} onChange={(e) => update({ paused: e.target.checked })} />
            {s.paused ? "Paused. No new payments or refunds" : "Running"}
          </label>
        </div>
        <div className="card stack">
          <h2 style={{ fontSize: 24 }}>Setup check</h2>
          <ul className="checklist">
            {Object.entries(SETUP_LABELS).map(([k, label]) => (
              <li key={k}>
                <span className={data.setup[k] ? "yes" : "no"}><Icon name={data.setup[k] ? "check" : "x"} size={18} /></span>
                {label}
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="card">
        <h2 style={{ fontSize: 24, marginBottom: 12 }}>Refund cases</h2>
        <div className="scroll-x">
          <table className="table">
            <thead><tr><th>Time</th><th>Case</th><th>Payment</th><th>Amount</th><th>From</th><th>Status</th></tr></thead>
            <tbody>
              {data.cases.map((c) => {
                const p = statusPill(c.status);
                const needs = c.status === "refund_failed" || c.status === "error";
                const open = openId === c.id;
                return (
                  <Fragment key={c.id}>
                    <tr>
                      <td>{time(c.created_at)}</td>
                      <td><Link href={`/case/${c.id}`}>{c.ref}</Link></td>
                      <td>{c.payment_ref}</td>
                      <td>{c.amount ? fmt(c.amount) : "None"}</td>
                      <td>{c.email}</td>
                      <td>
                        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                          <span className={`pill ${p.cls}`}>{p.label}</span>
                          {needs && (
                            <button
                              type="button"
                              className="chip"
                              aria-expanded={open}
                              onClick={() => {
                                setOpenId(open ? null : c.id);
                                setNote("");
                                setReviewMsg(null);
                              }}
                            >
                              {open ? "Close" : "Review"}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                    {open && (
                      <tr>
                        <td colSpan={6} style={{ background: "var(--cream)" }}>
                          <div className="stack" style={{ padding: 8 }}>
                            <p className="small">
                              Reason from the customer: <b>{c.reason}</b>
                            </p>
                            <div className="field">
                              <label htmlFor={`note-${c.id}`}>Message to the customer</label>
                              <textarea
                                id={`note-${c.id}`}
                                value={note}
                                onChange={(e) => setNote(e.target.value)}
                                maxLength={600}
                                placeholder="Required when rejecting. Optional when approving."
                              />
                            </div>
                            {reviewMsg && <div className="notice err" role="alert"><Icon name="alert" /><p>{reviewMsg}</p></div>}
                            <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
                              <button className="btn" type="button" disabled={busy} onClick={() => review(c.id, "approve")}>
                                <Icon name="check" /> Approve and refund
                              </button>
                              <button className="btn danger" type="button" disabled={busy} onClick={() => review(c.id, "reject")}>
                                <Icon name="x" /> Reject with reason
                              </button>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
              {data.cases.length === 0 && <tr><td colSpan={6}>No refund requests yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card">
        <h2 style={{ fontSize: 24, marginBottom: 12 }}>Payments</h2>
        <div className="scroll-x">
          <table className="table">
            <thead><tr><th>Time</th><th>Reference</th><th>Mode</th><th>Name</th><th>Amount</th><th>Status</th></tr></thead>
            <tbody>
              {data.payments.map((p) => (
                <tr key={p.ref}>
                  <td>{time(p.created_at)}</td>
                  <td>{p.ref}</td>
                  <td>{p.mode === "live" ? "Live" : "Sandbox"}</td>
                  <td>{p.name}</td>
                  <td>{fmt(p.amount)}</td>
                  <td>{p.status.replace(/_/g, " ")}</td>
                </tr>
              ))}
              {data.payments.length === 0 && <tr><td colSpan={6}>No payments yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
