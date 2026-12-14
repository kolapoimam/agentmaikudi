import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { config } from "./config";

export const OTP_TTL_MS = 10 * 60_000;
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_RESEND_MS = 30_000;

export function newCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

export function hashCode(caseId: string, code: string): string {
  return createHmac("sha256", config.sessionSecret()).update(`${caseId}:${code}`).digest("hex");
}

export function codeMatches(caseId: string, code: string, hash: string | null | undefined): boolean {
  if (!hash || !/^\d{6}$/.test(code)) return false;
  const a = Buffer.from(hashCode(caseId, code));
  const b = Buffer.from(hash);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function cancelToken(caseId: string): string {
  return createHmac("sha256", config.sessionSecret()).update(`cancel:${caseId}`).digest("hex").slice(0, 32);
}

export function cancelTokenMatches(caseId: string, token: string): boolean {
  const a = Buffer.from(cancelToken(caseId));
  const b = Buffer.from(token);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function cancelUrl(caseId: string): string {
  return `${config.baseUrl()}/cancel?case=${caseId}&t=${cancelToken(caseId)}`;
}
