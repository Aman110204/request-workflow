import { beforeEach, describe, expect, it } from "vitest";
import type { Action, Actor, Status } from "@/types";
import { getStore, resetStore } from "@/lib/store";
import { DomainError } from "../errors";
import { createRequest, getRequest, listRequests, transitionRequest } from "../service";
import { TRANSITIONS, validateTransition } from "../transitions";

const c1: Actor = { id: "creator-1", role: "Creator" };
const c2: Actor = { id: "creator-2", role: "Creator" };
const r1: Actor = { id: "reviewer-1", role: "Reviewer" };
const input = { title: "Laptop", description: "Need a new one" };

/** Creates a request owned by c1 and walks it to the given status. */
async function makeAt(status: Status): Promise<string> {
  const { id } = await createRequest(c1, input);
  const path: Record<Status, [Actor, Action][]> = {
    Draft: [],
    Submitted: [[c1, "submit"]],
    Approved: [[c1, "submit"], [r1, "approve"]],
    Rejected: [[c1, "submit"], [r1, "reject"]],
    Cancelled: [[c1, "cancel"]],
  };
  for (const [actor, action] of path[status]) await transitionRequest(actor, id, action);
  return id;
}

async function code(fn: () => Promise<unknown>): Promise<string | undefined> {
  try {
    await fn();
  } catch (e) {
    return e instanceof DomainError ? e.code : "OTHER";
  }
  return undefined;
}

beforeEach(() => resetStore());

describe("createRequest", () => {
  it("creates a Draft owned by the actor with default category and priority", async () => {
    const r = await createRequest(c1, input);
    expect(r).toMatchObject({ ...input, status: "Draft", createdBy: "creator-1", category: "Other", priority: "Medium" });
    expect(r.id).toBeTruthy();
    expect(r.createdAt).toBe(r.updatedAt);
  });
  it("keeps an explicit category and priority", async () => {
    const r = await createRequest(c1, { ...input, category: "Hardware", priority: "High" });
    expect(r).toMatchObject({ category: "Hardware", priority: "High" });
    expect((await getRequest(c1, r.id)).category).toBe("Hardware");
  });
  it("forbids Reviewer", async () => {
    expect(await code(() => createRequest(r1, input))).toBe("FORBIDDEN");
  });
  it("returns copies, not store references", async () => {
    const r = await createRequest(c1, input);
    r.status = "Approved";
    expect((await getStore().findById(r.id))?.status).toBe("Draft");
    expect((await getRequest(c1, r.id)).status).toBe("Draft");
  });
});

describe("valid transitions", () => {
  const cases: [Status, Action, Actor, Status][] = [
    ["Draft", "submit", c1, "Submitted"],
    ["Submitted", "approve", r1, "Approved"],
    ["Submitted", "reject", r1, "Rejected"],
    ["Draft", "cancel", c1, "Cancelled"],
    ["Submitted", "cancel", c1, "Cancelled"],
  ];
  it.each(cases)("%s --%s--> %s", async (from, action, actor, to) => {
    const id = await makeAt(from);
    expect((await transitionRequest(actor, id, action)).status).toBe(to);
    expect((await getRequest(actor, id)).status).toBe(to);
  });
  it("updates updatedAt", async () => {
    const id = await makeAt("Draft");
    const before = (await getRequest(c1, id)).updatedAt;
    await new Promise((r) => setTimeout(r, 5));
    expect((await transitionRequest(c1, id, "submit")).updatedAt).not.toBe(before);
  });
});

describe("invalid transitions", () => {
  it("approve a Draft (Reviewer can't see it -> 404)", async () => {
    expect(await code(async () => transitionRequest(r1, await makeAt("Draft"), "approve"))).toBe("NOT_FOUND");
  });
  it("submit twice", async () => {
    const id = await makeAt("Submitted");
    await expect(transitionRequest(c1, id, "submit")).rejects.toThrow("Cannot submit a request that is Submitted");
    expect(await code(() => transitionRequest(c1, id, "submit"))).toBe("INVALID_TRANSITION");
  });
  it("cancel Approved", async () => {
    const id = await makeAt("Approved");
    await expect(transitionRequest(c1, id, "cancel")).rejects.toThrow("Cannot cancel a request that is Approved");
  });
  it("cancel Rejected", async () => {
    expect(await code(async () => transitionRequest(c1, await makeAt("Rejected"), "cancel"))).toBe("INVALID_TRANSITION");
  });
  const terminal: Status[] = ["Approved", "Rejected", "Cancelled"];
  const actions: Action[] = ["submit", "approve", "reject", "cancel"];
  describe.each(terminal)("terminal %s", (status) => {
    it.each(actions)("%s is rejected", async (action) => {
      const id = await makeAt(status);
      const actor = TRANSITIONS[action].roles.includes("Creator") ? c1 : r1;
      // Cancelled is non-Draft, so Reviewers can still see it; role passes, status fails.
      expect(await code(() => transitionRequest(actor, id, action))).toBe("INVALID_TRANSITION");
    });
  });
  it("approve a Draft via validateTransition directly", () => {
    expect(() => validateTransition("Draft", "approve", r1)).toThrow("Cannot approve a request that is Draft");
  });
});

describe("wrong role", () => {
  it("Creator approves -> FORBIDDEN", async () => {
    expect(await code(async () => transitionRequest(c1, await makeAt("Submitted"), "approve"))).toBe("FORBIDDEN");
  });
  it("Creator rejects -> FORBIDDEN", async () => {
    expect(await code(async () => transitionRequest(c1, await makeAt("Submitted"), "reject"))).toBe("FORBIDDEN");
  });
  it("Reviewer cancels a visible request -> FORBIDDEN", async () => {
    expect(await code(async () => transitionRequest(r1, await makeAt("Submitted"), "cancel"))).toBe("FORBIDDEN");
  });
  it("Reviewer submits a visible request -> FORBIDDEN (role before transition)", async () => {
    expect(await code(async () => transitionRequest(r1, await makeAt("Submitted"), "submit"))).toBe("FORBIDDEN");
  });
  it("Reviewer cancels/submits a Draft -> NOT_FOUND (visibility first)", async () => {
    const id = await makeAt("Draft");
    expect(await code(() => transitionRequest(r1, id, "cancel"))).toBe("NOT_FOUND");
    expect(await code(() => transitionRequest(r1, id, "submit"))).toBe("NOT_FOUND");
  });
});

describe("ownership and visibility", () => {
  it("Creator can't see or act on another's request (404)", async () => {
    const id = await makeAt("Draft");
    expect(await code(() => getRequest(c2, id))).toBe("NOT_FOUND");
    expect(await code(() => transitionRequest(c2, id, "submit"))).toBe("NOT_FOUND");
  });
  it("unknown id -> NOT_FOUND (including ids that are not UUIDs)", async () => {
    expect(await code(() => getRequest(c1, "nope"))).toBe("NOT_FOUND");
    expect(await code(() => transitionRequest(r1, "nope", "approve"))).toBe("NOT_FOUND");
    expect(await code(() => getRequest(c1, crypto.randomUUID()))).toBe("NOT_FOUND");
  });
  it("Reviewer can't see Draft but sees Submitted", async () => {
    const d = await makeAt("Draft");
    const s = await makeAt("Submitted");
    expect(await code(() => getRequest(r1, d))).toBe("NOT_FOUND");
    expect((await getRequest(r1, s)).id).toBe(s);
  });
  it("another creator's Submitted request stays hidden (404, defense in depth)", async () => {
    expect(await code(async () => transitionRequest(c2, await makeAt("Submitted"), "cancel"))).toBe("NOT_FOUND");
  });
});

describe("listRequests", () => {
  it("scopes by visibility, oldest first", async () => {
    const d1 = await makeAt("Draft");
    const s1 = await makeAt("Submitted");
    const other = (await createRequest(c2, input)).id;
    expect((await listRequests(c1)).map((r) => r.id)).toEqual([d1, s1]);
    expect((await listRequests(c2)).map((r) => r.id)).toEqual([other]);
    expect((await listRequests(r1)).map((r) => r.id)).toEqual([s1]);
  });
  it("filters by status", async () => {
    await makeAt("Draft");
    const s = await makeAt("Submitted");
    await makeAt("Approved");
    expect((await listRequests(c1, { status: "Submitted" })).map((r) => r.id)).toEqual([s]);
    expect(await listRequests(r1, { status: "Draft" })).toEqual([]);
    expect(await listRequests(r1, { status: "Approved" })).toHaveLength(1);
  });
  it("returns copies", async () => {
    const id = await makeAt("Draft");
    const [first] = await listRequests(c1);
    if (first) first.title = "hacked";
    expect((await getRequest(c1, id).then((r) => r.title))).toBe(input.title);
  });
});

describe("concurrent actions on the same request", () => {
  it("exactly one of approve and reject wins; the other gets a clear 409", async () => {
    const id = await makeAt("Submitted");
    const results = await Promise.allSettled([transitionRequest(r1, id, "approve"), transitionRequest(r1, id, "reject")]);
    const won = results.filter((r) => r.status === "fulfilled");
    const lost = results.filter((r): r is PromiseRejectedResult => r.status === "rejected");
    expect(won).toHaveLength(1);
    expect(lost).toHaveLength(1);
    expect(lost[0]?.reason).toMatchObject({ code: "INVALID_TRANSITION" });
    const final = await getRequest(r1, id);
    expect(["Approved", "Rejected"]).toContain(final.status);
    // history shows exactly one decision, never two
    expect(final.history.filter((h) => h.action === "approve" || h.action === "reject")).toHaveLength(1);
  });
});
