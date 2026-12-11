import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  base: "./",
  test: { exclude: [...configDefaults.exclude, ".claude/**"], testTimeout: 15000, hookTimeout: 15000, fileParallelism: false },
});
