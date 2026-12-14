// Central settings. Every secret comes from environment variables set in Vercel.

export type Mode = "sandbox" | "live";

export const RULES = {
  refundCapNaira: 10_000,
  refundWindowHours: 24,
  minPaymentNaira: 100,
  maxPaymentNaira: { sandbox: 1_000_000, live: 5_000 } as Record<Mode, number>
};

function env(name: string): string | undefined {
  const v = process.env[name];
  return v && v.trim() !== "" ? v.trim() : undefined;
}

export const config = {
  baseUrl: () => (env("APP_BASE_URL") ?? "http://localhost:3000").replace(/\/$/, ""),
  apiKey: (mode: Mode) => env(mode === "live" ? "PAY_LIVE_SECRET_KEY" : "PAY_SANDBOX_SECRET_KEY"),
  apiBase: (mode: Mode) => (mode === "live" ? "https://api.bachs.io" : "https://sandbox-api.bachs.io"),
  webhookSecret: (mode: Mode) => env(mode === "live" ? "PAY_LIVE_WEBHOOK_SECRET" : "PAY_SANDBOX_WEBHOOK_SECRET"),
  anthropicKey: () => env("ANTHROPIC_API_KEY"),
  gatewayKey: () => env("AI_GATEWAY_API_KEY"),
  geminiKey: () => env("GEMINI_API_KEY"),
  geminiModel: () => env("GEMINI_MODEL") ?? "gemini-flash-latest",
  // On Vercel the AI Gateway is reached with the project's own OIDC token, so no key is needed.
  useGateway: () => !env("ANTHROPIC_API_KEY") && !env("GEMINI_API_KEY") && (!!env("AI_GATEWAY_API_KEY") || !!process.env.VERCEL),
  modelAvailable: () => !!env("ANTHROPIC_API_KEY") || !!env("GEMINI_API_KEY") || !!env("AI_GATEWAY_API_KEY") || !!process.env.VERCEL,
  model: () =>
    env("ANTHROPIC_MODEL") ??
    (!env("ANTHROPIC_API_KEY") && (env("AI_GATEWAY_API_KEY") || process.env.VERCEL) ? "anthropic/claude-sonnet-5.5" : "claude-sonnet-5-5"),
  resendKey: () => env("RESEND_API_KEY"),
  emailFrom: () => env("EMAIL_FROM") ?? "Mai Kudi <maikudi@sportcliq.com>",
  emailReplyTo: () => env("EMAIL_REPLY_TO"),
  supabaseUrl: () => env("SUPABASE_URL"),
  supabaseKey: () => env("SUPABASE_SERVICE_ROLE_KEY"),
  adminPasscode: () => env("ADMIN_PASSCODE"),
  sessionSecret: () => env("SESSION_SECRET") ?? env("ADMIN_PASSCODE") ?? "dev-only-secret",
  // Local testing only. Never set these in Vercel.
  mockProvider: () => env("MOCK_PROVIDER") === "1",
  mockEmail: () => env("MOCK_EMAIL") === "1" || !env("RESEND_API_KEY")
};
