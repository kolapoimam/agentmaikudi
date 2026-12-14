import { randomBytes } from "node:crypto";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function shortCode(prefix: string, length = 6): string {
  const bytes = randomBytes(length);
  let out = "";
  for (let i = 0; i < length; i++) out += ALPHABET[bytes[i] % ALPHABET.length];
  return `${prefix}-${out}`;
}

export function naira(amount: number): string {
  return "₦" + amount.toLocaleString("en-NG", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

export function toDecimalString(amount: number): string {
  return amount.toFixed(2);
}

export function maskEmail(email: string): string {
  const [user, domain] = email.split("@");
  if (!domain) return "hidden";
  const head = user.slice(0, 1);
  return `${head}${"•".repeat(Math.max(2, Math.min(5, user.length - 1)))}@${domain}`;
}

export function normaliseEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim()) && value.length <= 254;
}

export function firstName(name: string): string {
  const n = name.trim().split(/\s+/)[0] ?? "";
  return n.length > 0 ? n : "there";
}
