// =============================================================================
// packages/userscript/src/ojpages.ts — 洛谷 / QOJ / AtCoder 提交页面抓取入口
//
// 实现按平台与职责拆在 ./ojpages/ 下；这里保留原有导出面，调用方无需改动。
// 红线：只请求白名单 origin，URL 固定模板；不解析/上传代码内容；
// 风控/人机验证抛 CHALLENGE，由 UI 提示用户先手动验证，绝不自动重试。
// =============================================================================

export type { OjPageErrorCode, OjPageFetcher, OjPageResponse, OjRecordPage } from "./ojpages/types"
export { OJ_MAX_PAGES, OJ_ORIGINS, OjPageError } from "./ojpages/types"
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
