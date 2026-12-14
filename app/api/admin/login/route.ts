import { clientIp, passcodeMatches, rateLimited, startSession } from "@/lib/auth";
import { body, fail, json, text, safe } from "@/lib/http";

export const POST = safe(async function handler(req: Request) {
  if (rateLimited("login:" + clientIp(req), 5, 5 * 60_000)) return fail("Too many tries. Wait five minutes.", 429);
  const b = await body(req);
  if (!passcodeMatches(text(b.passcode, 200))) return fail("That passcode is not right.", 401);
  await startSession();
  return json({ ok: true });
});
