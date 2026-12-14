import { config } from "@/lib/config";
import { db } from "@/lib/db";
import { markPaid } from "@/lib/events";
import { mockPayments } from "@/lib/payments";

export const dynamic = "force-dynamic";

// Local testing only. Acts as the payment page and pays straight away.
export async function GET(req: Request) {
  if (!config.mockProvider()) return new Response("Not found", { status: 404 });
  const id = new URL(req.url).searchParams.get("id") ?? "";
  const c = mockPayments.completeCheckout(id);
  if (!c) return new Response("Not found", { status: 404 });
  const p = await db().getPaymentByCheckout(id);
  if (p) await markPaid(p, c.chargeId);
  const target = new URL(c.successUrl);
  target.searchParams.set("checkout_id", id);
  return Response.redirect(target.toString(), 302);
}
