// Customer emails. Plain, friendly, and they never name a payment provider.
import { Resend } from "resend";
import { config, type Mode } from "./config";
import { firstName, naira } from "./format";
import { when } from "./time";

export type EmailKind = "code" | "cancelled" | "receipt" | "request_received" | "approved" | "rejected" | "refund_sent" | "refund_failed";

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
  code?: string;
  cancelUrl?: string;
}

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

function content(i: EmailInput): { subject: string; heading: string; lines: string[]; cta?: { label: string; url: string } } {
  const amt = naira(i.amount);
  const hi = `Hi ${firstName(i.name)},`;
  switch (i.kind) {
    case "code":
      return {
        subject: `Your Mai Kudi code is ${i.code}`,
        heading: "Confirm it’s you",
        lines: [
          hi,
          `Enter this code to confirm the refund request for payment ${i.paymentRef} came from you.`,
          "It expires in 10 minutes. If you didn’t ask for a refund, you can ignore this email."
        ]
      };
    case "cancelled":
      return {
        subject: `Refund request cancelled, ${i.caseRef}`,
        heading: "Refund request cancelled",
        lines: [hi, `You cancelled the refund request for payment ${i.paymentRef}.`, "Nothing has been refunded and your payment stays as it is."]
      };
    case "receipt":
      return {
        subject: `Payment successful, ${amt}`,
        heading: "Payment successful",
        lines: [hi, `Thank you. Your payment of ${amt} went through.`, `Your payment reference is ${i.paymentRef}.`],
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
          "We will email you again once the money has left us."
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

const HEADER: Record<EmailKind, string> = {
  code: "think",
  cancelled: "wave",
  receipt: "coin",
  request_received: "think",
  approved: "phone",
  rejected: "think",
  refund_sent: "wave",
  refund_failed: "think"
};

const STATUS: Record<EmailKind, { label: string; bg: string; fg: string }> = {
  code: { label: "YOUR CODE", bg: "#D7EBDD", fg: "#0F3D2A" },
  cancelled: { label: "CANCELLED", bg: "#D7EBDD", fg: "#0F3D2A" },
  receipt: { label: "PAYMENT SUCCESSFUL", bg: "#3DDC6E", fg: "#121512" },
  request_received: { label: "REVIEWING", bg: "#D7EBDD", fg: "#0F3D2A" },
  approved: { label: "APPROVED", bg: "#3DDC6E", fg: "#121512" },
  rejected: { label: "NOT APPROVED", bg: "#F7E1DB", fg: "#A3311F" },
  refund_sent: { label: "REFUND SENT", bg: "#0F3D2A", fg: "#3DDC6E" },
  refund_failed: { label: "NEEDS A PERSON", bg: "#F7E1DB", fg: "#A3311F" }
};

export function render(i: EmailInput): { subject: string; html: string; text: string } {
  const c = content(i);
  const base = config.baseUrl();
  const status = STATUS[i.kind];
  const font = "font-family:Arial,Helvetica,sans-serif";

  const test =
    i.mode === "sandbox"
      ? `<tr><td style="padding:20px 32px 0"><span style="display:inline-block;background:#FFE58A;color:#121512;border:2px solid #121512;border-radius:999px;padding:5px 12px;${font};font-size:12px;font-weight:700;letter-spacing:1.5px">TEST · NO REAL MONEY</span></td></tr>`
      : "";

  const rows: [string, string][] = [];
  if (i.amount > 0) rows.push(["Amount", naira(i.amount)]);
  rows.push(["Payment reference", i.paymentRef]);
  if (i.caseRef) rows.push(["Refund request", i.caseRef]);
  rows.push(["Date", when(new Date(), true)]);
  const details = rows
    .map(
      ([k, v], n) =>
        `<tr><td style="padding:12px 16px;${n ? "border-top:1px solid #E4DDCF;" : ""}${font};font-size:14px;color:#5D675F">${esc(k)}</td><td align="right" style="padding:12px 16px;${n ? "border-top:1px solid #E4DDCF;" : ""}font-family:'Courier New',monospace;font-size:15px;font-weight:700;color:#121512">${esc(v)}</td></tr>`
    )
    .join("");

  const greeting = c.lines[0];
  const body = c.lines
    .slice(1)
    .map((l) =>
      l === "What did not pass"
        ? `<p style="margin:18px 0 6px;${font};font-size:13px;font-weight:700;letter-spacing:1px;color:#A3311F;text-transform:uppercase">${esc(l)}</p>`
        : `<p style="margin:0 0 12px;${font};font-size:16px;line-height:1.6;color:#3C463F">${esc(l)}</p>`
    )
    .join("");

  const codeBox = i.code
    ? `<tr><td style="padding:4px 32px 20px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0F3D2A;border:2px solid #121512;border-radius:14px"><tr><td align="center" style="padding:22px 12px"><span style="font-family:'Courier New',monospace;font-size:40px;font-weight:700;letter-spacing:12px;color:#3DDC6E">${esc(i.code)}</span></td></tr></table></td></tr>`
    : "";

  const cancel = i.cancelUrl
    ? `<tr><td style="padding:18px 32px 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F7E1DB;border:2px solid #121512;border-radius:14px"><tr><td style="padding:14px 16px;${font};font-size:14px;line-height:1.5;color:#121512"><b>Didn’t ask for this refund?</b> <a href="${esc(i.cancelUrl)}" style="color:#A3311F;font-weight:700;text-decoration:underline">${i.kind === "approved" ? "Tell us right away" : "Cancel this request"}</a></td></tr></table></td></tr>`
    : "";

  const cta = c.cta
    ? `<tr><td style="padding:8px 32px 4px"><a href="${esc(c.cta.url)}" style="display:inline-block;background:#3DDC6E;color:#121512;${font};font-size:16px;font-weight:700;text-decoration:none;padding:14px 26px;border:2px solid #121512;border-radius:999px">${esc(c.cta.label)}</a></td></tr>`
    : "";

  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><title>${esc(c.subject)}</title></head>
<body style="margin:0;padding:0;background:#F5F0E6">
<div style="display:none;max-height:0;overflow:hidden">${esc(c.heading)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F5F0E6"><tr><td align="center" style="padding:28px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#FBF8F1;border:2px solid #121512;border-radius:20px;overflow:hidden">
<tr><td style="padding:0;line-height:0"><img src="${base}/email/header-${HEADER[i.kind]}.png" width="600" alt="Mai Kudi" style="display:block;width:100%;max-width:600px;height:auto;border:0"></td></tr>
${test}
<tr><td style="padding:22px 32px 0"><span style="display:inline-block;background:${status.bg};color:${status.fg};border-radius:999px;padding:6px 12px;${font};font-size:12px;font-weight:700;letter-spacing:1.5px">${status.label}</span></td></tr>
<tr><td style="padding:14px 32px 0"><h1 style="margin:0;${font};font-size:26px;line-height:1.25;font-weight:700;color:#121512">${esc(c.heading)}</h1></td></tr>
<tr><td style="padding:16px 32px 4px"><p style="margin:0 0 12px;${font};font-size:16px;line-height:1.6;color:#121512">${esc(greeting)}</p>${body}</td></tr>
${codeBox}
<tr><td style="padding:4px 32px 20px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#FFFFFF;border:2px solid #121512;border-radius:14px">${details}</table></td></tr>
${cta}
${cancel}
<tr><td style="padding:0 0 28px"></td></tr>
<tr><td style="background:#0F3D2A;padding:20px 32px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
<td style="${font};font-size:14px;font-weight:700;color:#F5F0E6">Mai Kudi</td>
<td align="right" style="${font};font-size:13px;color:#BFD8C8">Built by <a href="https://kolapo.ng" style="color:#3DDC6E;font-weight:700;text-decoration:underline">Kolapo Imam</a></td>
</tr></table>
</td></tr>
</table>
<p style="margin:14px 0 0;${font};font-size:12px;color:#5D675F">A live AI agent demo for payments and commerce</p>
</td></tr></table>
</body></html>`;

  const text = [
    i.mode === "sandbox" ? "TEST · NO REAL MONEY\n" : "",
    c.heading,
    "",
    ...c.lines,
    i.code ? `\nYour code: ${i.code}\n` : "",
    "",
    ...rows.map(([k, v]) => `${k}: ${v}`),
    c.cta ? `\n${c.cta.label}: ${c.cta.url}` : "",
    i.cancelUrl ? `\nDidn’t ask for this refund? ${i.cancelUrl}` : "",
    "\nMai Kudi. Built by Kolapo Imam, https://kolapo.ng"
  ].join("\n");
  return { subject: (i.mode === "sandbox" ? "[TEST] " : "") + c.subject, html, text };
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
