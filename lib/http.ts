export function json(data: unknown, status = 200): Response {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

export function fail(message: string, status = 400): Response {
  return json({ error: message }, status);
}

export async function body(req: Request): Promise<Record<string, unknown>> {
  try {
    const b = await req.json();
    return b && typeof b === "object" ? (b as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

export function text(v: unknown, max: number): string {
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

type Handler<C> = (req: Request, ctx: C) => Promise<Response>;

/** Wraps a route so any crash still answers with JSON the page can show. */
export function safe<C>(handler: Handler<C>): Handler<C> {
  return async (req, ctx) => {
    try {
      return await handler(req, ctx);
    } catch (e) {
      console.error("route failed", new URL(req.url).pathname, e instanceof Error ? e.message : e);
      return json({ error: "Something went wrong on our side. Try again in a moment." }, 500);
    }
  };
}
