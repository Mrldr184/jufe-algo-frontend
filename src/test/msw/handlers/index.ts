/** MSW 默认 handlers：按域拆分，单测可用 server.use(...) 覆盖失败路径。 */
import { teamHandlers } from "../teamHandlers"
import { adminHandlers } from "./http-admin"
import { authUsersHandlers } from "./http-auth-users"
import { ojHandlers } from "./http-oj"
import { rankContestsHandlers } from "./http-rank-contests"
import { tasksHandlers } from "./http-tasks"

export * from "../builders"
export * from "./common"
export * from "./users"
export * from "./classes"
export * from "./roster"
export * from "./oj"
export * from "./stats"
export * from "./rankings"
export * from "./contests"
export * from "./tasks"
export * from "./teams"
export * from "./culture"
export * from "./content"
export * from "./exports"
export * from "./system"
export * from "./submissions"

export const handlers = [
  ...authUsersHandlers,
  ...adminHandlers,
  ...ojHandlers,
  ...rankContestsHandlers,
  ...tasksHandlers,
  ...teamHandlers,
]
