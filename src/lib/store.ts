import type { RequestItem } from "@/types";

const globalForStore = globalThis as typeof globalThis & {
  __requestStore?: Map<string, RequestItem>;
};

/** Survives Next dev hot-reload because it lives on globalThis. */
export const store: Map<string, RequestItem> = (globalForStore.__requestStore ??=
  new Map<string, RequestItem>());

/** Tests only. */
export function resetStore(): void {
  store.clear();
}
