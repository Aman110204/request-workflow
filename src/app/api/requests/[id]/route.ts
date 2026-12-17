import { getRequest } from "@/lib/domain/service";
import { getActor } from "@/lib/http/auth";
import { handle, ok } from "@/lib/http/respond";

type Context = { params: Promise<{ id: string }> };

export function GET(req: Request, { params }: Context): Promise<Response> {
  return handle(async () => {
    const actor = getActor(req);
    const { id } = await params;
    return ok(await getRequest(actor, id));
  });
}
