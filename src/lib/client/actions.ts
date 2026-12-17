import type { Action, Role, Status } from "./types";

/**
 * UI-only copy of the transition table in CONTRACT.md, used to decide which
 * buttons to show. It is a convenience, never a security boundary: the backend
 * re-checks every action.
 */
const RULES: Record<Action, { from: readonly Status[]; role: Role }> = {
  submit: { from: ["Draft"], role: "Creator" },
  approve: { from: ["Submitted"], role: "Reviewer" },
  reject: { from: ["Submitted"], role: "Reviewer" },
  cancel: { from: ["Draft", "Submitted"], role: "Creator" },
};

const ORDER: readonly Action[] = ["submit", "approve", "reject", "cancel"];

export function availableActions(role: Role, status: Status): Action[] {
  return ORDER.filter((action) => RULES[action].role === role && RULES[action].from.includes(status));
}

export const ACTION_LABELS: Record<Action, string> = {
  submit: "Submit",
  approve: "Approve",
  reject: "Reject",
  cancel: "Cancel",
};
