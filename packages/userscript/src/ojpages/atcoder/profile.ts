// =============================================================================
// packages/userscript/src/ojpages/atcoder/profile.ts — AtCoder 当前用户与历史页解析
//
// 职责：从当前页导航/菜单识别 /users/<name> 当前账号；解析 /users/{account}/history 的参赛列表。
// 不负责：提交页解析、分页数据源（source.ts）、网络请求。
// 依赖：html、atcoder/page、OjPageError。
// 约束：按出现顺序去重提取 /contests/<contest> 并跳过 archive；账号不符/登录页/挑战页抛明确错误；
//       不把题面里的其他用户链接当当前登录账号。
// =============================================================================
import { decodeHtmlEntities } from "../html"
import {
  atCoderAnchors,
  atCoderChallengeError,
  atCoderLoginError,
  decodeAtCoderSegment,
  isAtCoderChallenge,
  isAtCoderLoginPage,
} from "./page"

/**
 * 解析 AtCoder 用户历史页里的参赛链接：/contests/<contest> 或
 * /contests/<contest>/submissions?...；按出现顺序去重，排除 archive。
 */
export function parseAtCoderHistoryContests(html: string): string[] {
  if (isAtCoderChallenge(html)) throw atCoderChallengeError()
  if (isAtCoderLoginPage(html)) throw atCoderLoginError()
  const contests: string[] = []
  const seen = new Set<string>()
  for (const anchor of atCoderAnchors(html)) {
    let url: URL
    try {
      url = new URL(anchor.href, "https://atcoder.jp")
    } catch {
      continue
    }
    if (url.origin !== "https://atcoder.jp") continue
    const match = /^\/contests\/([^/]+)(?:\/submissions)?\/?$/.exec(url.pathname)
    if (!match) continue
    const contest = decodeAtCoderSegment(match[1] ?? "")
    if (!contest) continue
    if (contest.toLowerCase() === "archive") continue
    if (seen.has(contest)) continue
    seen.add(contest)
    contests.push(contest)
  }
  return contests
}

/** 当前登录 AtCoder 用户：只在导航/下拉/设置菜单/staff 区认 /users/<name>，避免题面他人链接。 */
export function parseAtCoderCurrentUsername(html: string): string {
  if (isAtCoderChallenge(html)) throw atCoderChallengeError()
  if (isAtCoderLoginPage(html)) throw atCoderLoginError()
  interface Candidate {
    name: string
    priority: number
    index: number
  }
  const candidates: Candidate[] = []
  const lowerHtml = html.toLowerCase()
  for (const match of html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a\s*>/gi)) {
    const hrefRaw = /\bhref\s*=\s*["']([^"']*)["']/i.exec(match[1] ?? "")?.[1]
    if (!hrefRaw) continue
    const href = decodeHtmlEntities(hrefRaw)
    const raw = /(?:^|\/)users\/([^"'/?#<>\s]+)/i.exec(href)?.[1]
    if (!raw) continue
    const name = decodeAtCoderSegment(raw)
    if (!name) continue
    const index = match.index ?? 0
    const before = lowerHtml.slice(Math.max(0, index - 4000), index)
    const lastNavOpen = Math.max(before.lastIndexOf("<nav"), before.lastIndexOf("<header"))
    const lastNavClose = Math.max(before.lastIndexOf("</nav>"), before.lastIndexOf("</header"))
    let priority = 0
    if (lastNavOpen > lastNavClose) {
      priority = 4
    } else {
      // 只看最近一个容器闭合标签之后的内容，避免把已经结束的菜单当作当前链接的上下文。
      const lastClose = Math.max(
        before.lastIndexOf("</div>"),
        before.lastIndexOf("</ul>"),
        before.lastIndexOf("</section>"),
        before.lastIndexOf("</aside>"),
        lastNavClose,
      )
      const tail = lastClose >= 0 ? before.slice(lastClose) : before
      if (
        /\b(?:class|id)\s*=\s*["'][^"']*(?:navbar|nav-item|nav-link|navigation)[^"']*["']/i.test(
          tail,
        )
      ) {
        priority = 4
      } else if (
        /\b(?:class|id)\s*=\s*["'][^"']*(?:dropdown|settings|account|user-menu|profile-menu)[^"']*["']/i.test(
          tail,
        )
      ) {
        priority = 3
      } else if (/\b(?:class|id)\s*=\s*["'][^"']*staff[^"']*["']/i.test(tail)) {
        priority = 2
      }
    }
    if (priority > 0) candidates.push({ name, priority, index })
  }
  if (candidates.length === 0) throw atCoderLoginError()
  const bestPriority = Math.max(...candidates.map((item) => item.priority))
  const best = candidates.filter((item) => item.priority === bestPriority).at(-1)
  if (!best) throw atCoderLoginError()
  return best.name
}
