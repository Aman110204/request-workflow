export type Role = "Creator" | "Reviewer";
export type Status = "Draft" | "Submitted" | "Approved" | "Rejected" | "Cancelled";
export type Action = "submit" | "approve" | "reject" | "cancel";

export const ROLES: Role[] = ["Creator", "Reviewer"];
export const STATUSES: Status[] = ["Draft", "Submitted", "Approved", "Rejected", "Cancelled"];
export const ACTIONS: Action[] = ["submit", "approve", "reject", "cancel"];

export const CATEGORIES = ["Hardware", "Software", "Access", "Travel", "Finance", "Other"] as const;
export type Category = (typeof CATEGORIES)[number];

export const PRIORITIES = ["Low", "Medium", "High"] as const;
export type Priority = (typeof PRIORITIES)[number];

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
  at: string; // ISO
}

export interface RequestItem {
  id: string;
  title: string;
  description: string;
  category: Category;
  priority: Priority;
  status: Status;
  createdBy: string;
  createdAt: string; // ISO
  updatedAt: string; // ISO
  history: HistoryEntry[]; // oldest first
}

export interface CreateRequestInput {
  title: string;
  description: string;
  category?: Category; // defaults to "Other"
  priority?: Priority; // defaults to "Medium"
}

/** What the LLM extracts from free text. The user reviews it before anything is saved. */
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

export type ErrorCode =
  | "VALIDATION_ERROR"
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "INVALID_TRANSITION"
  | "RATE_LIMITED"
  | "LLM_ERROR"
  | "LLM_UNAVAILABLE"
  | "INTERNAL_ERROR";

export interface ApiErrorBody {
  error: { code: ErrorCode; message: string; details?: unknown };
}
export interface ApiSuccessBody<T> {
  data: T;
}
