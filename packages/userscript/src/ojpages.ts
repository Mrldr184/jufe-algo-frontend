// =============================================================================
// packages/userscript/src/ojpages.ts — 洛谷 / QOJ / AtCoder 提交页面抓取入口
//
// 职责：装配各平台的账号识别、页面解析与分页数据源（PluginPageSource 端口实现）。
// 不负责：同步状态机（sync.ts）、HTTP 插件接口（protocol.ts）、面板与文案（ui.ts / copy.ts）。
// 依赖：./ojpages/ 下按平台与职责拆分的实现、共享协议配额。
// 约束：只请求白名单 origin，URL 固定模板；只读提交元数据，不解析/上传代码内容；
//       登录失效/风控/账号不符/结构变化抛明确错误，风控（CHALLENGE）绝不自动重试。
// 这里保留原有导出面，调用方无需改动。
// =============================================================================

export type { OjPageErrorCode, OjPageFetcher, OjPageResponse, OjRecordPage } from "./ojpages/types"
export { OjPageError } from "./ojpages/types"
export {
  extractLuoguContext,
  luoguStatusToVerdict,
  parseLuoguCurrentUid,
  parseLuoguRecordPage,
  readLuoguUidCookie,
} from "./ojpages/luogu"
export {
  isQojChallenge,
  parseQojCurrentUsername,
  qojTimeToIso,
  qojVerdictFromText,
} from "./ojpages/qoj/page"
export { parseQojRecordPage } from "./ojpages/qoj/record"
export {
  atcoderTimeToIso,
  atcoderVerdictFromText,
  isAtCoderChallenge,
  isAtCoderLoginPage,
} from "./ojpages/atcoder/page"
export { parseAtCoderCurrentUsername, parseAtCoderHistoryContests } from "./ojpages/atcoder/profile"
export type { AtCoderSubmissionsResult } from "./ojpages/atcoder/submissions"
export { parseAtCoderSubmissionsPage } from "./ojpages/atcoder/submissions"
export { buildAtCoderHistoryUrl, buildAtCoderSubmissionsUrl } from "./ojpages/atcoder/urls"
export { assertOjOrigin, buildOjRecordUrl } from "./ojpages/urls"
export type { OjPageSourceOptions } from "./ojpages/source-options"
export { PLUGIN_PAGE_FETCH_RETRIES, PLUGIN_PAGE_RETRY_BASE_MS } from "./ojpages/source-options"
export { createOjPageSource } from "./ojpages/source"
export { discoverOjAccount } from "./ojpages/discover"
