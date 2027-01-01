/**
 * Vitest 配置（F01）：happy-dom 环境 + 全局 setup（MSW server + 组件挂载清理）。
 * 单测不连后端：HTTP 一律由 MSW 拦截（见 src/test/msw/）。
 */
import { fileURLToPath, URL } from "node:url"
import { defineConfig } from "vitest/config"
import vue from "@vitejs/plugin-vue"

export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    environment: "happy-dom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.test.ts", "packages/userscript/tests/**/*.test.ts"],
    // 生成物/构建产物不参与
    exclude: ["node_modules", "dist", "coverage"],
    restoreMocks: true,
    clearMocks: true,
  },
})
