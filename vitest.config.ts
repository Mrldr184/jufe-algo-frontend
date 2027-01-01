/**
 * Vitest 配置：happy-dom 环境 + 全局 setup（MSW server + 组件挂载清理）。
 * 单测不连后端：HTTP 一律由 MSW 拦截（见 src/test/msw/）。
 * include 同时覆盖 web 应用测试与 packages/userscript 插件测试。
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
    // 并发跑全量时组件挂载 + 首次模块懒加载会受 CPU 竞争影响，阈值放宽但不能掩盖死锁/挂起。
    testTimeout: 15_000,
    restoreMocks: true,
    clearMocks: true,
  },
})
