/** Has a caregiver read the latest care plan? No server code: unit tested. */

export type ReadState = "none" | "unread" | "updated" | "read";

/** When the care plan last changed: the written plan, or a care plan document added or replaced. */
export function carePlanChangedAt(planUpdatedAt: string | null | undefined, docs: { created_at: string; updated_at?: string | null }[]) {
  const times = [planUpdatedAt, ...docs.map((d) => d.updated_at ?? d.created_at)].filter((t): t is string => Boolean(t));
  if (!times.length) return null;
  return times.reduce((a, b) => (new Date(a) > new Date(b) ? a : b));
}

/** "none" (no care plan yet), "unread", "updated" (changed since they read it) or "read". */
export function readState(changedAt: string | null, readAt: string | null | undefined): ReadState {
  if (!changedAt) return "none";
  if (!readAt) return "unread";
  return new Date(readAt) >= new Date(changedAt) ? "read" : "updated";
}

export const READ_LABEL: Record<ReadState, string> = {
  none: "No care plan yet",
  unread: "New care plan: please read",
  updated: "Care plan updated: please read",
  read: "Care plan read",
};
