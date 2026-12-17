import { CATEGORIES, PRIORITIES, STATUSES, type RecentActivity, type RequestItem, type Stats } from "@/types";

function zeroed<K extends string>(keys: readonly K[]): Record<K, number> {
  return Object.fromEntries(keys.map((key) => [key, 0])) as Record<K, number>;
}

/** Pure aggregation over the requests an actor is allowed to see. */
export function buildStats(items: RequestItem[], recentLimit = 8): Stats {
  const byStatus = zeroed(STATUSES);
  const byCategory = zeroed(CATEGORIES);
  const byPriority = zeroed(PRIORITIES);
  const events: { order: number; activity: RecentActivity }[] = [];

  for (const item of items) {
    byStatus[item.status] += 1;
    byCategory[item.category] += 1;
    byPriority[item.priority] += 1;
    for (const entry of item.history) {
      events.push({
        order: events.length,
        activity: { requestId: item.id, title: item.title, action: entry.action, to: entry.to, by: entry.by, at: entry.at },
      });
    }
  }

  // Newest first. Items and their history arrive oldest first, so a later position breaks ties
  // between events that share a millisecond.
  events.sort((a, b) => b.activity.at.localeCompare(a.activity.at) || b.order - a.order);
  const recent = events.slice(0, recentLimit).map((e) => e.activity);
  return { total: items.length, byStatus, byCategory, byPriority, recent };
}
