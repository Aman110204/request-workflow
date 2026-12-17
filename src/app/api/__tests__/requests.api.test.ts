import { beforeEach, describe, expect, it } from "vitest";
import type { RequestItem } from "@/types";
import { resetStore } from "@/lib/store";
import { GET as getOne } from "../requests/[id]/route";
import { POST as transition } from "../requests/[id]/transition/route";
import { GET as list, POST as create } from "../requests/route";

type User = "creator-1" | "creator-2" | "reviewer-1";
const ROLE: Record<User, string> = { "creator-1": "Creator", "creator-2": "Creator", "reviewer-1": "Reviewer" };

function req(path: string, opts: { method?: string; as?: User; body?: unknown; raw?: string } = {}): Request {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (opts.as) {
    headers["x-user-id"] = opts.as;
    headers["x-user-role"] = ROLE[opts.as];
  }
  const body = opts.raw ?? (opts.body === undefined ? undefined : JSON.stringify(opts.body));
  return new Request(`http://localhost${path}`, { method: opts.method ?? "GET", headers, body });
}

const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const json = async (res: Response) => (await res.json()) as { data?: unknown; error?: { code: string; message: string; details?: unknown } };

async function createDraft(as: User = "creator-1"): Promise<RequestItem> {
  const res = await create(req("/api/requests", { method: "POST", as, body: { title: "Laptop", description: "Need a new one" } }));
  return (await json(res)).data as RequestItem;
}
const act = (id: string, as: User, action: string) =>
  transition(req(`/api/requests/${id}/transition`, { method: "POST", as, body: { action } }), ctx(id));

beforeEach(() => resetStore());

describe("auth", () => {
  it("401 without identity headers", async () => {
    const res = await list(req("/api/requests"));
    expect(res.status).toBe(401);
    expect((await json(res)).error?.code).toBe("UNAUTHENTICATED");
  });

  it("401 for an unknown role", async () => {
    const bad = new Request("http://localhost/api/requests", { headers: { "x-user-id": "u", "x-user-role": "Admin" } });
    expect((await list(bad)).status).toBe(401);
  });
});

describe("POST /api/requests", () => {
  it("201 and defaults to Draft with a first history entry", async () => {
    const item = await createDraft();
    expect(item.status).toBe("Draft");
    expect(item.createdBy).toBe("creator-1");
    expect(item.history).toHaveLength(1);
  });

  it("400 with field errors for invalid input", async () => {
    const res = await create(req("/api/requests", { method: "POST", as: "creator-1", body: { title: "", description: "" } }));
    const body = await json(res);
    expect(res.status).toBe(400);
    expect(body.error?.code).toBe("VALIDATION_ERROR");
    expect(Object.keys((body.error?.details as { fieldErrors: object }).fieldErrors).sort()).toEqual(["description", "title"]);
  });

  it("400 for unknown fields and malformed JSON", async () => {
    const extra = await create(req("/api/requests", { method: "POST", as: "creator-1", body: { title: "a", description: "b", status: "Approved" } }));
    expect(extra.status).toBe(400);
    const bad = await create(req("/api/requests", { method: "POST", as: "creator-1", raw: "{nope" }));
    expect(bad.status).toBe(400);
  });

  it("403 when a Reviewer tries to create", async () => {
    const res = await create(req("/api/requests", { method: "POST", as: "reviewer-1", body: { title: "a", description: "b" } }));
    expect(res.status).toBe(403);
  });
});

describe("workflow over HTTP", () => {
  it("happy path: submit then approve", async () => {
    const { id } = await createDraft();
    expect((await act(id, "creator-1", "submit")).status).toBe(200);
    const res = await act(id, "reviewer-1", "approve");
    const item = (await json(res)).data as RequestItem;
    expect(res.status).toBe(200);
    expect(item.status).toBe("Approved");
    expect(item.history.map((h) => h.to)).toEqual(["Draft", "Submitted", "Approved"]);
  });

  it("409 INVALID_TRANSITION with a clear message", async () => {
    const { id } = await createDraft();
    await act(id, "creator-1", "submit");
    await act(id, "reviewer-1", "approve");
    const cancel = await act(id, "creator-1", "cancel");
    const body = await json(cancel);
    expect(cancel.status).toBe(409);
    expect(body.error?.code).toBe("INVALID_TRANSITION");
    expect(body.error?.message).toBe("Cannot cancel a request that is Approved");
  });

  it("404 when a Reviewer targets a Draft (hidden from them)", async () => {
    const { id } = await createDraft();
    expect((await act(id, "reviewer-1", "approve")).status).toBe(404);
  });

  it("403 when the role may not perform the action", async () => {
    const { id } = await createDraft();
    await act(id, "creator-1", "submit");
    expect((await act(id, "creator-1", "approve")).status).toBe(403);
    expect((await act(id, "reviewer-1", "cancel")).status).toBe(403);
  });

  it("404 for another creator's request and for unknown ids", async () => {
    const { id } = await createDraft();
    expect((await act(id, "creator-2", "submit")).status).toBe(404);
    expect((await getOne(req("/api/requests/nope", { as: "creator-1" }), ctx("nope"))).status).toBe(404);
  });

  it("400 for an unknown action", async () => {
    const { id } = await createDraft();
    expect((await act(id, "creator-1", "fly")).status).toBe(400);
  });

  it("a failed attempt leaves the request unchanged", async () => {
    const { id } = await createDraft();
    await act(id, "creator-1", "approve");
    const res = await getOne(req(`/api/requests/${id}`, { as: "creator-1" }), ctx(id));
    const item = (await json(res)).data as RequestItem;
    expect(item.status).toBe("Draft");
    expect(item.history).toHaveLength(1);
  });
});

describe("GET /api/requests", () => {
  it("scopes by role and filters by status", async () => {
    const a = await createDraft("creator-1");
    await createDraft("creator-2");
    await act(a.id, "creator-1", "submit");

    const own = (await json(await list(req("/api/requests", { as: "creator-1" })))).data as RequestItem[];
    expect(own).toHaveLength(1);

    const reviewer = (await json(await list(req("/api/requests", { as: "reviewer-1" })))).data as RequestItem[];
    expect(reviewer.map((r) => r.status)).toEqual(["Submitted"]);

    const none = (await json(await list(req("/api/requests?status=Approved", { as: "reviewer-1" })))).data as RequestItem[];
    expect(none).toEqual([]);
  });

  it("400 for an invalid status filter", async () => {
    expect((await list(req("/api/requests?status=Bogus", { as: "creator-1" }))).status).toBe(400);
  });
});
