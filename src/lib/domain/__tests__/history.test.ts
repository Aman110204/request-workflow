import { beforeEach, describe, expect, it } from "vitest";
import type { Actor } from "@/types";
import { resetStore } from "@/lib/store";
import { createRequest, getRequest, listRequests, transitionRequest } from "../service";

const c1: Actor = { id: "creator-1", role: "Creator" };
const r1: Actor = { id: "reviewer-1", role: "Reviewer" };
const input = { title: "Laptop", description: "Need a new one" };

beforeEach(() => resetStore());

describe("activity history", () => {
  it("starts with a single create entry", () => {
    const item = createRequest(c1, input);
    expect(item.history).toHaveLength(1);
    expect(item.history[0]).toMatchObject({ action: "create", from: null, to: "Draft", by: "creator-1", role: "Creator" });
  });

  it("appends one entry per successful transition, oldest first", () => {
    const { id } = createRequest(c1, input);
    transitionRequest(c1, id, "submit");
    const item = transitionRequest(r1, id, "approve");
    expect(item.history.map((h) => [h.action, h.from, h.to, h.by])).toEqual([
      ["create", null, "Draft", "creator-1"],
      ["submit", "Draft", "Submitted", "creator-1"],
      ["approve", "Submitted", "Approved", "reviewer-1"],
    ]);
  });

  it("does not record rejected attempts", () => {
    const { id } = createRequest(c1, input);
    expect(() => transitionRequest(r1, id, "approve")).toThrow();
    expect(() => transitionRequest(c1, id, "approve")).toThrow();
    expect(getRequest(c1, id).history).toHaveLength(1);
  });

  it("returns copies so callers cannot rewrite history", () => {
    const { id } = createRequest(c1, input);
    const first = getRequest(c1, id);
    first.history.push({ action: "cancel", from: "Draft", to: "Cancelled", by: "x", role: "Creator", at: "" });
    first.history[0]!.by = "hacker";
    const again = listRequests(c1)[0]!;
    expect(again.history).toHaveLength(1);
    expect(again.history[0]!.by).toBe("creator-1");
  });
});
