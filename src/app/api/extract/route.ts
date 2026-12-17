import { DomainError } from "@/lib/domain/errors";
import { getActor } from "@/lib/http/auth";
import { rateLimit } from "@/lib/http/rateLimit";
import { handle, ok, readJson } from "@/lib/http/respond";
import { extractRequestDraft, isLlmConfigured } from "@/lib/llm/extract";
import { extractSchema } from "@/lib/validation/schemas";

export const maxDuration = 30;

/** Tells the UI whether the AI box should be shown. */
export function GET(req: Request): Promise<Response> {
  return handle(async () => {
    getActor(req);
    return ok({ enabled: isLlmConfigured() });
  });
}

/** Free text in, validated draft out. Nothing is saved here. */
export function POST(req: Request): Promise<Response> {
  return handle(async () => {
    const actor = getActor(req);
    if (actor.role !== "Creator") throw new DomainError("FORBIDDEN", "Only a Creator can draft requests");
    if (!isLlmConfigured()) throw new DomainError("LLM_UNAVAILABLE", "AI extraction is not configured on this server.");
    const { text } = extractSchema.parse(await readJson(req));
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
    rateLimit(`extract:${actor.id}:${ip}`);
    return ok(await extractRequestDraft(text));
  });
}
