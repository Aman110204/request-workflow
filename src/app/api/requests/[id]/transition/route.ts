import { transitionRequest } from "@/lib/domain/service";
import { getActor } from "@/lib/http/auth";
import { handle, ok, readJson } from "@/lib/http/respond";
import { transitionSchema } from "@/lib/validation/schemas";

type Context = { params: Promise<{ id: string }> };

export function POST(req: Request, { params }: Context): Promise<Response> {
  return handle(async () => {
    const actor = getActor(req);
    const { action } = transitionSchema.parse(await readJson(req));
    const { id } = await params;
    return ok(await transitionRequest(actor, id, action));
  });
}
