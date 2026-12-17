import { MemoryStore } from "./memory";
import { createPool, PostgresStore } from "./postgres";
import type { RequestStore } from "./types";

export type { ListFilter, RequestStore } from "./types";

const globalForStore = globalThis as typeof globalThis & { __requestStore?: RequestStore };

/**
 * Postgres when DATABASE_URL is set, otherwise an in-memory store.
 * Created lazily and kept on globalThis so dev hot-reload does not lose data or leak pools.
 */
export function getStore(): RequestStore {
  globalForStore.__requestStore ??= process.env.DATABASE_URL
    ? new PostgresStore(createPool(process.env.DATABASE_URL))
    : new MemoryStore();
  return globalForStore.__requestStore;
}

/** Tests only. Refuses to run in production. */
export async function resetStore(): Promise<void> {
  if (process.env.NODE_ENV === "production") throw new Error("resetStore is for tests only");
  await getStore().reset();
}
