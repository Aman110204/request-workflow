import { createRequest, listRequests } from "@/lib/domain/service";
import { getActor } from "@/lib/http/auth";
import { handle, ok, readJson } from "@/lib/http/respond";
import { createRequestSchema, statusQuerySchema } from "@/lib/validation/schemas";

export function POST(req: Request): Promise<Response> {
  return handle(async () => {
    const actor = getActor(req);
    const input = createRequestSchema.parse(await readJson(req));
    return ok(await createRequest(actor, input), 201);
  });
}

export function GET(req: Request): Promise<Response> {
  return handle(async () => {
    const actor = getActor(req);
    const status = new URL(req.url).searchParams.get("status") ?? undefined;
    const filter = statusQuerySchema.parse({ status });
    return ok(await listRequests(actor, filter));
  });
}
