import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  test: {
    // Files share one database when DATABASE_URL is set, so run them one at a time.
    fileParallelism: !process.env.DATABASE_URL,
  },
});
