// One way to show time everywhere: 12 hour clock, Lagos time.
export function when(iso: string | Date, withYear = false): string {
  const d = typeof iso === "string" ? new Date(iso) : iso;
  return d.toLocaleString("en-NG", {
    timeZone: "Africa/Lagos",
    day: "numeric",
    month: "short",
    ...(withYear ? { year: "numeric" } : {}),
    hour: "numeric",
    minute: "2-digit",
    hour12: true
  }).replace(/\b(am|pm)\b/i, (m) => m.toUpperCase());
}

export function clock(iso: string | Date): string {
  const d = typeof iso === "string" ? new Date(iso) : iso;
  return d
    .toLocaleTimeString("en-NG", { timeZone: "Africa/Lagos", hour: "numeric", minute: "2-digit", hour12: true })
    .replace(/\b(am|pm)\b/i, (m) => m.toUpperCase());
}
