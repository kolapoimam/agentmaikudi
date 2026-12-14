// Customer emails. Plain, friendly, and they never name a payment provider.
import { Resend } from "resend";
import { config, type Mode } from "./config";
import { firstName, naira } from "./format";

export type EmailKind = "receipt" | "request_received" | "approved" | "rejected" | "refund_sent" | "refund_failed";

interface EmailInput {
  kind: EmailKind;
  to: string;
  name: string;
  mode: Mode;
  amount: number;
  paymentRef: string;
  caseRef?: string;
  caseUrl?: string;
  explanation?: string;
  reasons?: string[];
}

const C = { cream: "#F5F0E6", paper: "#FBF8F1", ink: "#121512", soft: "#3C463F", forest: "#0F3D2A", lime: "#3DDC6E" };

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

function content(i: EmailInput): { subject: string; heading: string; lines: string[]; cta?: { label: string; url: string } } {
  const amt = naira(i.amount);
  const hi = `Hi ${firstName(i.name)},`;
  switch (i.kind) {
    case "receipt":
      return {
        subject: `Payment received, ${amt}`,
        heading: "Payment received",
        lines: [
          hi,
          `We received your payment of ${amt}.`,
          `Your payment reference is ${i.paymentRef}. Keep it if you want to request a refund.`
        ],
        cta: { label: "Request a refund", url: `${config.baseUrl()}/refund?ref=${encodeURIComponent(i.paymentRef)}` }
      };
    case "request_received":
      return {
        subject: `We got your refund request, ${i.caseRef}`,
        heading: "Refund request received",
        lines: [
          hi,
          `Mai Kudi is reviewing your request for ${amt} on payment ${i.paymentRef}.`,
          "You will get another email with the decision in a moment."
        ],
        cta: i.caseUrl ? { label: "Follow your request", url: i.caseUrl } : undefined
      };
    case "approved":
      return {
        subject: `Refund approved, ${amt}`,
        heading: "Your refund is approved",
        lines: [
          hi,
          i.explanation ?? `Your refund of ${amt} meets our refund rules.`,
          "We have started the refund. We will email you again once the money has left us."
        ],
        cta: i.caseUrl ? { label: "Follow your request", url: i.caseUrl } : undefined
      };
    case "rejected":
      return {
        subject: `About your refund request, ${i.caseRef}`,
        heading: "We could not approve this refund",
        lines: [
          hi,
          i.explanation ?? "Your request does not meet our refund rules.",
          ...(i.reasons && i.reasons.length ? ["What did not pass", ...i.reasons.map((r) => `• ${r}`)] : []),
          "If you think this is a mistake, reply to this email and a person will look at it."
        ],
        cta: i.caseUrl ? { label: "See the details", url: i.caseUrl } : undefined
      };
    case "refund_sent":
      return {
        subject: `Refund sent, ${amt}`,
        heading: "Your refund is on its way",
        lines: [
          hi,
          `We have sent your refund of ${amt} for payment ${i.paymentRef}.`,
          i.mode === "live"
            ? "Card refunds can take 5 to 7 working days to show in your bank account."
            : "This was a test payment, so no real money moved."
        ]
      };
    case "refund_failed":
      return {
        subject: `Refund delayed, ${i.caseRef}`,
        heading: "Your refund needs a person",
        lines: [
          hi,
          `We could not complete the refund of ${amt} automatically.`,
          "A member of the team will follow up with you directly."
        ]
      };
  }
}

function render(i: EmailInput): { subject: string; html: string; text: string } {
  const c = content(i);
  const testNote =
    i.mode === "sandbox"
      ? `<p style="margin:0 0 16px;font:600 12px/1.4 Arial,sans-serif;letter-spacing:1px;color:${C.forest};text-transform:uppercase">Test mode, no real money</p>`
      : "";
  const body = c.lines
    .map((l) => `<p style="margin:0 0 14px;font:16px/1.55 Arial,sans-serif;color:${C.soft}">${esc(l)}</p>`)
    .join("");
  const cta = c.cta
    ? `<p style="margin:24px 0 8px"><a href="${esc(c.cta.url)}" style="display:inline-block;background:${C.lime};color:${C.ink};font:700 15px Arial,sans-serif;text-decoration:none;padding:14px 22px;border:2px solid ${C.ink};border-radius:12px">${esc(c.cta.label)}</a></p>`
    : "";
  const html = `<!doctype html><html><body style="margin:0;background:${C.cream};padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
<table role="presentation" width="100%" style="max-width:520px;background:${C.paper};border:2px solid ${C.ink};border-radius:20px" cellpadding="0" cellspacing="0"><tr><td style="padding:28px">
<p style="margin:0 0 20px;font:700 18px Arial,sans-serif;color:${C.forest}">Mai Kudi</p>
${testNote}
<h1 style="margin:0 0 16px;font:700 24px/1.25 Arial,sans-serif;color:${C.ink}">${esc(c.heading)}</h1>
${body}${cta}
</td></tr></table>
<p style="margin:16px 0 0;font:12px Arial,sans-serif;color:${C.soft}">Sent by Mai Kudi, a merchant support agent</p>
</td></tr></table></body></html>`;
  const text = [c.heading, "", ...c.lines, c.cta ? `\n${c.cta.label}: ${c.cta.url}` : ""].join("\n");
  return { subject: c.subject, html, text };
}

export async function sendEmail(i: EmailInput): Promise<{ ok: boolean; id?: string; error?: string }> {
  const msg = render(i);
  if (config.mockEmail()) {
    console.log(`[mock email] to=${i.to} subject="${msg.subject}"`);
    const g = globalThis as unknown as { __mails?: { to: string; subject: string; kind: EmailKind }[] };
    (g.__mails ??= []).push({ to: i.to, subject: msg.subject, kind: i.kind });
    return { ok: true, id: "mock" };
  }
  try {
    const resend = new Resend(config.resendKey());
    const { data, error } = await resend.emails.send({
      from: config.emailFrom(),
      to: [i.to],
      subject: msg.subject,
      html: msg.html,
      text: msg.text,
      replyTo: config.emailReplyTo()
    });
    if (error) return { ok: false, error: error.message };
    return { ok: true, id: data?.id };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Email failed" };
  }
}
