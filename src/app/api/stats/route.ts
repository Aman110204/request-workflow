import { getStats } from "@/lib/domain/service";
import { getActor } from "@/lib/http/auth";
import { handle, ok } from "@/lib/http/respond";

export function GET(req: Request): Promise<Response> {
  return handle(async () => ok(await getStats(getActor(req))));
}
