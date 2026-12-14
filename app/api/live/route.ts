import { db } from "@/lib/db";
import { refreshRefund } from "@/lib/events";
import { maskEmail } from "@/lib/format";
import { json, safe } from "@/lib/http";

export const dynamic = "force-dynamic";

export const GET = safe(async function handler() {
  const store = db();
  const pending = (await store.recentCases(8)).filter((c) => c.status === "refund_processing").slice(0, 3);
  for (const c of pending) {
    const p = await store.getPaymentByRef(c.payment_ref);
    if (p) await refreshRefund(p);
  }
  const [settings, cases, pays] = await Promise.all([store.getSettings(), store.recentCases(8), store.recentPayments(12)]);
  const withSteps = await Promise.all(
    cases.map(async (c) => ({
      id: c.id,
      ref: c.ref,
      payment_ref: c.payment_ref,
      mode: c.mode,
      email: maskEmail(c.email),
      status: c.status,
      decision: c.decision,
      explanation: c.explanation,
      amount: c.amount,
      created_at: c.created_at,
      steps: (await store.listSteps(c.id)).map((s) => ({ id: s.id, kind: s.kind, title: s.title, detail: s.detail, at: s.created_at }))
    }))
  );
  const paid = pays.filter((p) => p.status !== "pending" && p.status !== "failed");
  return json({
    mode: settings.mode,
    paused: settings.paused,
    cases: withSteps,
    payments: paid.map((p) => ({
      ref: p.ref,
      name: p.name.split(/\s+/)[0],
      amount: p.amount,
      status: p.status,
      mode: p.mode,
      at: p.paid_at ?? p.created_at
    })),
    totals: {
      payments: paid.length,
      refunded: cases.filter((c) => c.status === "refunded" || c.status === "refund_processing").length,
      rejected: cases.filter((c) => c.status === "rejected").length
    }
  });
});
