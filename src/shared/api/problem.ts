/**
 * RFC 9457 problem details（前端消费侧）。
 *
 * 契约来源：api/openapi/components/problem.yaml（必需 type/title/status/code/trace_id，
 * 扩展成员 detail/instance/metadata）。所有错误（handler、Session/CSRF/限流中间件、
 * Nginx error_page）都是 application/problem+json，前端只在这里解析一次。
 */

/** problem+json 的固定成员（与 components/problem.yaml 逐字对应） */
export interface Problem {
  type: string
  title: string
  status: number
  detail?: string
  instance?: string
  code: string
  trace_id: string
  metadata?: Record<string, unknown>
}

const PROBLEM_HEADER_KEYS = ["trace_id", "code", "title", "detail", "status"] as const

/** 类型守卫：任意值是否是 problem 形状（宽松：只要 code+status 即认为是） */
export const isProblem = (value: unknown): value is Problem => {
  if (value === null || typeof value !== "object") return false
  const candidate = value as Record<string, unknown>
  return typeof candidate.code === "string" && typeof candidate.status === "number"
}

/** 把任意响应体归一成 Problem；不是 problem 时给出兜底（不伪造 trace_id） */
export const toProblem = (body: unknown, fallbackStatus = 500): Problem => {
  if (isProblem(body)) return body
  const candidate = (body ?? {}) as Record<string, unknown>
  return {
    type: "about:blank",
    title: typeof candidate.title === "string" ? candidate.title : "请求失败",
    status: fallbackStatus,
    code: "INTERNAL",
    trace_id: "",
    detail: typeof candidate.detail === "string" ? candidate.detail : undefined,
  }
}

/**
 * 面向用户的中文提示：优先 detail（后端已给中文），其次按 code 映射，最后用 status 兜底。
 * 页面禁止再各自拼一套 401/403/404 文案。
 */
const CODE_MESSAGES: Record<string, string> = {
  UNAUTHENTICATED: "请先登录",
  FORBIDDEN: "没有权限执行该操作",
  NOT_FOUND: "请求的资源不存在",
  ALREADY_EXISTS: "资源已存在",
  FAILED_PRECONDITION: "当前状态不允许该操作",
  INVALID_ARGUMENT: "参数不合法",
  UNPROCESSABLE: "提交的内容无法处理",
  RATE_LIMITED: "操作太频繁，请稍后再试",
  INTERNAL: "服务内部错误，请稍后重试",
  CSRF_FAILED: "安全校验失败，请刷新页面重试",
  UPGRADE_REQUIRED: "插件版本过旧，请更新脚本",
}

const STATUS_MESSAGES: Record<number, string> = {
  400: "请求参数有误",
  401: "请先登录",
  403: "没有权限执行该操作",
  404: "请求的资源不存在",
  409: "资源状态冲突",
  413: "上传内容过大",
  422: "提交的内容无法处理",
  429: "操作太频繁，请稍后再试",
  500: "服务内部错误，请稍后重试",
  502: "服务暂时不可用",
  503: "服务暂时不可用",
  504: "服务响应超时",
}

export const problemMessage = (problem: Problem): string => {
  const detail = problem.detail?.trim()
  if (detail) return detail
  const byCode = problem.code ? CODE_MESSAGES[problem.code] : undefined
  if (byCode) return byCode
  const byStatus = STATUS_MESSAGES[problem.status]
  if (byStatus) return byStatus
  return "操作失败"
}

/** 是否触发登录跳转的 problem（401 或 空会话） */
export const isUnauthenticated = (problem: Problem): boolean =>
  problem.status === 401 || problem.code === "UNAUTHENTICATED"

/** 是否 CSRF 失败（需要刷新页面拿新 token，不静默重试） */
export const isCsrfFailure = (problem: Problem): boolean =>
  problem.code === "CSRF_FAILED" || problem.status === 403

/** 从响应头取后端透传的 X-Request-ID（与 problem.trace_id 同源） */
export const traceIdFromHeaders = (headers: Headers): string =>
  headers.get("x-request-id") || headers.get(PROBLEM_HEADER_KEYS[0]) || ""
