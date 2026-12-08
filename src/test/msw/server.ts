/**
 * MSW server（Node 侧，Vitest 用）。handlers 按域拆分，默认给最小健康集。
 */
import { setupServer } from "msw/node"
import { handlers } from "./handlers"

export const server = setupServer(...handlers)
