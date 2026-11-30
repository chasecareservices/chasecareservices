/** Moving an item up or down a list ordered by sort_order. No server code: unit tested. */

export type OrderRow = { id: string; sort_order: number | null; group: string };

/**
 * The new sort_order values after moving `id` one place up or down within its group
 * (e.g. "Board" or "Team"). The group is renumbered 10, 20, 30… so ties and gaps are
 * tidied up. Returns only the rows whose value changes; empty if it can't move.
 */
export function moveInList(rows: OrderRow[], id: string, direction: "up" | "down"): { id: string; sort_order: number }[] {
  const target = rows.find((r) => r.id === id);
  if (!target) return [];
  const group = rows.filter((r) => r.group === target.group).sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
  const i = group.findIndex((r) => r.id === id);
  const j = direction === "up" ? i - 1 : i + 1;
  if (j < 0 || j >= group.length) return [];
  const order = [...group];
  [order[i], order[j]] = [order[j], order[i]];
  return order.map((r, k) => ({ id: r.id, sort_order: (k + 1) * 10 })).filter((r) => rows.find((x) => x.id === r.id)?.sort_order !== r.sort_order);
}
