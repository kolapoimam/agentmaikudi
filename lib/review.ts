// A person in the control room settles a case the agent couldn't finish.
import { db, type RefundCase } from "./db";
import { sendEmail } from "./email";
import { caseUrl } from "./events";
import { naira } from "./format";
import { cancelUrl } from "./otp";
import { payments, PaymentsError } from "./payments";

export const NEEDS_PERSON = ["refund_failed", "error"];

function clean(text: string): string {
  return text.replace(/\s+/g, " ").trim().slice(0, 600);
}

export async function personApprove(c: RefundCase, note: string): Promise<{ ok: boolean; error?: string }> {
  const store = db();
  const p = await store.getPaymentByRef(c.payment_ref);
  if (!p) return { ok: false, error: "There is no payment with that reference, so nothing can be refunded." };
  if (["refund_processing", "refunded"].includes(p.status)) return { ok: false, error: "This payment already has a refund." };
  if (!p.charge_id || p.status === "pending" || p.status === "failed") {
    return { ok: false, error: "This payment never went through, so nothing can be refunded." };
  }

  const explanation = clean(note) || `A member of the team reviewed your request and approved a full refund of ${naira(p.amount)}.`;
  const refundRef = `${c.ref}-P${Date.now().toString(36).slice(-4).toUpperCase()}`;
  await store.updatePayment(p.ref, { status: "refund_processing", refund_ref: refundRef });
  try {
    const r = await payments.createRefund(p.mode, p.charge_id, refundRef, c.reason || "Approved by the team");
    await store.updatePayment(p.ref, { refund_id: r.refundId });
  } catch (e) {
    await store.updatePayment(p.ref, { status: "paid", refund_ref: null });
    console.error(
      "person refund failed",
      JSON.stringify({ payment: p.ref, status: e instanceof PaymentsError ? e.status : null, code: e instanceof PaymentsError ? e.code : null, message: e instanceof Error ? e.message : String(e) })
    );
    return { ok: false, error: `The payment system didn’t accept the refund. ${e instanceof Error ? e.message : ""}`.trim() };
  }

  await store.updateCase(c.id, { status: "refund_processing", decision: "approve", explanation, amount: p.amount });
  await store.addStep(c.id, "decide", "Approved by a person", explanation);
  await store.addStep(c.id, "act", "Refund issued", `Full refund of ${naira(p.amount)} started.`);
  const mail = await sendEmail({
    kind: "approved",
    to: p.email,
    name: p.name,
    mode: p.mode,
    amount: p.amount,
    paymentRef: p.ref,
    caseRef: c.ref,
    caseUrl: caseUrl(c.id),
    cancelUrl: cancelUrl(c.id),
    explanation
  });
  await store.addStep(c.id, "email", mail.ok ? "Emailed the customer" : "Email did not send", mail.ok ? "Refund approved" : mail.error ?? null);
  return { ok: true };
}

export async function personReject(c: RefundCase, reason: string): Promise<{ ok: boolean; error?: string }> {
  const store = db();
  const why = clean(reason);
  if (why.length < 5) return { ok: false, error: "Write a short reason for the customer." };
  const p = await store.getPaymentByRef(c.payment_ref);
  const payer = p && p.email.toLowerCase() === c.email.toLowerCase();
  await store.updateCase(c.id, { status: "rejected", decision: "reject", explanation: why });
  await store.addStep(c.id, "decide", "Rejected by a person", why);
  const mail = await sendEmail({
    kind: "rejected",
    to: c.email,
    name: payer ? p!.name : "there",
    mode: p?.mode ?? c.mode,
    amount: p?.amount ?? 0,
    paymentRef: c.payment_ref,
    caseRef: c.ref,
    caseUrl: caseUrl(c.id),
    explanation: why
  });
  await store.addStep(c.id, "email", mail.ok ? "Emailed the customer" : "Email did not send", mail.ok ? "Refund rejected, with the reason" : mail.error ?? null);
  return { ok: true };
}
