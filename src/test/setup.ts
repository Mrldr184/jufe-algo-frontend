/**
 * 测试全局 setup：
 * - 测试组合根：与 src/main.ts 一致，给会话 store 装入 features/auth 的真实传输（HTTP 由 MSW 拦截）；
 *   只锁 store 语义的用例可在自己的 beforeEach 里换成内存假实现
 * - 启动 MSW server（每个用例默认拦截未显式 mock 的请求并报错，避免真实网络）
 * - 每个用例后清理 DOM / 恢复 mocks
 * - 提供 __GIT_HASH__ / __GIT_DATE__ 的 define 兜底（vite define 在 vitest 下同样生效，这里保守再挂一次）
 */
import { afterAll, afterEach, beforeAll } from "vitest"
import { installAuthApi } from "@/shared/stores/auth"
import { sessionApi } from "@/features/auth/api"
import { server } from "./msw/server"

beforeAll(() => {
  installAuthApi(sessionApi)
  server.listen({ onUnhandledRequest: "error" })
})

afterEach(() => {
  server.resetHandlers()
  // 清掉每个用例挂载的 DOM，避免互相污染
  document.body.innerHTML = ""
})

afterAll(() => {
  server.close()
})
