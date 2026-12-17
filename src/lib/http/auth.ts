import { DomainError } from "@/lib/domain/errors";
import type { Actor } from "@/types";

export function getActor(req: Request): Actor {
  const id = req.headers.get("x-user-id")?.trim();
  const role = req.headers.get("x-user-role");

  if (!id || (role !== "Creator" && role !== "Reviewer")) {
    throw new DomainError("UNAUTHENTICATED", "Missing or invalid authentication headers");
  }
  return { id, role };
}
