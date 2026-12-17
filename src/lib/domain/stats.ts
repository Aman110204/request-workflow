import { CATEGORIES, PRIORITIES, STATUSES, type RecentActivity, type RequestItem, type Stats } from "@/types";

function zeroed<K extends string>(keys: readonly K[]): Record<K, number> {
  return Object.fromEntries(keys.map((key) => [key, 0])) as Record<K, number>;
}

/** Pure aggregation over the requests an actor is allowed to see. */
export function buildStats(items: RequestItem[], recentLimit = 8): Stats {
  const byStatus = zeroed(STATUSES);
  const byCategory = zeroed(CATEGORIES);
  const byPriority = zeroed(PRIORITIES);
  const recent: RecentActivity[] = [];

  for (const item of items) {
    byStatus[item.status] += 1;
    byCategory[item.category] += 1;
    byPriority[item.priority] += 1;
    for (const entry of item.history) {
      recent.push({ requestId: item.id, title: item.title, action: entry.action, to: entry.to, by: entry.by, at: entry.at });
    }
  }

  recent.sort((a, b) => b.at.localeCompare(a.at));
  return { total: items.length, byStatus, byCategory, byPriority, recent: recent.slice(0, recentLimit) };
}
