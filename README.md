<p align="center">
  <img src="public/logo.svg" width="72" alt="" />
</p>

<h1 align="center">Mai Kudi</h1>

<p align="center">
  An AI refund agent for payments and commerce.<br/>
  Pay, ask for your money back, and watch the agent find the payment, check the rules, decide and refund in under two minutes.
</p>

<p align="center">
  Built by Kolapo Imam for the live demo <b>Building AI Agents for Payments and Commerce</b> at Kwara AI Summit 2.0.
</p>

![Home](docs/screenshots/home.png)

## Why it exists

A refund case done by hand takes about 27 minutes. Someone reads the message, finds the transaction, checks the database, starts the refund, waits for it to clear and writes to the customer. Mai Kudi does the same work in under two minutes, and nobody on the merchant side touches it.

## What happens in the demo

1. **Pay.** An attendee scans the QR code, enters a name, email and any amount, and pays by card. The receipt email carries a payment reference.
2. **Ask.** They request a refund with the same email and the reference.
3. **Find.** Mai Kudi looks up the payment and its live status.
4. **Check.** It runs the five refund rules.
5. **Decide.** All five pass, it refunds. Any one fails, it rejects and names the rule.
6. **Email.** The customer hears back at every step until the money leaves.

Everything shows up live on the projector at `/live`.

<table>
  <tr>
    <td><img src="docs/screenshots/pay-mobile.png" alt="Payment form on a phone" /></td>
    <td><img src="docs/screenshots/paid-mobile.png" alt="Payment confirmed with the reference" /></td>
    <td><img src="docs/screenshots/case-approved-mobile.png" alt="Approved refund timeline" /></td>
    <td><img src="docs/screenshots/case-rejected-mobile.png" alt="Rejected refund with the reason" /></td>
  </tr>
  <tr>
    <td align="center">Pay</td>
    <td align="center">Receipt and reference</td>
    <td align="center">Approved</td>
    <td align="center">Rejected, with the reason</td>
  </tr>
</table>

## The refund rules

| Rule | Fails when |
|---|---|
| The payment exists and went through | The reference is unknown or the payment never completed |
| The request comes from the email that paid | Someone else asks for the refund |
| It hasn’t been refunded before | A second request on the same payment |
| It was paid within the last 24 hours | The payment is older |
| The amount is ₦10,000 or less | A bigger payment |

The rules live in [`lib/rules.ts`](lib/rules.ts). The model reads the case, calls tools and writes the explanation, but code decides. `approve_and_refund` only works when every rule passes and `reject_request` only when one fails, and the rules run again right before any money moves. Whatever a customer types in the reason box can’t change the outcome.

If the model can’t be reached, the same steps run without it, so a stage demo never stalls.

## The live board

![Live board](docs/screenshots/live-board.png)

## The control room

`/admin` is behind a passcode. It switches between Sandbox and Live, pauses everything at once and shows a setup checklist with every case and payment.

![Control room](docs/screenshots/admin.png)

## How it fits together

```mermaid
flowchart LR
  A[Attendee phone] -->|pay| P[/api/pay/]
  P --> C[Hosted card checkout]
  C -->|webhook| W[/api/webhooks/sandbox or live/]
  W --> DB[(Supabase)]
  W --> E[Email]
  A -->|refund request| R[/api/refund/]
  R --> AG[Agent loop]
  AG -->|find_payment, check_refund_rules| DB
  AG -->|approve_and_refund| API[Payments API]
  AG --> E
  API -->|refund.paid webhook| W
  DB --> L[/live board/]
```

| Part | Where |
|---|---|
| Agent loop and tools | `lib/agent.ts` |
| Refund rules | `lib/rules.ts` |
| Payments API wrapper | `lib/payments.ts` |
| Webhook handling | `lib/events.ts`, `app/api/webhooks/[env]` |
| Emails | `lib/email.ts` |
| Database | `lib/db.ts`, `supabase/schema.sql` |

Stack: Next.js 16, TypeScript, Claude Sonnet 5.5 through Vercel AI Gateway, Supabase, Resend, Vercel.

## Set up

### 1. Database
Create a Supabase project, open the SQL editor, paste [`supabase/schema.sql`](supabase/schema.sql) and run it. Copy the project URL and service role key.

### 2. Email
In Resend create an API key with sending access only, restricted to the verified domain you send from.

### 3. Deploy on Vercel
Import this repository, name the project `agentmaikudi`, and add every variable from [`.env.example`](.env.example). Leave the live payment values empty until you need them.

### 4. Webhooks
In the payment dashboard add one endpoint per environment.

| Environment | URL |
|---|---|
| Sandbox | `https://agentmaikudi.vercel.app/api/webhooks/sandbox` |
| Live | `https://agentmaikudi.vercel.app/api/webhooks/live` |

Events to send: `checkout.completed`, `collection.succeeded`, `collection.failed`, `checkout.expired`, `refund.paid`, `refund.failed`. Put each signing secret in Vercel and redeploy.

### 5. Check
Open `/admin`, sign in and make sure every line of the setup check is green. Then pay ₦2,000 in sandbox and ask for it back.

## Running the talk

1. Projector on `/live`, phone or laptop on `/admin`.
2. Sandbox for the safe run. A sandbox refund completes about two minutes after approval.
3. To show a rejection, pay more than ₦10,000, use a different email, or ask twice for the same payment.
4. Live charges real cards, capped at ₦5,000. Card refunds take 5 to 7 working days to reach the bank and processing fees aren’t returned.
5. The pause switch stops new payments and refunds straight away.

## Test locally without any keys

```bash
npm install
npm run build
MOCK_PROVIDER=1 MOCK_EMAIL=1 APP_BASE_URL=http://localhost:3100 ADMIN_PASSCODE=test npx next start -p 3100
npm run test:flow
```

This runs an in memory database and a fake payment provider, and prints emails to the console. To test the model path offline, run `node scripts/mock-model.mjs` and add `ANTHROPIC_API_KEY=test ANTHROPIC_BASE_URL=http://localhost:4010` when starting the app.

Never set `MOCK_PROVIDER` or `MOCK_EMAIL` in Vercel.

## Licence

Private. All rights reserved.
