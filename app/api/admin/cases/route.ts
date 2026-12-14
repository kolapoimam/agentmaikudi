import { isAdmin } from "@/lib/auth";
import { db, type CaseQuery } from "@/lib/db";
import { CASE_FILTERS } from "@/lib/filters";
import { maskEmail } from "@/lib/format";
import { fail, json, safe } from "@/lib/http";

export const dynamic = "force-dynamic";
const PER_PAGE = 10;

const clean = (v: string | null, max = 80) => (v ? v.trim().replace(/[%,()]/g, "").slice(0, max) : undefined) || undefined;
const num = (v: string | null) => (v && Number.isFinite(Number(v)) ? Number(v) : undefined);
// Dates arrive as YYYY-MM-DD in Lagos time (UTC+1).
const day = (v: string | null, end: boolean) =>
  v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(`${v}T${end ? "23:59:59.999" : "00:00:00"}+01:00`).toISOString() : undefined;

export const GET = safe(async function handler(req: Request) {
  if (!(await isAdmin())) return fail("Sign in first.", 401);
  const u = new URL(req.url).searchParams;
  const status = CASE_FILTERS[u.get("status") ?? "all"] ? (u.get("status") ?? "all") : "all";
  const mode = u.get("mode");
  const q: CaseQuery = {
    statuses: CASE_FILTERS[status].statuses,
    paymentRef: clean(u.get("payment"), 20),
    caseRef: clean(u.get("case"), 20),
    email: clean(u.get("email")),
    minAmount: num(u.get("min")),
    maxAmount: num(u.get("max")),
    from: day(u.get("from"), false),
    to: day(u.get("to"), true),
    mode: mode === "sandbox" || mode === "live" ? mode : undefined
  };
  const page = Math.max(1, Math.floor(Number(u.get("page")) || 1));
  const { items, total } = await db().listCases(q, (page - 1) * PER_PAGE, PER_PAGE);
  return json({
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
