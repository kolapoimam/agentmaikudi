import { isAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { CASE_FILTERS } from "@/lib/filters";
import { maskEmail } from "@/lib/format";
import { fail, json, safe } from "@/lib/http";

export const dynamic = "force-dynamic";
const PER_PAGE = 10;

export const GET = safe(async function handler(req: Request) {
  if (!(await isAdmin())) return fail("Sign in first.", 401);
  const url = new URL(req.url);
  const filter = CASE_FILTERS[url.searchParams.get("filter") ?? "all"] ? (url.searchParams.get("filter") ?? "all") : "all";
  const page = Math.max(1, Math.floor(Number(url.searchParams.get("page")) || 1));
  const { items, total } = await db().listCases(CASE_FILTERS[filter].statuses, (page - 1) * PER_PAGE, PER_PAGE);
  return json({
    filter,
    page,
    pages: Math.max(1, Math.ceil(total / PER_PAGE)),
    total,
    items: items.map((c) => ({
      id: c.id,
      ref: c.ref,
      payment_ref: c.payment_ref,
      email: maskEmail(c.email),
      status: c.status,
      amount: c.amount,
      reason: c.reason,
      mode: c.mode,
      created_at: c.created_at
    }))
  });
});
