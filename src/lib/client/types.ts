/**
 * Client-side mirror of the shapes in CONTRACT.md.
 * Kept inside Agent C's folder so the UI does not depend on files owned by other agents.
 */
export const ROLES = ["Creator", "Reviewer"] as const;
export type Role = (typeof ROLES)[number];

export const STATUSES = ["Draft", "Submitted", "Approved", "Rejected", "Cancelled"] as const;
export type Status = (typeof STATUSES)[number];

export const CATEGORIES = ["Hardware", "Software", "Access", "Travel", "Finance", "Other"] as const;
export type Category = (typeof CATEGORIES)[number];

export const PRIORITIES = ["Low", "Medium", "High"] as const;
export type Priority = (typeof PRIORITIES)[number];

export const ACTIONS = ["submit", "approve", "reject", "cancel"] as const;
export type Action = (typeof ACTIONS)[number];

export const ERROR_CODES = [
  "VALIDATION_ERROR",
  "UNAUTHENTICATED",
  "FORBIDDEN",
  "NOT_FOUND",
  "INVALID_TRANSITION",
  "RATE_LIMITED",
  "LLM_ERROR",
  "LLM_UNAVAILABLE",
  "INTERNAL_ERROR",
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];

/** Codes the API can return, plus one that only the client can produce. */
export type ClientErrorCode = ErrorCode | "NETWORK_ERROR";

export interface Actor {
  id: string;
  role: Role;
}

export interface HistoryEntry {
  action: Action | "create";
  from: Status | null;
  to: Status;
  by: string;
  role: Role;
  at: string;
}

/** The UI relies only on id/title/description/status; the rest are optional and shown when present. */
export interface RequestItem {
  id: string;
  title: string;
  description: string;
  category?: Category;
  priority?: Priority;
  status: Status;
  createdBy?: string;
  createdAt?: string;
  updatedAt?: string;
  history?: HistoryEntry[];
}

export interface CreateRequestInput {
  title: string;
  description: string;
  category?: Category;
  priority?: Priority;
}

export interface RequestDraft {
  title: string;
  description: string;
  category: Category;
  priority: Priority;
}

export interface RecentActivity {
  requestId: string;
  title: string;
  action: HistoryEntry["action"];
  to: Status;
  by: string;
  at: string;
}

export interface Stats {
  total: number;
  byStatus: Record<Status, number>;
  byCategory: Record<Category, number>;
  byPriority: Record<Priority, number>;
  recent: RecentActivity[];
}

/** Zod `flatten()` output, as returned in `error.details`. */
export interface ValidationDetails {
  formErrors: string[];
  fieldErrors: Record<string, string[] | undefined>;
}
