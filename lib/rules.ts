// The refund rules. They live in code, so the model can explain them but never bend them.
import { RULES } from "./config";
import type { Payment } from "./db";
import type { ChargeState } from "./payments";
import { naira, normaliseEmail } from "./format";

export interface RuleResult {
  id: string;
  label: string;
  passed: boolean;
  detail: string;
}

export interface RuleCheck {
  eligible: boolean;
  results: RuleResult[];
  failed: RuleResult[];
}

const REFUNDED = new Set(["refunded", "partially_refunded", "auto_refunded"]);
const PAID = new Set(["succeeded", "accepted"]);

export function checkRules(args: {
  payment: Payment | null;
  requesterEmail: string;
  charge: ChargeState | null;
  otherOpenCase: boolean;
  now?: Date;
}): RuleCheck {
  const { payment, requesterEmail, charge, otherOpenCase } = args;
  const now = args.now ?? new Date();
  const results: RuleResult[] = [];

  if (!payment) {
    results.push({
      id: "paid",
      label: "Payment went through",
      passed: false,
      detail: "No payment matches that reference."
    });
    return finish(results);
  }

  const paid = payment.status !== "pending" && payment.status !== "failed" && (!charge || PAID.has(charge.status) || REFUNDED.has(charge.status));
  results.push({
    id: "paid",
    label: "Payment went through",
    passed: paid,
    detail: paid ? `Found ${payment.ref} and it was completed.` : "This payment was never completed, so there is nothing to refund."
  });

  const emailMatch = normaliseEmail(payment.email) === normaliseEmail(requesterEmail);
  results.push({
    id: "email",
    label: "Request comes from the payer",
    passed: emailMatch,
    detail: emailMatch
      ? "The email matches the one used to pay."
      : "The email on this request is different from the one used to pay."
  });

  const alreadyRefunded =
    ["refund_processing", "refunded"].includes(payment.status) || (charge ? REFUNDED.has(charge.status) : false) || otherOpenCase;
  results.push({
    id: "not_refunded",
    label: "Not refunded before",
    passed: !alreadyRefunded,
    detail: alreadyRefunded ? "This payment already has a refund." : "No earlier refund on this payment."
  });

  const paidAt = payment.paid_at ? new Date(payment.paid_at) : null;
  const hours = paidAt ? (now.getTime() - paidAt.getTime()) / 3_600_000 : 0;
  const inWindow = paidAt === null ? paid : hours <= RULES.refundWindowHours;
  results.push({
    id: "window",
    label: `Within ${RULES.refundWindowHours} hours`,
    passed: inWindow,
    detail: inWindow
      ? `Paid ${hours < 1 ? "less than an hour" : Math.floor(hours) + " hours"} ago.`
      : `Paid ${Math.floor(hours)} hours ago, past the ${RULES.refundWindowHours} hour window.`
  });

  const underCap = payment.amount <= RULES.refundCapNaira;
  results.push({
    id: "cap",
    label: `${naira(RULES.refundCapNaira)} limit`,
    passed: underCap,
    detail: underCap
      ? `${naira(payment.amount)} is within the limit.`
      : `${naira(payment.amount)} is above the ${naira(RULES.refundCapNaira)} limit for automatic refunds.`
  });

  if (charge && charge.isRefundable === false && !REFUNDED.has(charge.status)) {
    results.push({
      id: "refundable",
      label: "Payment method allows refunds",
      passed: false,
      detail: "This payment can't be refunded automatically."
    });
  }

  return finish(results);
}

function finish(results: RuleResult[]): RuleCheck {
  const failed = results.filter((r) => !r.passed);
  return { eligible: failed.length === 0, results, failed };
}

export const RULES_SUMMARY = [
  "The payment must exist and have gone through.",
  "The refund request must come from the same email that paid.",
  "The payment must not have been refunded before.",
  `The payment must be no more than ${RULES.refundWindowHours} hours old.`,
  `The amount must be ${naira(RULES.refundCapNaira)} or less.`
];
