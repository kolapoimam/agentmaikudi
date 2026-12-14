import { after } from "next/server";
import { runCase } from "@/lib/agent";
import { clientIp, rateLimited } from "@/lib/auth";
import { db } from "@/lib/db";
import { sendEmail } from "@/lib/email";
import { caseUrl, refreshPayment } from "@/lib/events";
import { isEmail, normaliseEmail, shortCode } from "@/lib/format";
import { body, fail, json, text } from "@/lib/http";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

export async function POST(req: Request) {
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
    status: "received",
    decision: null,
    explanation: null,
    amount: payment?.amount ?? null
  });
  await store.addStep(c.id, "explain", "Request received", `Refund request for ${paymentRef}.`);

  after(async () => {
    const mail = await sendEmail({
      kind: "request_received",
      to: email,
      name: payment && payment.email === email ? payment.name : "there",
      mode: c.mode,
      amount: payment?.amount ?? 0,
      paymentRef,
      caseRef: c.ref,
      caseUrl: caseUrl(c.id)
    });
    await store.addStep(c.id, "email", mail.ok ? "Emailed the customer" : "Email did not send", mail.ok ? "Request received" : mail.error ?? null);
    await runCase(c.id);
  });

  return json({ id: c.id, ref: c.ref });
}
