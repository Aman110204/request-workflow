import type { Action, Actor, Role, Status } from "@/types";
import { DomainError } from "./errors";

export interface TransitionRule {
  from: readonly Status[];
  to: Status;
  roles: readonly Role[];
}

/** Single source of truth for the workflow. No status logic lives elsewhere. */
export const TRANSITIONS: Readonly<Record<Action, TransitionRule>> = {
  submit: { from: ["Draft"], to: "Submitted", roles: ["Creator"] },
  approve: { from: ["Submitted"], to: "Approved", roles: ["Reviewer"] },
  reject: { from: ["Submitted"], to: "Rejected", roles: ["Reviewer"] },
  cancel: { from: ["Draft", "Submitted"], to: "Cancelled", roles: ["Creator"] },
};

export function assertRoleAllowed(action: Action, actor: Actor): void {
  if (!TRANSITIONS[action].roles.includes(actor.role)) {
    throw new DomainError("FORBIDDEN", `Role ${actor.role} cannot ${action}`);
  }
}

/** Checks role, then status. Returns the target status. */
export function validateTransition(current: Status, action: Action, actor: Actor): Status {
  assertRoleAllowed(action, actor);
  const rule = TRANSITIONS[action];
  if (!rule.from.includes(current)) {
    throw new DomainError("INVALID_TRANSITION", `Cannot ${action} a request that is ${current}`);
  }
  return rule.to;
}
