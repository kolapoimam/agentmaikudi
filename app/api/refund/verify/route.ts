import { after } from "next/server";
import { runCase } from "@/lib/agent";
import { clientIp, rateLimited } from "@/lib/auth";
import { db } from "@/lib/db";
import { sendEmail } from "@/lib/email";
import { caseUrl } from "@/lib/events";
import { body, fail, json, text, safe } from "@/lib/http";
import { cancelUrl, codeMatches, OTP_MAX_ATTEMPTS } from "@/lib/otp";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

// Step two: the customer types the code. A match hands the case to Mai Kudi.
export const POST = safe(async function handler(req: Request) {
  if (rateLimited("verify:" + clientIp(req), 12, 60_000)) return fail("Too many tries. Wait a minute.", 429);
  const b = await body(req);
  const id = text(b.id, 40);
  const code = text(b.code, 12).replace(/\D/g, "");
  const store = db();
  const c = await store.getCase(id);
  if (!c) return fail("We can’t find that request.", 404);

  if (c.status !== "verifying") {
    if (c.status === "expired") return fail("This code has expired. Start a new refund request.", 410);
    if (c.status === "cancelled") return fail("This request was cancelled. Start a new one if you need to.", 410);
    return json({ id: c.id, ok: true });
  }
  if (c.otp_expires_at && new Date(c.otp_expires_at).getTime() < Date.now()) {
    await store.updateCase(c.id, { status: "expired", otp_hash: null });
    await store.addStep(c.id, "error", "Code expired", "The customer didn’t confirm in time.");
    return fail("This code has expired. Send a new one.", 410);
  }

  if (!codeMatches(c.id, code, c.otp_hash)) {
    const attempts = (c.otp_attempts ?? 0) + 1;
    if (attempts >= OTP_MAX_ATTEMPTS) {
      await store.updateCase(c.id, { status: "expired", otp_hash: null, otp_attempts: attempts });
      await store.addStep(c.id, "error", "Too many wrong codes", "The request was closed to protect the customer.");
      return fail("Too many wrong codes. Start a new refund request.", 410);
    }
    await store.updateCase(c.id, { otp_attempts: attempts });
    const left = OTP_MAX_ATTEMPTS - attempts;
    return fail(`That code isn’t right. ${left} ${left === 1 ? "try" : "tries"} left.`, 400);
  }

  await store.updateCase(c.id, { status: "received", otp_hash: null, verified_at: new Date().toISOString() });
  await store.addStep(c.id, "check", "Customer confirmed it’s them", "The code from their email matched.");

  after(async () => {
    const payment = await store.getPaymentByRef(c.payment_ref);
    const mail = await sendEmail({
      kind: "request_received",
      to: c.email,
      name: payment && payment.email === c.email ? payment.name : "there",
      mode: c.mode,
      amount: payment?.amount ?? 0,
      paymentRef: c.payment_ref,
      caseRef: c.ref,
      caseUrl: caseUrl(c.id),
      cancelUrl: cancelUrl(c.id)
    });
    await store.addStep(c.id, "email", mail.ok ? "Emailed the customer" : "Email did not send", mail.ok ? "Request received" : mail.error ?? null);
    await runCase(c.id);
  });

  return json({ id: c.id, ok: true });
});
