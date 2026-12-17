import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RequestDraft, Stats } from "@/types";
import { clearRateLimits } from "@/lib/http/rateLimit";
import { resetStore } from "@/lib/store";
import { GET as extractGet, POST as extractPost } from "../extract/route";
import { POST as create } from "../requests/route";
import { POST as transition } from "../requests/[id]/transition/route";
import { GET as statsGet } from "../stats/route";

type User = "creator-1" | "creator-2" | "reviewer-1";
const ROLE: Record<User, string> = { "creator-1": "Creator", "creator-2": "Creator", "reviewer-1": "Reviewer" };

function req(path: string, opts: { method?: string; as?: User; body?: unknown } = {}): Request {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (opts.as) {
    headers["x-user-id"] = opts.as;
    headers["x-user-role"] = ROLE[opts.as];
  }
  return new Request(`http://localhost${path}`, {
    method: opts.method ?? "GET",
    headers,
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  });
}
const json = async (res: Response) => (await res.json()) as { data?: unknown; error?: { code: string; message: string } };
const draft: RequestDraft = { title: "Team offsite", description: "Book travel for 6 people to Goa.", category: "Travel", priority: "Low" };
const geminiOk = () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(draft) }] } }] }), { status: 200 });
const postExtract = (as: User, text = "Please book travel for 6 people to Goa next month") =>
  extractPost(req("/api/extract", { method: "POST", as, body: { text } }));

beforeEach(async () => {
  vi.stubEnv("GEMINI_API_KEY", "test-key");
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  clearRateLimits();
  await resetStore();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("/api/extract", () => {
  it("GET reports whether AI extraction is enabled", async () => {
    expect(((await json(await extractGet(req("/api/extract", { as: "creator-1" })))).data as { enabled: boolean }).enabled).toBe(true);
    vi.stubEnv("GEMINI_API_KEY", "");
    expect(((await json(await extractGet(req("/api/extract", { as: "creator-1" })))).data as { enabled: boolean }).enabled).toBe(false);
  });

  it("401 without identity", async () => {
    expect((await extractPost(req("/api/extract", { method: "POST", body: { text: "hello there" } }))).status).toBe(401);
  });

  it("403 for a Reviewer", async () => {
    vi.stubGlobal("fetch", vi.fn());
    expect((await postExtract("reviewer-1")).status).toBe(403);
  });

  it("503 when no key is configured", async () => {
    vi.stubEnv("GEMINI_API_KEY", "");
    const res = await postExtract("creator-1");
    expect(res.status).toBe(503);
    expect((await json(res)).error?.code).toBe("LLM_UNAVAILABLE");
  });

  it("400 for text that is too short or has extra fields", async () => {
    expect((await postExtract("creator-1", "hi")).status).toBe(400);
    const extra = await extractPost(req("/api/extract", { method: "POST", as: "creator-1", body: { text: "long enough text", admin: true } }));
    expect(extra.status).toBe(400);
  });

  it("200 with a validated draft, and saves nothing", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(geminiOk()));
    const res = await postExtract("creator-1");
    expect(res.status).toBe(200);
    expect((await json(res)).data).toEqual(draft);
    const { listRequests } = await import("@/lib/domain/service");
    expect(await listRequests({ id: "creator-1", role: "Creator" })).toEqual([]);
  });

  it("502 when the AI fails", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 500 })));
    const res = await postExtract("creator-1");
    expect(res.status).toBe(502);
    expect((await json(res)).error?.code).toBe("LLM_ERROR");
  });

  it("429 after 10 calls in a minute", async () => {
    vi.stubGlobal("fetch", vi.fn().mockImplementation(() => Promise.resolve(geminiOk())));
    for (let i = 0; i < 10; i += 1) expect((await postExtract("creator-1")).status).toBe(200);
    const res = await postExtract("creator-1");
    expect(res.status).toBe(429);
    expect((await json(res)).error?.code).toBe("RATE_LIMITED");
    // another user has their own budget
    expect((await postExtract("creator-2")).status).toBe(200);
  });
});

describe("/api/stats", () => {
  async function make(as: User, body: Record<string, unknown>) {
    const res = await create(req("/api/requests", { method: "POST", as, body }));
    return (await json(res)).data as { id: string };
  }
  const act = (id: string, as: User, action: string) =>
    transition(req(`/api/requests/${id}/transition`, { method: "POST", as, body: { action } }), { params: Promise.resolve({ id }) });
  const stats = async (as: User) => (await json(await statsGet(req("/api/stats", { as })))).data as Stats;

  it("401 without identity", async () => {
    expect((await statsGet(req("/api/stats"))).status).toBe(401);
  });

  it("counts by status, category and priority, scoped to what the user can see", async () => {
    const a = await make("creator-1", { title: "A", description: "a", category: "Hardware", priority: "High" });
    await make("creator-1", { title: "B", description: "b" });
    await make("creator-2", { title: "C", description: "c", category: "Travel" });
    await act(a.id, "creator-1", "submit");
    await act(a.id, "reviewer-1", "approve");

    const mine = await stats("creator-1");
    expect(mine.total).toBe(2);
    expect(mine.byStatus).toMatchObject({ Draft: 1, Approved: 1, Submitted: 0 });
    expect(mine.byCategory).toMatchObject({ Hardware: 1, Other: 1, Travel: 0 });
    expect(mine.byPriority).toMatchObject({ High: 1, Medium: 1, Low: 0 });

    const reviewer = await stats("reviewer-1");
    expect(reviewer.total).toBe(1); // Drafts are hidden from Reviewers
    expect(reviewer.byStatus.Approved).toBe(1);
  });

  it("lists recent activity newest first, limited to visible requests", async () => {
    const a = await make("creator-1", { title: "A", description: "a" });
    await act(a.id, "creator-1", "submit");
    const recent = (await stats("creator-1")).recent;
    expect(recent.map((r) => r.action)).toEqual(["submit", "create"]);
    expect(recent[0]).toMatchObject({ title: "A", to: "Submitted", by: "creator-1" });
    expect((await stats("creator-2")).recent).toEqual([]);
  });
});
