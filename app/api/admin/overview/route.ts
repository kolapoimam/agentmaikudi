import { isAdmin } from "@/lib/auth";
import { config } from "@/lib/config";
import { db } from "@/lib/db";
import { maskEmail } from "@/lib/format";
import { fail, json, safe } from "@/lib/http";

export const dynamic = "force-dynamic";

export const GET = safe(async function handler() {
  if (!(await isAdmin())) return fail("Sign in first.", 401);
  const store = db();
  const [settings, cases, pays] = await Promise.all([store.getSettings(), store.recentCases(30), store.recentPayments(30)]);
  return json({
    settings,
    setup: {
      sandboxKey: !!config.apiKey("sandbox"),
      liveKey: !!config.apiKey("live"),
      sandboxWebhook: !!config.webhookSecret("sandbox"),
      liveWebhook: !!config.webhookSecret("live"),
      model: config.modelAvailable(),
      email: !config.mockEmail(),
      database: !!config.supabaseUrl()
    },
    cases: cases.map(({ otp_hash: _h, ...c }) => ({ ...c, email: maskEmail(c.email) })),
    payments: pays.map((p) => ({
      ref: p.ref,
      mode: p.mode,
      name: p.name,
      email: maskEmail(p.email),
      amount: p.amount,
      status: p.status,
      created_at: p.created_at
    }))
  });
});
