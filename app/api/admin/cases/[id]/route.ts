import { isAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { body, fail, json, safe, text } from "@/lib/http";
import { NEEDS_PERSON, personApprove, personReject } from "@/lib/review";

export const dynamic = "force-dynamic";

export const POST = safe(async function handler(req: Request, ctx: { params: Promise<{ id: string }> }) {
  if (!(await isAdmin())) return fail("Sign in first.", 401);
  const { id } = await ctx.params;
  const b = await body(req);
  const c = await db().getCase(id);
  if (!c) return fail("Case not found.", 404);
  if (!NEEDS_PERSON.includes(c.status)) return fail("This case is already settled.", 409);
  const note = text(b.note, 600);
  const r = b.action === "approve" ? await personApprove(c, note) : b.action === "reject" ? await personReject(c, note) : { ok: false, error: "Choose approve or reject." };
  if (!r.ok) return fail(r.error ?? "Could not save.", 400);
  return json({ ok: true });
});
