import type { HistoryEntry, RequestItem, Status } from "@/types";
import type { ListFilter, RequestStore } from "./types";

const clone = (item: RequestItem): RequestItem => ({
  ...item,
  history: item.history.map((entry) => ({ ...entry })),
});

/** Default for local development and unit tests. Data is lost on restart. */
export class MemoryStore implements RequestStore {
  private readonly items = new Map<string, RequestItem>();

  async insert(item: RequestItem): Promise<RequestItem> {
    this.items.set(item.id, clone(item));
    return clone(item);
  }

  async findById(id: string): Promise<RequestItem | null> {
    const item = this.items.get(id);
    return item ? clone(item) : null;
  }

  async list(filter: ListFilter = {}): Promise<RequestItem[]> {
    return [...this.items.values()]
      .filter((item) => !filter.createdBy || item.createdBy === filter.createdBy)
      .filter((item) => !filter.status || item.status === filter.status)
      .filter((item) => !filter.notStatus || item.status !== filter.notStatus)
      .map(clone);
  }

  async applyTransition(id: string, from: Status, to: Status, entry: HistoryEntry): Promise<RequestItem | null> {
    const item = this.items.get(id);
    if (!item || item.status !== from) return null;
    item.status = to;
    item.updatedAt = entry.at;
    item.history.push({ ...entry });
    return clone(item);
  }

  async reset(): Promise<void> {
    this.items.clear();
  }
}
