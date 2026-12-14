import { clientIp, rateLimited } from "@/lib/auth";
import { db } from "@/lib/db";
import { sendEmail } from "@/lib/email";
import { refreshPayment } from "@/lib/events";
import { isEmail, normaliseEmail, shortCode } from "@/lib/format";
import { body, fail, json, text, safe } from "@/lib/http";
import { cancelUrl, hashCode, newCode, OTP_TTL_MS } from "@/lib/otp";

export const dynamic = "force-dynamic";

// Step one of a refund: record the request and email a six digit code to prove it comes from the email owner.
export const POST = safe(async function handler(req: Request) {
  if (rateLimited("refund:" + clientIp(req), 6, 60_000)) return fail("Too many requests. Wait a minute and try again.", 429);
  const b = await body(req);
  const email = normaliseEmail(text(b.email, 254));
  const paymentRef = text(b.payment_ref, 20).toUpperCase().replace(/\s+/g, "");
  const reason = text(b.reason, 500);

  if (!isEmail(email)) return fail("Enter the email you paid with.");
  if (!/^MK-[A-Z0-9]{6}$/.test(paymentRef)) return fail("Enter your payment reference. It looks like MK-7Q4ZPA.");
  if (reason.length < 3) return fail("Tell us briefly why you want a refund.");

  const store = db();
  const settings = await store.getSettings();
  if (settings.paused) return fail("Refunds are paused for a moment. Try again shortly.", 423);

  let payment = await store.getPaymentByRef(paymentRef);
  if (payment) payment = await refreshPayment(payment);

  const c = await store.insertCase({
    ref: shortCode("RF"),
    payment_ref: paymentRef,
    mode: payment?.mode ?? settings.mode,
    email,
    reason,
    status: "verifying",
    decision: null,
    explanation: null,
    amount: payment?.amount ?? null
  });

  const code = newCode();
  const now = Date.now();
  await store.updateCase(c.id, {
    otp_hash: hashCode(c.id, code),
    otp_expires_at: new Date(now + OTP_TTL_MS).toISOString(),
    otp_sent_at: new Date(now).toISOString(),
    otp_attempts: 0
  });
  await store.addStep(c.id, "explain", "Request received", `Refund request for ${paymentRef}.`);

  const mail = await sendEmail({
    kind: "code",
    to: email,
    name: payment && payment.email === email ? payment.name : "there",
    mode: c.mode,
    amount: 0,
    paymentRef,
    code,
    cancelUrl: cancelUrl(c.id)
  });
  await store.addStep(
    c.id,
    "email",
    mail.ok ? "Sent a 6 digit code to the customer" : "Code email did not send",
    mail.ok ? "Waiting for the customer to confirm it’s them." : mail.error ?? null
  );
  if (!mail.ok) return fail("We couldn’t send your code. Try again in a moment.", 502);

  return json({ id: c.id, ref: c.ref });
});
