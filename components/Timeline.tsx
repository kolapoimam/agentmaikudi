import { Icon, type IconName } from "./Icon";
import { clock } from "@/lib/time";

export type StepView = { id: number; kind: string; title: string; detail: string | null; at: string };

const KIND: Record<string, { icon: IconName; tag: string }> = {
  find: { icon: "search", tag: "Find" },
  check: { icon: "rules", tag: "Check" },
  explain: { icon: "chat", tag: "Explain" },
  decide: { icon: "scale", tag: "Decide" },
  act: { icon: "bolt", tag: "Act" },
  email: { icon: "mail", tag: "Email" },
  done: { icon: "done", tag: "Done" },
  error: { icon: "alert", tag: "Needs a person" }
};

function RuleChips({ detail }: { detail: string }) {
  const rows = detail.split("\n").map((line) => {
    const ok = line.startsWith("Pass");
    const label = line.replace(/^(Pass|Fail) · /, "").split(". ")[0];
    return { ok, label };
  });
  return (
    <div className="rule-chips">
      {rows.map((r) => (
        <span key={r.label} className={r.ok ? "rc ok" : "rc no"}>
          <Icon name={r.ok ? "check" : "x"} size={16} /> {r.label}
        </span>
      ))}
    </div>
  );
}

export function Timeline({ steps, working, compact }: { steps: StepView[]; working?: string | false; compact?: boolean }) {
  return (
    <ol className="timeline" aria-live="polite">
      {steps.map((s) => {
        const k = KIND[s.kind] ?? KIND.explain;
        return (
          <li key={s.id} className={`k-${s.kind}`}>
            <span className="dot"><Icon name={k.icon} /></span>
            <div>
              <span className="tag">{k.tag} <span className="tag-time">· {clock(s.at)}</span></span>
              <p className="t">{s.title}</p>
              {s.detail && (compact && s.kind === "check" && /^(Pass|Fail) ·/.test(s.detail) ? <RuleChips detail={s.detail} /> : <p className="d">{s.detail}</p>)}
            </div>
          </li>
        );
      })}
      {working && (
        <li>
          <span className="dot" style={{ background: "var(--paper)" }}><span className="spin" /></span>
          <div><p className="t" style={{ color: "var(--muted)", fontWeight: 500 }}>{working}</p></div>
        </li>
      )}
    </ol>
  );
}

export const FINAL = ["refunded", "rejected", "refund_failed", "error", "expired", "cancelled"];

export function statusPill(status: string): { cls: string; label: string } {
  switch (status) {
    case "verifying":
      return { cls: "wait", label: "Waiting for code" };
    case "expired":
      return { cls: "no", label: "Code expired" };
    case "cancelled":
      return { cls: "wait", label: "Cancelled" };
    case "received":
    case "working":
      return { cls: "wait", label: "Reviewing" };
    case "refund_processing":
      return { cls: "info", label: "Refund in progress" };
    case "refunded":
      return { cls: "ok", label: "Refunded" };
    case "rejected":
      return { cls: "no", label: "Rejected" };
    case "refund_failed":
      return { cls: "no", label: "Needs a person" };
    default:
      return { cls: "no", label: "Needs a person" };
  }
}
