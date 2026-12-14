export const CASE_FILTERS: Record<string, { label: string; statuses: string[] | null }> = {
  all: { label: "All", statuses: null },
  needs: { label: "Needs a person", statuses: ["refund_failed", "error"] },
  progress: { label: "In progress", statuses: ["verifying", "received", "working", "refund_processing"] },
  refunded: { label: "Refunded", statuses: ["refunded"] },
  rejected: { label: "Rejected", statuses: ["rejected"] },
  closed: { label: "Cancelled or expired", statuses: ["cancelled", "expired"] }
};
