import { RULES } from "@/lib/config";
import { db } from "@/lib/db";
import { json, safe } from "@/lib/http";

export const dynamic = "force-dynamic";

export const GET = safe(async function handler() {
  const s = await db().getSettings();
  return json({ mode: s.mode, paused: s.paused, maxPayment: RULES.maxPaymentNaira[s.mode], minPayment: RULES.minPaymentNaira });
});
