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
