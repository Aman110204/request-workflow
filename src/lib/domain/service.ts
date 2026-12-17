import type { Action, Actor, CreateRequestInput, HistoryEntry, RequestItem, Stats, Status } from "@/types";
import { getStore, type ListFilter } from "@/lib/store";
import { DomainError } from "./errors";
import { buildStats } from "./stats";
import { assertRoleAllowed, validateTransition } from "./transitions";

function isVisibleTo(actor: Actor, item: RequestItem): boolean {
  return actor.role === "Creator" ? item.createdBy === actor.id : item.status !== "Draft";
}

/** Steps 1-2 of the contract: exists, then visible (else 404). */
async function findVisible(actor: Actor, id: string): Promise<RequestItem> {
  const item = await getStore().findById(id);
  if (!item || !isVisibleTo(actor, item)) {
    throw new DomainError("NOT_FOUND", "Request not found");
  }
  return item;
}

export async function createRequest(actor: Actor, input: CreateRequestInput): Promise<RequestItem> {
  if (actor.role !== "Creator") {
    throw new DomainError("FORBIDDEN", "Only a Creator can create requests");
  }
  const now = new Date().toISOString();
  return getStore().insert({
    id: crypto.randomUUID(),
    title: input.title,
    description: input.description,
    category: input.category ?? "Other",
    priority: input.priority ?? "Medium",
    status: "Draft",
    createdBy: actor.id,
    createdAt: now,
    updatedAt: now,
    history: [{ action: "create", from: null, to: "Draft", by: actor.id, role: actor.role, at: now }],
  });
}

export async function listRequests(actor: Actor, filter?: { status?: Status }): Promise<RequestItem[]> {
  const scope: ListFilter = actor.role === "Creator" ? { createdBy: actor.id } : { notStatus: "Draft" };
  return getStore().list({ ...scope, status: filter?.status });
}

export async function getRequest(actor: Actor, id: string): Promise<RequestItem> {
  return findVisible(actor, id);
}

export async function transitionRequest(actor: Actor, id: string, action: Action): Promise<RequestItem> {
  const item = await findVisible(actor, id);
  assertRoleAllowed(action, actor);
  if (actor.role === "Creator" && item.createdBy !== actor.id) {
    throw new DomainError("FORBIDDEN", "You can only act on your own requests");
  }
  const from = item.status;
  const to = validateTransition(from, action, actor);
  const entry: HistoryEntry = { action, from, to, by: actor.id, role: actor.role, at: new Date().toISOString() };

  const updated = await getStore().applyTransition(id, from, to, entry);
  if (updated) return updated;

  // Someone else changed it between our read and our write. Report what it is now.
  const current = await getStore().findById(id);
  if (!current) throw new DomainError("NOT_FOUND", "Request not found");
  throw new DomainError("INVALID_TRANSITION", `Cannot ${action} a request that is ${current.status}`);
}

export async function getStats(actor: Actor): Promise<Stats> {
  return buildStats(await listRequests(actor));
}
