import { webhooks } from "@bachs/sdk";
import { config, type Mode } from "@/lib/config";
import { db } from "@/lib/db";
import { handleEvent } from "@/lib/events";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function POST(req: Request, ctx: { params: Promise<{ env: string }> }) {
  const { env } = await ctx.params;
  if (env !== "sandbox" && env !== "live") return new Response("Not found", { status: 404 });
  const mode = env as Mode;
  const secret = config.webhookSecret(mode);
  if (!secret) return new Response("Not configured", { status: 503 });

  const raw = new Uint8Array(await req.arrayBuffer());
  let event: { id: string; type: string; data: Record<string, unknown> };
  try {
    event = webhooks.constructEvent(raw, req.headers, secret);
  } catch (e) {
    console.error("webhook rejected", mode, e instanceof Error ? e.message : e);
    return new Response("Invalid signature", { status: 400 });
  }
  console.log("webhook received", mode, event.type);

  try {
    // Handlers are safe to repeat, so record the event only after it worked. A failure returns 500 and gets retried.
    await handleEvent(mode, event.type, event.data);
    await db().firstTimeEvent(event.id);
    return new Response("ok", { status: 200 });
  } catch (e) {
    console.error("webhook handling failed", event.type, e);
    return new Response("Retry later", { status: 500 });
  }
}
