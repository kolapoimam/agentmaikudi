import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { config, type Mode } from "./config";

export type PaymentStatus = "pending" | "paid" | "failed" | "refund_processing" | "refunded" | "refund_failed";
export type CaseStatus =
  | "verifying"
  | "expired"
  | "cancelled"
  | "received"
  | "working"
  | "rejected"
  | "refund_processing"
  | "refunded"
  | "refund_failed"
  | "error";
export type StepKind = "find" | "check" | "explain" | "decide" | "act" | "email" | "done" | "error";

export interface Payment {
  id: string;
  ref: string;
  mode: Mode;
  name: string;
  email: string;
  amount: number;
  currency: string;
  status: PaymentStatus;
  checkout_id: string | null;
  charge_id: string | null;
  receipt_sent: boolean;
  refund_id: string | null;
  refund_ref: string | null;
  created_at: string;
  paid_at: string | null;
}

export interface RefundCase {
  id: string;
  ref: string;
  payment_ref: string;
  mode: Mode;
  email: string;
  reason: string;
  status: CaseStatus;
  decision: "approve" | "reject" | null;
  explanation: string | null;
  amount: number | null;
  otp_hash?: string | null;
  otp_expires_at?: string | null;
  otp_attempts?: number;
  otp_sent_at?: string | null;
  verified_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface Step {
  id: number;
  case_id: string;
  kind: StepKind;
  title: string;
  detail: string | null;
  created_at: string;
}

export interface CaseQuery {
  statuses?: string[] | null;
  paymentRef?: string;
  caseRef?: string;
  email?: string;
  minAmount?: number;
  maxAmount?: number;
  from?: string; // ISO
  to?: string; // ISO
  mode?: Mode;
}

export interface Settings {
  mode: Mode;
  paused: boolean;
}

export interface Store {
  getSettings(): Promise<Settings>;
  setSettings(patch: Partial<Settings>): Promise<Settings>;
  insertPayment(p: Omit<Payment, "id" | "created_at">): Promise<Payment>;
  getPaymentByRef(ref: string): Promise<Payment | null>;
  getPaymentByCheckout(checkoutId: string): Promise<Payment | null>;
  getPaymentByRefund(refundId: string | null, refundRef: string | null): Promise<Payment | null>;
  updatePayment(ref: string, patch: Partial<Payment>): Promise<void>;
  claimReceipt(ref: string): Promise<boolean>;
  insertCase(c: Omit<RefundCase, "id" | "created_at" | "updated_at">): Promise<RefundCase>;
  getCase(id: string): Promise<RefundCase | null>;
  getCaseByRef(ref: string): Promise<RefundCase | null>;
  casesForPayment(paymentRef: string): Promise<RefundCase[]>;
  updateCase(id: string, patch: Partial<RefundCase>): Promise<void>;
  addStep(caseId: string, kind: StepKind, title: string, detail?: string | null): Promise<void>;
  listSteps(caseId: string): Promise<Step[]>;
  recentCases(limit: number): Promise<RefundCase[]>;
  listCases(q: CaseQuery, offset: number, limit: number): Promise<{ items: RefundCase[]; total: number }>;
  caseStatuses(): Promise<{ status: string; amount: number | null }[]>;
  paymentStatuses(): Promise<{ status: string; amount: number }[]>;
  recentPayments(limit: number): Promise<Payment[]>;
  firstTimeEvent(eventId: string): Promise<boolean>;
}

/* ---------------- Supabase ---------------- */

class SupabaseStore implements Store {
  constructor(private sb: SupabaseClient) {}

  private async one<T>(q: PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T | null> {
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    return (data as T | null) ?? null;
  }

  async getSettings(): Promise<Settings> {
    const row = await this.one<{ mode: Mode; paused: boolean }>(
      this.sb.from("settings").select("mode, paused").eq("id", 1).maybeSingle()
    );
    return row ?? { mode: "sandbox", paused: false };
  }

  async setSettings(patch: Partial<Settings>): Promise<Settings> {
    const current = await this.getSettings();
    const next = { ...current, ...patch };
    const { error } = await this.sb
      .from("settings")
      .upsert({ id: 1, mode: next.mode, paused: next.paused, updated_at: new Date().toISOString() });
    if (error) throw new Error(error.message);
    return next;
  }

  async insertPayment(p: Omit<Payment, "id" | "created_at">): Promise<Payment> {
    const row = await this.one<Payment>(this.sb.from("payments").insert(p).select("*").single());
    return normPayment(row!);
  }

  async getPaymentByRef(ref: string) {
    const row = await this.one<Payment>(this.sb.from("payments").select("*").eq("ref", ref).maybeSingle());
    return row ? normPayment(row) : null;
  }

  async getPaymentByCheckout(checkoutId: string) {
    const row = await this.one<Payment>(
      this.sb.from("payments").select("*").eq("checkout_id", checkoutId).maybeSingle()
    );
    return row ? normPayment(row) : null;
  }

  async getPaymentByRefund(refundId: string | null, refundRef: string | null) {
    if (refundId) {
      const row = await this.one<Payment>(this.sb.from("payments").select("*").eq("refund_id", refundId).maybeSingle());
      if (row) return normPayment(row);
    }
    if (refundRef) {
      const row = await this.one<Payment>(
        this.sb.from("payments").select("*").eq("refund_ref", refundRef).maybeSingle()
      );
      if (row) return normPayment(row);
    }
    return null;
  }

  async updatePayment(ref: string, patch: Partial<Payment>) {
    const { error } = await this.sb.from("payments").update(patch).eq("ref", ref);
    if (error) throw new Error(error.message);
  }

  async claimReceipt(ref: string) {
    const { data, error } = await this.sb
      .from("payments")
      .update({ receipt_sent: true })
      .eq("ref", ref)
      .eq("receipt_sent", false)
      .select("ref");
    if (error) throw new Error(error.message);
    return (data?.length ?? 0) > 0;
  }

  async insertCase(c: Omit<RefundCase, "id" | "created_at" | "updated_at">) {
    const row = await this.one<RefundCase>(this.sb.from("cases").insert(c).select("*").single());
    return normCase(row!);
  }

  async getCase(id: string) {
    if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
    const row = await this.one<RefundCase>(this.sb.from("cases").select("*").eq("id", id).maybeSingle());
    return row ? normCase(row) : null;
  }

  async getCaseByRef(ref: string) {
    const row = await this.one<RefundCase>(this.sb.from("cases").select("*").eq("ref", ref).maybeSingle());
    return row ? normCase(row) : null;
  }

  async casesForPayment(paymentRef: string) {
    const { data, error } = await this.sb
      .from("cases")
      .select("*")
      .eq("payment_ref", paymentRef)
      .order("created_at", { ascending: true });
    if (error) throw new Error(error.message);
    return (data ?? []).map((r) => normCase(r as RefundCase));
  }

  async updateCase(id: string, patch: Partial<RefundCase>) {
    const { error } = await this.sb
      .from("cases")
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq("id", id);
    if (error) throw new Error(error.message);
  }

  async addStep(caseId: string, kind: StepKind, title: string, detail: string | null = null) {
    const { error } = await this.sb.from("case_steps").insert({ case_id: caseId, kind, title, detail });
    if (error) throw new Error(error.message);
  }

  async listSteps(caseId: string) {
    const { data, error } = await this.sb
      .from("case_steps")
      .select("*")
      .eq("case_id", caseId)
      .order("id", { ascending: true });
    if (error) throw new Error(error.message);
    return (data ?? []) as Step[];
  }

  async recentCases(limit: number) {
    const { data, error } = await this.sb.from("cases").select("*").order("created_at", { ascending: false }).limit(limit);
    if (error) throw new Error(error.message);
    return (data ?? []).map((r) => normCase(r as RefundCase));
  }

  async listCases(f: CaseQuery, offset: number, limit: number) {
    let q = this.sb.from("cases").select("*", { count: "exact" }).order("created_at", { ascending: false });
    if (f.statuses) q = q.in("status", f.statuses);
    if (f.paymentRef) q = q.ilike("payment_ref", `%${f.paymentRef}%`);
    if (f.caseRef) q = q.ilike("ref", `%${f.caseRef}%`);
    if (f.email) q = q.ilike("email", `%${f.email}%`);
    if (f.minAmount !== undefined) q = q.gte("amount", f.minAmount);
    if (f.maxAmount !== undefined) q = q.lte("amount", f.maxAmount);
    if (f.from) q = q.gte("created_at", f.from);
    if (f.to) q = q.lte("created_at", f.to);
    if (f.mode) q = q.eq("mode", f.mode);
    const { data, error, count } = await q.range(offset, offset + limit - 1);
    if (error) throw new Error(error.message);
    return { items: (data ?? []).map((r) => normCase(r as RefundCase)), total: count ?? 0 };
  }

  async caseStatuses() {
    const { data, error } = await this.sb.from("cases").select("status, amount").limit(5000);
    if (error) throw new Error(error.message);
    return (data ?? []).map((r) => ({ status: r.status as string, amount: r.amount === null ? null : Number(r.amount) }));
  }

  async paymentStatuses() {
    const { data, error } = await this.sb.from("payments").select("status, amount").limit(5000);
    if (error) throw new Error(error.message);
    return (data ?? []).map((r) => ({ status: r.status as string, amount: Number(r.amount) }));
  }

  async recentPayments(limit: number) {
    const { data, error } = await this.sb
      .from("payments")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(limit);
    if (error) throw new Error(error.message);
    return (data ?? []).map((r) => normPayment(r as Payment));
  }

  async firstTimeEvent(eventId: string) {
    const { error } = await this.sb.from("webhook_events").insert({ id: eventId });
    if (!error) return true;
    if (error.message.toLowerCase().includes("duplicate")) return false;
    throw new Error(error.message);
  }
}

function normPayment(r: Payment): Payment {
  return { ...r, amount: Number(r.amount) };
}
function normCase(r: RefundCase): RefundCase {
  return { ...r, amount: r.amount === null ? null : Number(r.amount) };
}

/* ---------------- In memory, for local runs and tests ---------------- */

interface Mem {
  settings: Settings;
  payments: Payment[];
  cases: RefundCase[];
  steps: Step[];
  events: Set<string>;
  stepId: number;
}

class MemoryStore implements Store {
  private m: Mem;
  constructor() {
    const g = globalThis as unknown as { __maikudi?: Mem };
    g.__maikudi ??= {
      settings: { mode: "sandbox", paused: false },
      payments: [],
      cases: [],
      steps: [],
      events: new Set(),
      stepId: 0
    };
    this.m = g.__maikudi;
  }
  async getSettings() {
    return { ...this.m.settings };
  }
  async setSettings(patch: Partial<Settings>) {
    this.m.settings = { ...this.m.settings, ...patch };
    return { ...this.m.settings };
  }
  async insertPayment(p: Omit<Payment, "id" | "created_at">) {
    const row: Payment = { ...p, id: randomUUID(), created_at: new Date().toISOString() };
    this.m.payments.push(row);
    return { ...row };
  }
  async getPaymentByRef(ref: string) {
    const r = this.m.payments.find((p) => p.ref === ref);
    return r ? { ...r } : null;
  }
  async getPaymentByCheckout(id: string) {
    const r = this.m.payments.find((p) => p.checkout_id === id);
    return r ? { ...r } : null;
  }
  async getPaymentByRefund(refundId: string | null, refundRef: string | null) {
    const r = this.m.payments.find(
      (p) => (refundId && p.refund_id === refundId) || (refundRef && p.refund_ref === refundRef)
    );
    return r ? { ...r } : null;
  }
  async updatePayment(ref: string, patch: Partial<Payment>) {
    const r = this.m.payments.find((p) => p.ref === ref);
    if (r) Object.assign(r, patch);
  }
  async claimReceipt(ref: string) {
    const r = this.m.payments.find((p) => p.ref === ref);
    if (!r || r.receipt_sent) return false;
    r.receipt_sent = true;
    return true;
  }
  async insertCase(c: Omit<RefundCase, "id" | "created_at" | "updated_at">) {
    const now = new Date().toISOString();
    const row: RefundCase = { ...c, id: randomUUID(), created_at: now, updated_at: now };
    this.m.cases.push(row);
    return { ...row };
  }
  async getCase(id: string) {
    const r = this.m.cases.find((c) => c.id === id);
    return r ? { ...r } : null;
  }
  async getCaseByRef(ref: string) {
    const r = this.m.cases.find((c) => c.ref === ref);
    return r ? { ...r } : null;
  }
  async casesForPayment(paymentRef: string) {
    return this.m.cases.filter((c) => c.payment_ref === paymentRef).map((c) => ({ ...c }));
  }
  async updateCase(id: string, patch: Partial<RefundCase>) {
    const r = this.m.cases.find((c) => c.id === id);
    if (r) Object.assign(r, patch, { updated_at: new Date().toISOString() });
  }
  async addStep(caseId: string, kind: StepKind, title: string, detail: string | null = null) {
    this.m.steps.push({ id: ++this.m.stepId, case_id: caseId, kind, title, detail, created_at: new Date().toISOString() });
  }
  async listSteps(caseId: string) {
    return this.m.steps.filter((s) => s.case_id === caseId).map((s) => ({ ...s }));
  }
  async recentCases(limit: number) {
    return [...this.m.cases].reverse().slice(0, limit);
  }
  async recentPayments(limit: number) {
    return [...this.m.payments].reverse().slice(0, limit);
  }
  async listCases(f: CaseQuery, offset: number, limit: number) {
    const has = (v: string, part?: string) => !part || v.toLowerCase().includes(part.toLowerCase());
    const all = [...this.m.cases]
      .reverse()
      .filter(
        (c) =>
          (!f.statuses || f.statuses.includes(c.status)) &&
          has(c.payment_ref, f.paymentRef) &&
          has(c.ref, f.caseRef) &&
          has(c.email, f.email) &&
          (f.minAmount === undefined || (c.amount ?? 0) >= f.minAmount) &&
          (f.maxAmount === undefined || (c.amount ?? 0) <= f.maxAmount) &&
          (!f.from || c.created_at >= f.from) &&
          (!f.to || c.created_at <= f.to) &&
          (!f.mode || c.mode === f.mode)
      );
    return { items: all.slice(offset, offset + limit), total: all.length };
  }
  async caseStatuses() {
    return this.m.cases.map((c) => ({ status: c.status, amount: c.amount }));
  }
  async paymentStatuses() {
    return this.m.payments.map((p) => ({ status: p.status, amount: p.amount }));
  }
  async firstTimeEvent(id: string) {
    if (this.m.events.has(id)) return false;
    this.m.events.add(id);
    return true;
  }
}

let store: Store | null = null;

export function db(): Store {
  if (store) return store;
  const url = config.supabaseUrl();
  const key = config.supabaseKey();
  if (url && key) {
    store = new SupabaseStore(createClient(url, key, { auth: { persistSession: false } }));
  } else {
    if (process.env.VERCEL) throw new Error("Database is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.");
    store = new MemoryStore();
  }
  return store;
}
