import { defineConfig } from "vitest/config";

export default defineConfig({
  base: "./",
  test: { testTimeout: 15000, hookTimeout: 15000, fileParallelism: false },
});
