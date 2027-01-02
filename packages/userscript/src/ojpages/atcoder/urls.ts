// =============================================================================
// packages/userscript/src/ojpages/atcoder/urls.ts — AtCoder 页面 URL 固定模板
//
// 职责：构造历史页、单 contest 提交页 URL（带可选 page）并复用 origin 白名单校验。
// 不负责：发请求、解析、错误分类。
// 依赖：../urls（assertOjOrigin）。
// 约束：origin 只允许 https://atcoder.jp；账号/contest 做 encodeURIComponent；不拼接用户输入路径。
// =============================================================================
import { assertOjOrigin } from "../urls"

/** AtCoder 历史页 URL（固定模板，参数只来自已校验 origin/账号）。 */
export function buildAtCoderHistoryUrl(origin: string, account: string): string {
  const base = assertOjOrigin("ATCODER", origin)
  return base + "/users/" + encodeURIComponent(account) + "/history"
}

/** AtCoder 单 contest 提交页 URL（page>1 追加 &page=N）。 */
export function buildAtCoderSubmissionsUrl(
  origin: string,
  contest: string,
  account: string,
  page: number,
): string {
  const base = assertOjOrigin("ATCODER", origin)
  const stem = base + "/contests/" + encodeURIComponent(contest) + "/submissions"
  const query = "?f.User=" + encodeURIComponent(account)
  return page > 1 ? stem + query + "&page=" + String(page) : stem + query
}
