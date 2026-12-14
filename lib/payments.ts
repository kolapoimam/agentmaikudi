// Thin wrapper over the payments API. Nothing here is shown to users.
import { randomUUID } from "node:crypto";
import { config, type Mode } from "./config";

export interface CheckoutInput {
  ref: string;
  amount: string; // decimal string, NGN
  name: string;
  email: string;
  successUrl: string;
  cancelUrl: string;
}

export interface CheckoutCreated {
  checkoutId: string;
  checkoutUrl: string;
}

export interface CheckoutState {
  status: string;
  chargeId: string | null;
  chargeStatus: string | null;
}

export interface ChargeState {
  id: string;
  status: string; // succeeded, refunded, failed ...
  amount: string;
  currency: string;
  isRefundable: boolean | null;
  completedAt: string | null;
}

export interface RefundCreated {
  refundId: string;
  status: "processing" | "success" | "failed";
}

export class PaymentsError extends Error {
  constructor(message: string, public code: string | null, public status: number) {
    super(message);
  }
}

async function call<T>(mode: Mode, method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
  const key = config.apiKey(mode);
  if (!key) throw new PaymentsError(`No ${mode} key is set`, "NO_KEY", 500);
  const res = await fetch(config.apiBase(mode) + path, {
    method,
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      Accept: "application/json"
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(15_000)
  });
  const text = await res.text();
  let json: Record<string, unknown> = {};
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    /* non JSON error body */
  }
  if (!res.ok) {
    const detail = typeof json.detail === "string" ? json.detail : `Request failed with ${res.status}`;
    const code = typeof json.error_code === "string" ? json.error_code : null;
    throw new PaymentsError(detail, code, res.status);
  }
  return json as T;
}

/* ---------------- Real API ---------------- */

const real = {
  async getRefund(mode: Mode, refundId: string): Promise<{ status: string }> {
    const r = await call<{ status: string }>(mode, "GET", `/v1/refunds/${encodeURIComponent(refundId)}`);
    return { status: r.status };
  },

  async createCheckout(mode: Mode, i: CheckoutInput): Promise<CheckoutCreated> {
    const r = await call<{ checkout_id: string; checkout_url: string }>(mode, "POST", "/v1/checkout-sessions", {
      pricing: { currency: "NGN", amount: i.amount, price_type: "fixed" },
      customer: { email: i.email, name: i.name },
      payment_method_types: ["NGN_CARD"],
      success_url: i.successUrl,
      cancel_url: i.cancelUrl,
      reference: i.ref,
      metadata: { ref: i.ref, mode },
      expires_in_minutes: 30
    });
    return { checkoutId: r.checkout_id, checkoutUrl: r.checkout_url };
  },

  async getCheckout(mode: Mode, checkoutId: string): Promise<CheckoutState> {
    const r = await call<{ status: string; charge?: { payment_id?: string; status?: string } | null }>(
      mode,
      "GET",
      `/v1/checkout-sessions/${encodeURIComponent(checkoutId)}`
    );
    return {
      status: r.status,
      chargeId: r.charge?.payment_id ?? null,
      chargeStatus: r.charge?.status ?? null
    };
  },

  async getCharge(mode: Mode, chargeId: string): Promise<ChargeState> {
    const r = await call<{
      payment_id: string;
      status: string;
      amount: string;
      currency: string;
      is_refundable?: boolean | null;
      completed_at?: string | null;
    }>(mode, "GET", `/v1/payments/${encodeURIComponent(chargeId)}`);
    return {
      id: r.payment_id,
      status: r.status,
      amount: r.amount,
      currency: r.currency,
      isRefundable: r.is_refundable ?? null,
      completedAt: r.completed_at ?? null
    };
  },

  async createRefund(mode: Mode, chargeId: string, refundRef: string, reason: string): Promise<RefundCreated> {
    const body: Record<string, unknown> = {
      charge_id: chargeId,
      reference: refundRef,
      reason: reason.slice(0, 480),
      idempotency_key: refundRef
    };
    if (mode === "sandbox") body.simulated_outcome = "success";
    const r = await call<{ refund_id: string; status: "processing" | "success" | "failed" }>(
      mode,
      "POST",
      "/v1/refunds",
      body
    );
    return { refundId: r.refund_id, status: r.status };
  }
};

/* ---------------- Local mock, used only when MOCK_PROVIDER=1 ---------------- */

interface MockCheckout {
  id: string;
  ref: string;
  amount: string;
  paid: boolean;
  chargeId: string | null;
  successUrl: string;
}
interface MockCharge {
  id: string;
  status: string;
  amount: string;
  refunded: boolean;
}
type MockState = { checkouts: Map<string, MockCheckout>; charges: Map<string, MockCharge>; refunds: Map<string, number> };

function mockState(): MockState {
  const g = globalThis as unknown as { __mockpay?: MockState };
  g.__mockpay ??= { checkouts: new Map(), charges: new Map(), refunds: new Map() };
  return g.__mockpay;
}

const mock = {
  async getRefund(_mode: Mode, refundId: string): Promise<{ status: string }> {
    const at = mockState().refunds.get(refundId);
    if (at === undefined) throw new PaymentsError("Not found", "NOT_FOUND", 404);
    return { status: Date.now() - at > Number(process.env.MOCK_REFUND_DELAY_MS ?? 4000) ? "success" : "processing" };
  },
  async createCheckout(_mode: Mode, i: CheckoutInput): Promise<CheckoutCreated> {
    const id = "chk_mock_" + randomUUID().slice(0, 8);
    mockState().checkouts.set(id, { id, ref: i.ref, amount: i.amount, paid: false, chargeId: null, successUrl: i.successUrl });
    return { checkoutId: id, checkoutUrl: `${config.baseUrl()}/api/mock/checkout?id=${id}` };
  },
  async getCheckout(_mode: Mode, id: string): Promise<CheckoutState> {
    const c = mockState().checkouts.get(id);
    if (!c) throw new PaymentsError("Not found", "NOT_FOUND", 404);
    return { status: c.paid ? "completed" : "open", chargeId: c.chargeId, chargeStatus: c.paid ? "succeeded" : null };
  },
  async getCharge(_mode: Mode, id: string): Promise<ChargeState> {
    const c = mockState().charges.get(id);
    if (!c) throw new PaymentsError("Not found", "NOT_FOUND", 404);
    return {
      id,
      status: c.refunded ? "refunded" : c.status,
      amount: c.amount,
      currency: "NGN",
      isRefundable: !c.refunded,
      completedAt: new Date().toISOString()
    };
  },
  async createRefund(_mode: Mode, chargeId: string): Promise<RefundCreated> {
    const c = mockState().charges.get(chargeId);
    if (!c) throw new PaymentsError("Not found", "NOT_FOUND", 404);
    if (c.refunded) throw new PaymentsError("Already refunded", "CONFLICT", 409);
    const g = globalThis as unknown as { __mockFailed?: Set<string> };
    g.__mockFailed ??= new Set();
    if (process.env.MOCK_REFUND_FAIL === "1" && !g.__mockFailed.has(chargeId)) {
      g.__mockFailed.add(chargeId);
      throw new PaymentsError("Declined in local test", "DECLINED", 400);
    }
    c.refunded = true;
    const refundId = "ref_mock_" + randomUUID().slice(0, 8);
    mockState().refunds.set(refundId, Date.now());
    return { refundId, status: "processing" };
  },
  completeCheckout(id: string): MockCheckout | null {
    const c = mockState().checkouts.get(id);
    if (!c) return null;
    if (!c.paid) {
      c.paid = true;
      c.chargeId = "chrg_mock_" + randomUUID().slice(0, 8);
      mockState().charges.set(c.chargeId, { id: c.chargeId, status: "succeeded", amount: c.amount, refunded: false });
    }
    return c;
  }
};

export const payments = {
  getRefund: (mode: Mode, id: string) => (config.mockProvider() ? mock : real).getRefund(mode, id),
  createCheckout: (mode: Mode, i: CheckoutInput) => (config.mockProvider() ? mock : real).createCheckout(mode, i),
  getCheckout: (mode: Mode, id: string) => (config.mockProvider() ? mock : real).getCheckout(mode, id),
  getCharge: (mode: Mode, id: string) => (config.mockProvider() ? mock : real).getCharge(mode, id),
  createRefund: (mode: Mode, chargeId: string, refundRef: string, reason: string) =>
    (config.mockProvider() ? mock : real).createRefund(mode, chargeId, refundRef, reason)
};

export const mockPayments = mock;
