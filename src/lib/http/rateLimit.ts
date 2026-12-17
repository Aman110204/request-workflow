import { DomainError } from "@/lib/domain/errors";

const globalForLimit = globalThis as typeof globalThis & { __rateLimit?: Map<string, number[]> };

/**
 * Small sliding-window limiter to protect the LLM quota. It is per server instance, which is
 * enough to stop accidental loops on a demo; use a shared store (Redis, Upstash) at larger scale.
 */
export function rateLimit(key: string, limit = 10, windowMs = 60_000, now = Date.now()): void {
  const hitsByKey: Map<string, number[]> = (globalForLimit.__rateLimit ??= new Map<string, number[]>());
  if (hitsByKey.size > 1000) hitsByKey.clear();
  const hits = (hitsByKey.get(key) ?? []).filter((t: number) => now - t < windowMs);
  if (hits.length >= limit) {
    throw new DomainError("RATE_LIMITED", "Too many extraction requests. Try again in a minute.");
  }
  hits.push(now);
  hitsByKey.set(key, hits);
}

export function clearRateLimits(): void {
  globalForLimit.__rateLimit?.clear();
}
