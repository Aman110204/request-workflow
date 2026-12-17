/**
 * Client-side mirror of the shapes in CONTRACT.md.
 * Kept inside Agent C's folder so the UI does not depend on files owned by other agents.
 */
export const ROLES = ["Creator", "Reviewer"] as const;
export type Role = (typeof ROLES)[number];

export const STATUSES = ["Draft", "Submitted", "Approved", "Rejected", "Cancelled"] as const;
export type Status = (typeof STATUSES)[number];

export const ACTIONS = ["submit", "approve", "reject", "cancel"] as const;
export type Action = (typeof ACTIONS)[number];

export const ERROR_CODES = [
  "VALIDATION_ERROR",
  "UNAUTHENTICATED",
  "FORBIDDEN",
  "NOT_FOUND",
  "INVALID_TRANSITION",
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
  status: Status;
  createdBy?: string;
  createdAt?: string;
  updatedAt?: string;
  history?: HistoryEntry[];
}

export interface CreateRequestInput {
  title: string;
  description: string;
}

/** Zod `flatten()` output, as returned in `error.details`. */
export interface ValidationDetails {
  formErrors: string[];
  fieldErrors: Record<string, string[] | undefined>;
}
