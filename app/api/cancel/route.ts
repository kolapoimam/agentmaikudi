import { clientIp, rateLimited } from "@/lib/auth";
import { db } from "@/lib/db";
import { sendEmail } from "@/lib/email";
import { body, fail, json, safe, text } from "@/lib/http";
import { cancelTokenMatches } from "@/lib/otp";

export const dynamic = "force-dynamic";

const CAN_CANCEL = ["verifying", "received", "working", "refund_failed", "error"];

// The customer says they didn't ask for this refund. Stop it if money hasn't moved, flag it if it has.
export const POST = safe(async function handler(req: Request) {
  if (rateLimited("cancel:" + clientIp(req), 10, 60_000)) return fail("Too many tries. Wait a minute.", 429);
  const b = await body(req);
  const id = text(b.id, 40);
  const token = text(b.t, 64);
  const store = db();
  const c = await store.getCase(id);
  if (!c || !cancelTokenMatches(c.id, token)) return fail("This link isn’t valid.", 404);

  if (c.status === "cancelled") return json({ state: "cancelled", ref: c.ref });
  if (c.status === "rejected" || c.status === "expired") return json({ state: "nothing", ref: c.ref });

  if (CAN_CANCEL.includes(c.status)) {
    await store.updateCase(c.id, { status: "cancelled", otp_hash: null });
    await store.addStep(c.id, "error", "Cancelled by the customer", "They said they didn’t ask for this refund. Nothing was refunded.");
    const p = await store.getPaymentByRef(c.payment_ref);
    const mail = await sendEmail({
      kind: "cancelled",
      to: c.email,
      name: p && p.email === c.email ? p.name : "there",
      mode: c.mode,
      amount: p?.amount ?? 0,
      paymentRef: c.payment_ref,
      caseRef: c.ref
    });
    await store.addStep(c.id, "email", mail.ok ? "Emailed the customer" : "Email did not send", mail.ok ? "Request cancelled" : mail.error ?? null);
    return json({ state: "cancelled", ref: c.ref });
  }

  // Money already moving. It can only go back to the card that paid, so flag it for the team.
  await store.addStep(c.id, "error", "Customer reported this refund", "They said they didn’t ask for it. The refund can only go back to the card that paid.");
  return json({ state: "reported", ref: c.ref });
});
