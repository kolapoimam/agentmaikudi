import { db } from "@/lib/db";
import { refreshRefund } from "@/lib/events";
import { maskEmail } from "@/lib/format";
import { fail, json, safe } from "@/lib/http";

export const dynamic = "force-dynamic";

export const GET = safe(async function handler(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const store = db();
  let c = await store.getCase(id);
  if (!c) return fail("Not found", 404);
  if (c.status === "refund_processing") {
    const p = await store.getPaymentByRef(c.payment_ref);
    if (p) {
      await refreshRefund(p);
      c = (await store.getCase(id)) ?? c;
    }
  }
  const steps = await store.listSteps(c.id);
  return json({
    case: {
      id: c.id,
      ref: c.ref,
      payment_ref: c.payment_ref,
      mode: c.mode,
      email: maskEmail(c.email),
      reason: c.reason,
      status: c.status,
      decision: c.decision,
      explanation: c.explanation,
      amount: c.amount,
      created_at: c.created_at
    },
    steps: steps.map((s) => ({ id: s.id, kind: s.kind, title: s.title, detail: s.detail, at: s.created_at }))
  });
});
