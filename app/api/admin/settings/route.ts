import { isAdmin } from "@/lib/auth";
import { config, type Mode } from "@/lib/config";
import { db } from "@/lib/db";
import { body, fail, json, safe } from "@/lib/http";

export const dynamic = "force-dynamic";

export const POST = safe(async function handler(req: Request) {
  if (!(await isAdmin())) return fail("Sign in first.", 401);
  const b = await body(req);
  const patch: { mode?: Mode; paused?: boolean } = {};
  if (b.mode === "sandbox" || b.mode === "live") {
    if (!config.mockProvider() && !config.apiKey(b.mode)) return fail(`The ${b.mode} key is not set in Vercel yet.`);
    patch.mode = b.mode;
  }
  if (typeof b.paused === "boolean") patch.paused = b.paused;
  const s = await db().setSettings(patch);
  return json(s);
});
