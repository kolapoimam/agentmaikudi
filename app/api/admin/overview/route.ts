import { isAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { maskEmail } from "@/lib/format";
import { fail, json, safe } from "@/lib/http";

export const dynamic = "force-dynamic";

const PAID = ["paid", "refund_processing", "refunded", "refund_failed"];

export const GET = safe(async function handler() {
  if (!(await isAdmin())) return fail("Sign in first.", 401);
  const store = db();
  const [settings, cases, pays, latest] = await Promise.all([
    store.getSettings(),
    store.caseStatuses(),
    store.paymentStatuses(),
    store.recentPayments(10)
  ]);
  const paid = pays.filter((p) => PAID.includes(p.status));
  const count = (list: string[]) => cases.filter((c) => list.includes(c.status)).length;
  const refunded = cases.filter((c) => c.status === "refunded");
  return json({
    settings,
    stats: {
      payments: paid.length,
      collected: paid.reduce((n, p) => n + p.amount, 0),
      requests: cases.length,
      refunded: refunded.length,
      refundedAmount: refunded.reduce((n, c) => n + (c.amount ?? 0), 0),
      rejected: count(["rejected"]),
      needs: count(["refund_failed", "error"]),
      progress: count(["verifying", "received", "working", "refund_processing"]),
      closed: count(["cancelled", "expired"])
    },
    payments: latest.map((p) => ({
      ref: p.ref,
      mode: p.mode,
      name: p.name,
      email: maskEmail(p.email),
      amount: p.amount,
      status: p.status,
      created_at: p.created_at
    }))
  });
});
