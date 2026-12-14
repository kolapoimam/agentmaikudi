// What happens when money moves. Used by webhooks and by the status check that runs when someone opens a page.
import type { Mode } from "./config";
import { config } from "./config";
import { db, type Payment } from "./db";
import { sendEmail } from "./email";
import { payments } from "./payments";

export async function markPaid(payment: Payment, chargeId: string | null, paidAt?: string): Promise<void> {
  const store = db();
  if (payment.status === "pending" || payment.status === "failed") {
    await store.updatePayment(payment.ref, {
      status: "paid",
      charge_id: chargeId ?? payment.charge_id,
      paid_at: paidAt ?? new Date().toISOString()
    });
  } else if (chargeId && !payment.charge_id) {
    await store.updatePayment(payment.ref, { charge_id: chargeId });
  }
  if (await store.claimReceipt(payment.ref)) {
    const r = await sendEmail({
      kind: "receipt",
      to: payment.email,
      name: payment.name,
      mode: payment.mode,
      amount: payment.amount,
      paymentRef: payment.ref
    });
    if (!r.ok) console.error("receipt email failed", payment.ref, r.error);
  }
}

export async function markRefundDone(payment: Payment, outcome: "success" | "failed"): Promise<void> {
  const store = db();
  if (outcome === "success" && payment.status === "refunded") return;
  if (outcome === "failed" && payment.status === "refund_failed") return;

  await store.updatePayment(payment.ref, { status: outcome === "success" ? "refunded" : "refund_failed" });
  const refCase = payment.refund_ref ? await store.getCaseByRef(payment.refund_ref.replace(/-P[A-Z0-9]{4}$/, "")) : null;
  if (refCase) {
    await store.updateCase(refCase.id, { status: outcome === "success" ? "refunded" : "refund_failed" });
    await store.addStep(
      refCase.id,
      outcome === "success" ? "done" : "error",
      outcome === "success" ? "Refund sent" : "Refund could not be completed",
      outcome === "success"
        ? "The money has left us. The customer has been told."
        : "Handed to a person to follow up."
    );
  }
  const r = await sendEmail({
    kind: outcome === "success" ? "refund_sent" : "refund_failed",
    to: payment.email,
    name: payment.name,
    mode: payment.mode,
    amount: payment.amount,
    paymentRef: payment.ref,
    caseRef: refCase?.ref
  });
  if (refCase) {
    await store.addStep(
      refCase.id,
      "email",
      r.ok ? "Emailed the customer" : "Email did not send",
      r.ok ? (outcome === "success" ? "Refund sent" : "Refund delayed") : r.error ?? null
    );
  }
}

/** Ask the payments API for the latest state of a pending payment. Safe to call often. */
export async function refreshPayment(payment: Payment): Promise<Payment> {
  if (payment.status !== "pending" || !payment.checkout_id) return payment;
  try {
    const s = await payments.getCheckout(payment.mode, payment.checkout_id);
    const ok = s.chargeStatus ? ["succeeded", "accepted", "SUCCEEDED", "ACCEPTED"].includes(s.chargeStatus) : s.status === "completed";
    if (ok && s.chargeId) {
      await markPaid(payment, s.chargeId);
    } else if (s.status === "expired" || s.status === "cancelled") {
      await db().updatePayment(payment.ref, { status: "failed" });
    }
  } catch (e) {
    console.error("refreshPayment", payment.ref, e instanceof Error ? e.message : e);
  }
  return (await db().getPaymentByRef(payment.ref)) ?? payment;
}

const lastRefundCheck = new Map<string, number>();

/** Ask the payments API whether a refund in progress has finished. Used when a webhook is late or missing. */
export async function refreshRefund(payment: Payment): Promise<void> {
  if (payment.status !== "refund_processing" || !payment.refund_id) return;
  const now = Date.now();
  if (now - (lastRefundCheck.get(payment.ref) ?? 0) < 5000) return;
  lastRefundCheck.set(payment.ref, now);
  try {
    const r = await payments.getRefund(payment.mode, payment.refund_id);
    if (r.status === "success") await markRefundDone(payment, "success");
    else if (r.status === "failed") await markRefundDone(payment, "failed");
  } catch (e) {
    console.error("refreshRefund", payment.ref, e instanceof Error ? e.message : e);
  }
}

/** Handle one verified webhook event. */
export async function handleEvent(mode: Mode, type: string, data: Record<string, unknown>): Promise<void> {
  const store = db();
  const str = (k: string) => (typeof data[k] === "string" ? (data[k] as string) : null);

  if (type === "collection.succeeded" || type === "checkout.completed") {
    const checkoutId = str("checkout_id");
    const reference = str("reference");
    const p =
      (checkoutId ? await store.getPaymentByCheckout(checkoutId) : null) ??
      (reference ? await store.getPaymentByRef(reference) : null);
    if (!p || p.mode !== mode) return;
    let chargeId = str("charge_id");
    if (!chargeId && type === "checkout.completed" && checkoutId) {
      const s = await payments.getCheckout(mode, checkoutId).catch(() => null);
      chargeId = s?.chargeId ?? null;
    }
    if (type === "checkout.completed" && !chargeId) return; // wait for collection.succeeded
    await markPaid(p, chargeId);
    return;
  }

  if (type === "collection.failed" || type === "checkout.expired") {
    const checkoutId = str("checkout_id");
    const p = checkoutId ? await store.getPaymentByCheckout(checkoutId) : null;
    if (p && p.mode === mode && p.status === "pending") await store.updatePayment(p.ref, { status: "failed" });
    return;
  }

  if (type === "refund.paid" || type === "refund.failed") {
    const p = await store.getPaymentByRefund(str("refund_id"), str("reference"));
    if (!p || p.mode !== mode) return;
    await markRefundDone(p, type === "refund.paid" ? "success" : "failed");
    return;
  }
}

export function caseUrl(id: string): string {
  return `${config.baseUrl()}/case/${id}`;
}
