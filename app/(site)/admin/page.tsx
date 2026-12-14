"use client";
import Link from "next/link";
import { Fragment, useCallback, useEffect, useState } from "react";
import { Icon } from "@/components/Icon";
import { statusPill } from "@/components/Timeline";
import { CASE_FILTERS } from "@/lib/filters";
import { when } from "@/lib/time";

type Stats = {
  payments: number;
  collected: number;
  requests: number;
  refunded: number;
  refundedAmount: number;
  rejected: number;
  needs: number;
  progress: number;
  closed: number;
};
type Overview = {
  settings: { mode: "sandbox" | "live"; paused: boolean };
  stats: Stats;
  payments: { ref: string; mode: string; name: string; email: string; amount: number; status: string; created_at: string }[];
};
type CaseRow = { id: string; ref: string; payment_ref: string; email: string; status: string; amount: number | null; reason: string; created_at: string };
type CasePage = { page: number; pages: number; total: number; items: CaseRow[] };

const fmt = (n: number) => "₦" + n.toLocaleString("en-NG");
const time = (s: string) => when(s);

type Filters = { status: string; payment: string; case: string; email: string; min: string; max: string; from: string; to: string; mode: string };
const EMPTY: Filters = { status: "all", payment: "", case: "", email: "", min: "", max: "", from: "", to: "", mode: "" };
const LABELS: Record<keyof Filters, string> = { status: "Status", payment: "Payment", case: "Case", email: "Email", min: "Min ₦", max: "Max ₦", from: "From", to: "To", mode: "Mode" };
const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0);
const ERR = { error: "Something went wrong on our side. Try again in a moment." };

export default function Admin() {
  const [data, setData] = useState<Overview | null>(null);
  const [cases, setCases] = useState<CasePage | null>(null);
  const [applied, setApplied] = useState<Filters>(EMPTY);
  const [draft, setDraft] = useState<Filters>(EMPTY);
  const [showFilters, setShowFilters] = useState(false);
  const [menuId, setMenuId] = useState<string | null>(null);
  const [menuPos, setMenuPos] = useState<{ top: number; left: number; up: boolean } | null>(null);
  const [page, setPage] = useState(1);
  const [needLogin, setNeedLogin] = useState(false);
  const [pass, setPass] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [reviewMsg, setReviewMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [o, c] = await Promise.all([
      fetch("/api/admin/overview", { cache: "no-store" }),
      fetch(`/api/admin/cases?${new URLSearchParams({ ...Object.fromEntries(Object.entries(applied).filter(([, v]) => v !== "" && v !== "all")), page: String(page) })}`, { cache: "no-store" })
    ]);
    if (o.status === 401 || c.status === 401) {
      setNeedLogin(true);
      return;
    }
    setNeedLogin(false);
    if (o.ok) setData(await o.json().catch(() => null));
    if (c.ok) {
      const j: CasePage | null = await c.json().catch(() => null);
      if (j) {
        setCases(j);
        if (j.page > j.pages) setPage(j.pages);
      }
    }
  }, [applied, page]);

  useEffect(() => {
    load();
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, [load]);

  useEffect(() => {
    if (!menuId) return;
    const close = (e: MouseEvent) => {
      if (!(e.target as HTMLElement).closest(".kebab-wrap")) setMenuId(null);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setMenuId(null);
    const shut = () => setMenuId(null);
    document.addEventListener("click", close);
    document.addEventListener("keydown", esc);
    window.addEventListener("scroll", shut, true);
    window.addEventListener("resize", shut);
    return () => {
      document.removeEventListener("click", close);
      document.removeEventListener("keydown", esc);
      window.removeEventListener("scroll", shut, true);
      window.removeEventListener("resize", shut);
    };
  }, [menuId]);

  async function login(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const res = await fetch("/api/admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ passcode: pass })
    });
    const j = await res.json().catch(() => ERR);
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
    const j = await res.json().catch(() => ERR);
    setBusy(false);
    if (!res.ok) return setMsg(j.error ?? "Could not save");
    load();
  }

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
    const j = await res.json().catch(() => ERR);
    setBusy(false);
    if (!res.ok) return setReviewMsg(j.error ?? "Could not save");
    setOpenId(null);
    setNote("");
    load();
  }

  function applyFilters(next: Filters) {
    setApplied(next);
    setDraft(next);
    setPage(1);
    setOpenId(null);
    setMenuId(null);
  }
  const pickFilter = (status: string) => applyFilters({ ...EMPTY, status });
  const activeCount = (Object.keys(EMPTY) as (keyof Filters)[]).filter((k) => applied[k] !== EMPTY[k]).length;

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
  const st = data.stats;
  const decided = st.refunded + st.rejected;

  return (
    <div className="stack">
      <div className="admin-head">
        <h1 style={{ fontSize: 36 }}>Control room</h1>
        <div className="admin-controls">
          <div className="seg sm" role="group" aria-label="Money mode">
            <button type="button" aria-pressed={s.mode === "sandbox"} disabled={busy} onClick={() => update({ mode: "sandbox" })}>Sandbox</button>
            <button type="button" className="live" aria-pressed={s.mode === "live"} disabled={busy} onClick={() => update({ mode: "live" })}>Live</button>
          </div>
          <label className="switch sm">
            <input type="checkbox" checked={s.paused} disabled={busy} onChange={(e) => update({ paused: e.target.checked })} />
            {s.paused ? "Paused" : "Running"}
          </label>
          <Link className="btn ghost sm" href="/live" target="_blank"><Icon name="live" size={16} /> Live board</Link>
          <button className="btn ghost sm" type="button" onClick={async () => { await fetch("/api/admin/logout", { method: "POST" }); load(); }}>Sign out</button>
        </div>
      </div>

      {msg && <div className="notice err" role="alert"><Icon name="alert" /><p>{msg}</p></div>}

      <div className="stat-cards">
        <div className="stat-card">
          <span className="sc-label">Payments</span>
          <b>{st.payments}</b>
          <span className="sc-sub">{fmt(st.collected)} collected</span>
        </div>
        <div className="stat-card">
          <span className="sc-label">Refund requests</span>
          <b>{st.requests}</b>
          <span className="sc-sub">{st.progress} in progress now · {st.closed} cancelled or expired</span>
        </div>
        <div className="stat-card">
          <span className="sc-label">Refunded</span>
          <b>{st.refunded}</b>
          <span className="sc-sub">{pct(st.refunded, decided)}% approved · {fmt(st.refundedAmount)} returned</span>
        </div>
        <div className="stat-card">
          <span className="sc-label">Rejected</span>
          <b>{st.rejected}</b>
          <span className="sc-sub">{pct(st.rejected, decided)}% of decisions</span>
        </div>
        <button
          type="button"
          className={`stat-card ${st.needs > 0 ? "alert" : "clear"}`}
          onClick={() => pickFilter("needs")}
          disabled={st.needs === 0}
        >
          <span className="sc-label">{st.needs > 0 ? <><Icon name="alert" size={14} /> Needs a person</> : "Needs a person"}</span>
          <b>{st.needs}</b>
          <span className="sc-sub">{st.needs > 0 ? "Tap to review now" : "All clear"}</span>
        </button>
      </div>

      <div className="card">
        <div className="table-head">
          <h2 style={{ fontSize: 24 }}>Refund cases</h2>
          <button type="button" className="btn ghost sm filter-btn" aria-expanded={showFilters} onClick={() => setShowFilters(!showFilters)}>
            <Icon name="filter" size={16} /> Filters {activeCount > 0 && <span className="filter-count">{activeCount}</span>}
          </button>
        </div>
        {showFilters && (
          <form
            className="filter-panel"
            onSubmit={(e) => {
              e.preventDefault();
              applyFilters(draft);
            }}
          >
            <div className="filter-grid">
              <div className="field">
                <label htmlFor="f-status">Status</label>
                <select id="f-status" value={draft.status} onChange={(e) => setDraft({ ...draft, status: e.target.value })}>
                  {Object.entries(CASE_FILTERS).map(([k, f]) => (
                    <option key={k} value={k}>{f.label}</option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="f-payment">Payment reference</label>
                <input id="f-payment" placeholder="MK-7Q4ZPA" value={draft.payment} onChange={(e) => setDraft({ ...draft, payment: e.target.value.toUpperCase() })} />
              </div>
              <div className="field">
                <label htmlFor="f-case">Case reference</label>
                <input id="f-case" placeholder="RF-KRWQ86" value={draft.case} onChange={(e) => setDraft({ ...draft, case: e.target.value.toUpperCase() })} />
              </div>
              <div className="field">
                <label htmlFor="f-email">Email contains</label>
                <input id="f-email" placeholder="gmail.com" value={draft.email} onChange={(e) => setDraft({ ...draft, email: e.target.value })} />
              </div>
              <div className="field">
                <label htmlFor="f-min">Amount from (₦)</label>
                <input id="f-min" inputMode="numeric" value={draft.min} onChange={(e) => setDraft({ ...draft, min: e.target.value.replace(/\D/g, "") })} />
              </div>
              <div className="field">
                <label htmlFor="f-max">Amount to (₦)</label>
                <input id="f-max" inputMode="numeric" value={draft.max} onChange={(e) => setDraft({ ...draft, max: e.target.value.replace(/\D/g, "") })} />
              </div>
              <div className="field">
                <label htmlFor="f-from">From date</label>
                <input id="f-from" type="date" value={draft.from} onChange={(e) => setDraft({ ...draft, from: e.target.value })} />
              </div>
              <div className="field">
                <label htmlFor="f-to">To date</label>
                <input id="f-to" type="date" value={draft.to} onChange={(e) => setDraft({ ...draft, to: e.target.value })} />
              </div>
              <div className="field">
                <label htmlFor="f-mode">Mode</label>
                <select id="f-mode" value={draft.mode} onChange={(e) => setDraft({ ...draft, mode: e.target.value })}>
                  <option value="">Any</option>
                  <option value="sandbox">Sandbox</option>
                  <option value="live">Live</option>
                </select>
              </div>
            </div>
            <div className="filter-actions">
              <button type="button" className="btn ghost sm" onClick={() => applyFilters(EMPTY)}>Clear all</button>
              <button type="submit" className="btn sm">Apply filters</button>
            </div>
          </form>
        )}
        {activeCount > 0 && (
          <div className="active-filters">
            {(Object.keys(EMPTY) as (keyof Filters)[])
              .filter((k) => applied[k] !== EMPTY[k])
              .map((k) => (
                <span className="af" key={k}>
                  {LABELS[k]}: {k === "status" ? CASE_FILTERS[applied.status].label : applied[k]}
                </span>
              ))}
          </div>
        )}
        <div className="scroll-x">
          <table className="table">
            <thead><tr><th>Time</th><th>Case</th><th>Payment</th><th>Amount</th><th>From</th><th>Status</th><th aria-label="Actions"></th></tr></thead>
            <tbody>
              {(cases?.items ?? []).map((c) => {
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
                      <td><span className={`pill ${p.cls}`}>{p.label}</span></td>
                      <td style={{ textAlign: "right" }}>
                        <div className="kebab-wrap">
                          <button
                            type="button"
                            className="kebab"
                            aria-label={`Actions for ${c.ref}`}
                            aria-haspopup="menu"
                            aria-expanded={menuId === c.id}
                            onClick={(e) => {
                              if (menuId === c.id) return setMenuId(null);
                              const r = e.currentTarget.getBoundingClientRect();
                              const width = 210;
                              const height = needs ? 150 : 110;
                              const up = window.innerHeight - r.bottom < height + 16;
                              setMenuPos({
                                top: up ? r.top - height - 6 : r.bottom + 6,
                                left: Math.max(8, Math.min(r.right - width, window.innerWidth - width - 8)),
                                up
                              });
                              setMenuId(c.id);
                            }}
                          >
                            <Icon name="more" size={18} />
                          </button>
                          {menuId === c.id && menuPos && (
                            <div className="menu" role="menu" style={{ top: menuPos.top, left: menuPos.left }}>
                              <Link role="menuitem" href={`/case/${c.id}`} target="_blank"><Icon name="eye" size={16} /> View case</Link>
                              {needs && (
                                <button
                                  role="menuitem"
                                  type="button"
                                  onClick={() => {
                                    setOpenId(c.id);
                                    setNote("");
                                    setReviewMsg(null);
                                    setMenuId(null);
                                  }}
                                >
                                  <Icon name="scale" size={16} /> Review
                                </button>
                              )}
                              <button
                                role="menuitem"
                                type="button"
                                onClick={() => {
                                  navigator.clipboard?.writeText(c.ref).catch(() => {});
                                  setMenuId(null);
                                }}
                              >
                                <Icon name="copy" size={16} /> Copy case reference
                              </button>
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                    {open && (
                      <tr>
                        <td colSpan={7} style={{ background: "var(--cream)" }}>
                          <div className="stack" style={{ padding: 8 }}>
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                              <b>Review {c.ref}</b>
                              <button type="button" className="chip" onClick={() => setOpenId(null)}>Close</button>
                            </div>
                            <p className="small">Reason from the customer: <b>{c.reason}</b></p>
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
              {cases && cases.items.length === 0 && (
                <tr><td colSpan={7}>{activeCount === 0 ? "No refund requests yet." : "No cases match these filters."}</td></tr>
              )}
            </tbody>
          </table>
        </div>
        {cases && cases.total > 0 && (
          <div className="pager">
            <button type="button" className="chip" disabled={cases.page <= 1} onClick={() => { setPage(cases.page - 1); setOpenId(null); }}>
              Previous
            </button>
            <span className="small">
              Page {cases.page} of {cases.pages} · {cases.total} {cases.total === 1 ? "case" : "cases"}
            </span>
            <button type="button" className="chip" disabled={cases.page >= cases.pages} onClick={() => { setPage(cases.page + 1); setOpenId(null); }}>
              Next
            </button>
          </div>
        )}
      </div>

      <div className="card">
        <h2 style={{ fontSize: 24, marginBottom: 12 }}>Latest payments</h2>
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
