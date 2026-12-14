import { db } from "@/lib/db";
import { refreshPayment } from "@/lib/events";
import { maskEmail } from "@/lib/format";
import { fail, json, safe } from "@/lib/http";

export const dynamic = "force-dynamic";

export const GET = safe(async function handler(_req: Request, ctx: { params: Promise<{ ref: string }> }) {
  const { ref } = await ctx.params;
  if (!/^MK-[A-Z0-9]{6}$/.test(ref)) return fail("Not found", 404);
  const p = await db().getPaymentByRef(ref);
  if (!p) return fail("Not found", 404);
  const fresh = await refreshPayment(p);
  return json({
    ref: fresh.ref,
    status: fresh.status,
    amount: fresh.amount,
    mode: fresh.mode,
    name: fresh.name.split(/\s+/)[0],
    email: maskEmail(fresh.email)
  });
});
