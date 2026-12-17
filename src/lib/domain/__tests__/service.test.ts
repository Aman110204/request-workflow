import { beforeEach, describe, expect, it } from "vitest";
import type { Action, Actor, Status } from "@/types";
import { resetStore, store } from "@/lib/store";
import { DomainError } from "../errors";
import { createRequest, getRequest, listRequests, transitionRequest } from "../service";
import { TRANSITIONS, validateTransition } from "../transitions";

const c1: Actor = { id: "creator-1", role: "Creator" };
const c2: Actor = { id: "creator-2", role: "Creator" };
const r1: Actor = { id: "reviewer-1", role: "Reviewer" };
const input = { title: "Laptop", description: "Need a new one" };

/** Creates a request owned by c1 and walks it to the given status. */
function makeAt(status: Status): string {
  const { id } = createRequest(c1, input);
  const path: Record<Status, [Actor, Action][]> = {
    Draft: [],
    Submitted: [[c1, "submit"]],
    Approved: [[c1, "submit"], [r1, "approve"]],
    Rejected: [[c1, "submit"], [r1, "reject"]],
    Cancelled: [[c1, "cancel"]],
  };
  path[status].forEach(([a, act]) => transitionRequest(a, id, act));
  return id;
}

function code(fn: () => unknown): string | undefined {
  try { fn(); } catch (e) { return e instanceof DomainError ? e.code : "OTHER"; }
  return undefined;
}

beforeEach(() => resetStore());

describe("createRequest", () => {
  it("creates a Draft owned by the actor", () => {
    const r = createRequest(c1, input);
    expect(r).toMatchObject({ ...input, status: "Draft", createdBy: "creator-1" });
    expect(r.id).toBeTruthy();
    expect(r.createdAt).toBe(r.updatedAt);
  });
  it("forbids Reviewer", () => {
    expect(code(() => createRequest(r1, input))).toBe("FORBIDDEN");
  });
  it("returns copies, not store references", () => {
    const r = createRequest(c1, input);
    r.status = "Approved";
    expect(store.get(r.id)?.status).toBe("Draft");
    expect(getRequest(c1, r.id).status).toBe("Draft");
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
  it.each(cases)("%s --%s--> %s", (from, action, actor, to) => {
    const id = makeAt(from);
    expect(transitionRequest(actor, id, action).status).toBe(to);
    expect(getRequest(actor, id).status).toBe(to);
  });
  it("updates updatedAt", async () => {
    const id = makeAt("Draft");
    const before = getRequest(c1, id).updatedAt;
    await new Promise((r) => setTimeout(r, 5));
    expect(transitionRequest(c1, id, "submit").updatedAt).not.toBe(before);
  });
});

describe("invalid transitions", () => {
  it("approve a Draft (Reviewer can't see it -> 404)", () => {
    expect(code(() => transitionRequest(r1, makeAt("Draft"), "approve"))).toBe("NOT_FOUND");
  });
  it("submit twice", () => {
    const id = makeAt("Submitted");
    expect(() => transitionRequest(c1, id, "submit")).toThrow("Cannot submit a request that is Submitted");
    expect(code(() => transitionRequest(c1, id, "submit"))).toBe("INVALID_TRANSITION");
  });
  it("cancel Approved", () => {
    const id = makeAt("Approved");
    expect(() => transitionRequest(c1, id, "cancel")).toThrow("Cannot cancel a request that is Approved");
  });
  it("cancel Rejected", () => {
    expect(code(() => transitionRequest(c1, makeAt("Rejected"), "cancel"))).toBe("INVALID_TRANSITION");
  });
  const terminal: Status[] = ["Approved", "Rejected", "Cancelled"];
  const actions: Action[] = ["submit", "approve", "reject", "cancel"];
  describe.each(terminal)("terminal %s", (status) => {
    it.each(actions)("%s is rejected", (action) => {
      const id = makeAt(status);
      const actor = TRANSITIONS[action].roles.includes("Creator") ? c1 : r1;
      // Cancelled is non-Draft, so Reviewers can still see it; role passes, status fails.
      expect(code(() => transitionRequest(actor, id, action))).toBe("INVALID_TRANSITION");
    });
  });
  it("approve a Draft via validateTransition directly", () => {
    expect(() => validateTransition("Draft", "approve", r1)).toThrow("Cannot approve a request that is Draft");
  });
});

describe("wrong role", () => {
  it("Creator approves -> FORBIDDEN", () => {
    expect(code(() => transitionRequest(c1, makeAt("Submitted"), "approve"))).toBe("FORBIDDEN");
  });
  it("Creator rejects -> FORBIDDEN", () => {
    expect(code(() => transitionRequest(c1, makeAt("Submitted"), "reject"))).toBe("FORBIDDEN");
  });
  it("Reviewer cancels a visible request -> FORBIDDEN", () => {
    expect(code(() => transitionRequest(r1, makeAt("Submitted"), "cancel"))).toBe("FORBIDDEN");
  });
  it("Reviewer submits a visible request -> FORBIDDEN (role before transition)", () => {
    expect(code(() => transitionRequest(r1, makeAt("Submitted"), "submit"))).toBe("FORBIDDEN");
  });
  it("Reviewer cancels/submits a Draft -> NOT_FOUND (visibility first)", () => {
    const id = makeAt("Draft");
    expect(code(() => transitionRequest(r1, id, "cancel"))).toBe("NOT_FOUND");
    expect(code(() => transitionRequest(r1, id, "submit"))).toBe("NOT_FOUND");
  });
});

describe("ownership and visibility", () => {
  it("Creator can't see or act on another's request (404)", () => {
    const id = makeAt("Draft");
    expect(code(() => getRequest(c2, id))).toBe("NOT_FOUND");
    expect(code(() => transitionRequest(c2, id, "submit"))).toBe("NOT_FOUND");
  });
  it("unknown id -> NOT_FOUND", () => {
    expect(code(() => getRequest(c1, "nope"))).toBe("NOT_FOUND");
    expect(code(() => transitionRequest(r1, "nope", "approve"))).toBe("NOT_FOUND");
  });
  it("Reviewer can't see Draft but sees Submitted", () => {
    const d = makeAt("Draft");
    const s = makeAt("Submitted");
    expect(code(() => getRequest(r1, d))).toBe("NOT_FOUND");
    expect(getRequest(r1, s).id).toBe(s);
  });
  it("Creator's role check precedes ownership: c2 approving c1's request is FORBIDDEN only if visible", () => {
    // c2 can't see c1's request at all, so ownership (403) is unreachable via visibility;
    // it stays as defense in depth.
    expect(code(() => transitionRequest(c2, makeAt("Submitted"), "cancel"))).toBe("NOT_FOUND");
  });
});

describe("listRequests", () => {
  it("scopes by visibility", () => {
    const d1 = makeAt("Draft");
    const s1 = makeAt("Submitted");
    const other = createRequest(c2, input).id;
    expect(listRequests(c1).map((r) => r.id).sort()).toEqual([d1, s1].sort());
    expect(listRequests(c2).map((r) => r.id)).toEqual([other]);
    expect(listRequests(r1).map((r) => r.id)).toEqual([s1]);
  });
  it("filters by status", () => {
    makeAt("Draft");
    const s = makeAt("Submitted");
    makeAt("Approved");
    expect(listRequests(c1, { status: "Submitted" }).map((r) => r.id)).toEqual([s]);
    expect(listRequests(r1, { status: "Draft" })).toEqual([]);
    expect(listRequests(r1, { status: "Approved" })).toHaveLength(1);
  });
  it("returns copies", () => {
    const id = makeAt("Draft");
    const [first] = listRequests(c1);
    if (first) first.title = "hacked";
    expect(getRequest(c1, id).title).toBe(input.title);
  });
});
