import { RULES, config } from "@/lib/config";
import { db } from "@/lib/db";
import { isEmail, naira, normaliseEmail, shortCode, toDecimalString } from "@/lib/format";
import { body, fail, json, text, safe } from "@/lib/http";
import { payments, PaymentsError } from "@/lib/payments";
import { clientIp, rateLimited } from "@/lib/auth";

export const dynamic = "force-dynamic";

export const POST = safe(async function handler(req: Request) {
  if (rateLimited("pay:" + clientIp(req), 8, 60_000)) return fail("Too many tries. Wait a minute and try again.", 429);
  const b = await body(req);
  const name = text(b.name, 80);
  const email = normaliseEmail(text(b.email, 254));
  const amount = Math.round(Number(b.amount) * 100) / 100;

  if (name.length < 2) return fail("Enter your name.");
  if (!isEmail(email)) return fail("Enter a valid email address.");

  const store = db();
  const settings = await store.getSettings();
  if (settings.paused) return fail("Payments are paused for a moment. Try again shortly.", 423);
  const mode = settings.mode;
  const max = RULES.maxPaymentNaira[mode];
  if (!Number.isFinite(amount) || amount < RULES.minPaymentNaira) return fail(`The smallest amount is ${naira(RULES.minPaymentNaira)}.`);
  if (amount > max) return fail(`The most you can pay right now is ${naira(max)}.`);
  if (!config.mockProvider() && !config.apiKey(mode)) return fail("Payments are not set up yet.", 503);

  const ref = shortCode("MK");
  await store.insertPayment({
    ref,
    mode,
    name,
    email,
    amount,
    currency: "NGN",
    status: "pending",
    checkout_id: null,
    charge_id: null,
    receipt_sent: false,
    refund_id: null,
    refund_ref: null,
    paid_at: null
  });

  try {
    const base = config.baseUrl();
    const c = await payments.createCheckout(mode, {
      ref,
      amount: toDecimalString(amount),
      name,
      email,
      successUrl: `${base}/paid?ref=${ref}`,
      cancelUrl: `${base}/pay?cancelled=1`
    });
    await store.updatePayment(ref, { checkout_id: c.checkoutId });
    return json({ ref, url: c.checkoutUrl });
  } catch (e) {
    await store.updatePayment(ref, { status: "failed" });
    console.error("checkout failed", e instanceof PaymentsError ? `${e.status} ${e.code} ${e.message}` : e);
    return fail("We could not start the payment. Try again.", 502);
  }
});
