import type { Action, Actor, CreateRequestInput, RequestItem, Status } from "@/types";
import { store } from "@/lib/store";
import { DomainError } from "./errors";
import { assertRoleAllowed, validateTransition } from "./transitions";

const copy = (item: RequestItem): RequestItem => ({
  ...item,
  history: item.history.map((entry) => ({ ...entry })),
});

function isVisibleTo(actor: Actor, item: RequestItem): boolean {
  return actor.role === "Creator" ? item.createdBy === actor.id : item.status !== "Draft";
}

/** Steps 1-2 of the contract: exists, then visible (else 404). */
function findVisible(actor: Actor, id: string): RequestItem {
  const item = store.get(id);
  if (!item || !isVisibleTo(actor, item)) {
    throw new DomainError("NOT_FOUND", "Request not found");
  }
  return item;
}

export function createRequest(actor: Actor, input: CreateRequestInput): RequestItem {
  if (actor.role !== "Creator") {
    throw new DomainError("FORBIDDEN", "Only a Creator can create requests");
  }
  const now = new Date().toISOString();
  const item: RequestItem = {
    id: crypto.randomUUID(),
    title: input.title,
    description: input.description,
    status: "Draft",
    createdBy: actor.id,
    createdAt: now,
    updatedAt: now,
    history: [{ action: "create", from: null, to: "Draft", by: actor.id, role: actor.role, at: now }],
  };
  store.set(item.id, item);
  return copy(item);
}

export function listRequests(actor: Actor, filter?: { status?: Status }): RequestItem[] {
  return [...store.values()]
    .filter((item) => isVisibleTo(actor, item))
    .filter((item) => !filter?.status || item.status === filter.status)
    .map(copy);
}

export function getRequest(actor: Actor, id: string): RequestItem {
  return copy(findVisible(actor, id));
}

export function transitionRequest(actor: Actor, id: string, action: Action): RequestItem {
  const item = findVisible(actor, id);
  assertRoleAllowed(action, actor);
  if (actor.role === "Creator" && item.createdBy !== actor.id) {
    throw new DomainError("FORBIDDEN", "You can only act on your own requests");
  }
  const from = item.status;
  const to = validateTransition(from, action, actor);
  const at = new Date().toISOString();
  item.status = to;
  item.updatedAt = at;
  item.history.push({ action, from, to, by: actor.id, role: actor.role, at });
  return copy(item);
}
