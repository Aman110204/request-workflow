import { describe, expect, it } from "vitest";
import type { RequestItem } from "@/types";
import { buildStats } from "../stats";

function item(over: Partial<RequestItem> & { id: string }): RequestItem {
  return {
    title: "T",
    description: "D",
    category: "Other",
    priority: "Medium",
    status: "Draft",
    createdBy: "creator-1",
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
    history: [{ action: "create", from: null, to: "Draft", by: "creator-1", role: "Creator", at: "2026-12-01T00:00:00.000Z" }],
    ...over,
  };
}

describe("buildStats", () => {
  it("returns zeros for every bucket when empty", () => {
    const s = buildStats([]);
    expect(s.total).toBe(0);
    expect(Object.values(s.byStatus)).toEqual([0, 0, 0, 0, 0]);
    expect(Object.keys(s.byCategory)).toHaveLength(6);
    expect(Object.keys(s.byPriority)).toHaveLength(3);
    expect(s.recent).toEqual([]);
  });

  it("limits and orders recent activity newest first", () => {
    const items = Array.from({ length: 12 }, (_, i) =>
      item({
        id: String(i),
        history: [{ action: "create", from: null, to: "Draft", by: "u", role: "Creator", at: `2026-12-${String(i + 1).padStart(2, "0")}T00:00:00.000Z` }],
      }),
    );
    const { recent } = buildStats(items, 5);
    expect(recent).toHaveLength(5);
    expect(recent.map((r) => r.requestId)).toEqual(["11", "10", "9", "8", "7"]);
  });
});
