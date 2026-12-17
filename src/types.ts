export type Role = "Creator" | "Reviewer";
export type Status = "Draft" | "Submitted" | "Approved" | "Rejected" | "Cancelled";
export type Action = "submit" | "approve" | "reject" | "cancel";

export const ROLES: Role[] = ["Creator", "Reviewer"];
export const STATUSES: Status[] = ["Draft", "Submitted", "Approved", "Rejected", "Cancelled"];
export const ACTIONS: Action[] = ["submit", "approve", "reject", "cancel"];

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
  status: Status;
  createdBy: string;
  createdAt: string; // ISO
  updatedAt: string; // ISO
  history: HistoryEntry[]; // oldest first
}

export interface CreateRequestInput {
  title: string;
  description: string;
}

export type ErrorCode =
  | "VALIDATION_ERROR"
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "INVALID_TRANSITION"
  | "INTERNAL_ERROR";

export interface ApiErrorBody {
  error: { code: ErrorCode; message: string; details?: unknown };
}
export interface ApiSuccessBody<T> {
  data: T;
}
