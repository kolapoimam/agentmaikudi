import { clientIp, rateLimited } from "@/lib/auth";
import { db } from "@/lib/db";
import { sendEmail } from "@/lib/email";
import { body, fail, json, text, safe } from "@/lib/http";
import { cancelUrl, hashCode, newCode, OTP_RESEND_MS, OTP_TTL_MS } from "@/lib/otp";

export const dynamic = "force-dynamic";

export const POST = safe(async function handler(req: Request) {
  if (rateLimited("resend:" + clientIp(req), 4, 60_000)) return fail("Too many tries. Wait a minute.", 429);
  const b = await body(req);
  const store = db();
  const c = await store.getCase(text(b.id, 40));
  if (!c) return fail("We can’t find that request.", 404);
  if (c.status !== "verifying" && c.status !== "expired") return json({ ok: true });
  if (c.otp_sent_at && Date.now() - new Date(c.otp_sent_at).getTime() < OTP_RESEND_MS) {
    return fail("Wait a few seconds before asking for another code.", 429);
  }
  const code = newCode();
  const now = Date.now();
  await store.updateCase(c.id, {
    status: "verifying",
    otp_hash: hashCode(c.id, code),
    otp_expires_at: new Date(now + OTP_TTL_MS).toISOString(),
    otp_sent_at: new Date(now).toISOString(),
    otp_attempts: 0
  });
  const payment = await store.getPaymentByRef(c.payment_ref);
  const mail = await sendEmail({
    kind: "code",
    to: c.email,
    name: payment && payment.email === c.email ? payment.name : "there",
    mode: c.mode,
    amount: 0,
    paymentRef: c.payment_ref,
    code,
    cancelUrl: cancelUrl(c.id)
  });
  if (!mail.ok) return fail("We couldn’t send your code. Try again in a moment.", 502);
  await store.addStep(c.id, "email", "Sent a new code", null);
  return json({ ok: true });
});
