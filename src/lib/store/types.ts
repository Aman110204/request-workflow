import type { HistoryEntry, RequestItem, Status } from "@/types";

export interface ListFilter {
  createdBy?: string;
  status?: Status;
  notStatus?: Status;
}

/**
 * Persistence boundary. The domain service owns every rule; a store only saves and loads.
 * `applyTransition` must be atomic and conditional on the current status, so two people
 * acting on the same request at once cannot both win.
 */
export interface RequestStore {
  insert(item: RequestItem): Promise<RequestItem>;
  findById(id: string): Promise<RequestItem | null>;
  /** Oldest first. */
  list(filter?: ListFilter): Promise<RequestItem[]>;
  /** Returns null when the request is missing or its status is no longer `from`. */
  applyTransition(id: string, from: Status, to: Status, entry: HistoryEntry): Promise<RequestItem | null>;
  /** Tests only: removes everything. */
  reset(): Promise<void>;
}
