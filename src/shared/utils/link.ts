/**
 * 格式化链接工具类
 */

export type platform = "AtCoder" | "NowCoder" | "LeetCode" | "LuoGu" | "CodeForces" | "QOJ"

const LEETCODE_SLUG_PATTERN = /^[A-Za-z0-9_-]+$/

/**
 * 力扣“假行 / 汇总行”遗留标识前缀：这些 token 不是真实题目 slug，
 * 绝不能被拼成 https://leetcode.cn/problems/<token>/ 的伪题目页。
 */
const LEETCODE_FAKE_SLUG_PREFIXES = [
  "lc-prob-",
  "lc-ac-problem-",
  "lc-cal-",
  "lc-pad-",
  "leetcode-submit",
]

/** 力扣 userSlug 清洗结果：value 为清洗后的 slug，error 为中文错误提示 */
export interface LeetCodeUsernameParseResult {
  value: string
  error: string
}

const isLeetCodeFakeSlug = (token: string): boolean => {
  const lower = token.toLowerCase()
  return LEETCODE_FAKE_SLUG_PREFIXES.some((prefix) => lower.startsWith(prefix))
}

export default class Link {
  static getPlatformHomeLink = (platform: platform, username: string) => {
    switch (platform) {
      case "AtCoder":
        return "https://atcoder.jp/users/" + username
      case "NowCoder":
        return "https://ac.nowcoder.com/acm/contest/profile/" + username
      case "LeetCode":
        // 力扣 userSlug 理论上只含安全字符，这里再兜一层编码，避免空格/斜杠拼出畸形主页链接
        return "https://leetcode.cn/u/" + encodeURIComponent(username.trim())
      case "LuoGu":
        return "https://www.luogu.com.cn/user/" + username
      case "CodeForces":
        return "https://CodeForces.com/profile/" + username
      case "QOJ":
        return "https://qoj.ac/user/profile/" + username
    }
  }

  /**
   * 从后端 problem 字段（"{titleSlug} {frontendId}. {title}"）提取真实 titleSlug。
   * 显式排除 lc-prob- / lc-ac-problem- 等假行前缀，宁可不给链接也不拼伪题目页。
   */
  static extractLeetCodeSlug = (problem?: string): string => {
    const trimmed = (problem || "").trim()
    if (!trimmed) return ""
    const firstToken = trimmed.split(/\s+/)[0] || ""
    if (!LEETCODE_SLUG_PATTERN.test(firstToken) || isLeetCodeFakeSlug(firstToken)) return ""
    return firstToken
  }

  /**
   * 力扣绑定输入清洗：自动 trim、从 https://leetcode.cn/u/<slug>/ 提取 slug、
   * 拦截国际站 leetcode.com、校验 ^[A-Za-z0-9_-]+$。纯函数，供表单与 API 层复用。
   */
  static parseLeetCodeUsername = (raw?: string): LeetCodeUsernameParseResult => {
    const text = (raw || "").trim()
    if (!text) return { value: "", error: "请输入力扣中国站主页 userSlug" }
    if (/leetcode\.com/i.test(text)) {
      return { value: "", error: "仅支持力扣中国站 leetcode.cn，不支持国际站 leetcode.com" }
    }
    const urlMatch = text.match(/leetcode\.cn\/u\/([A-Za-z0-9_-]+)/i)
    const value = urlMatch?.[1] ?? text
    if (!LEETCODE_SLUG_PATTERN.test(value)) {
      return { value: "", error: "userSlug 只能包含字母、数字、下划线和连字符" }
    }
    return { value, error: "" }
  }

  static formatProblemDisplay = (platform: string, problem?: string): string => {
    const trimmed = (problem || "").trim()
    if (!trimmed) return ""
    if (platform !== "LeetCode") return trimmed
    const match = trimmed.match(/^([A-Za-z0-9_-]+)\s+(.+)$/)
    if (match && match[2]) {
      return match[2].trim()
    }
    return trimmed
  }

  static getSubmitLink = (
    platform: platform,
    contest: string,
    submitId: string,
    problem?: string,
  ) => {
    switch (platform) {
      case "AtCoder":
        return `https://atcoder.jp/contests/${contest}/submissions/${submitId}`
      case "NowCoder":
        if (contest.startsWith("main|")) {
          return `https://www.nowcoder.com/profile/${contest.split("|")[1]}/codeBookDetail?submissionId=${submitId}`
        } else {
          return `https://ac.nowcoder.com/acm/contest/view-submission?submissionId=${submitId}`
        }
      case "LeetCode": {
        // 力扣提交详情页仅提交者本人登录可见，动态统一跳转到公开题目页
        const slug = Link.extractLeetCodeSlug(problem)
        return slug ? `https://leetcode.cn/problems/${slug}/` : ""
      }
      case "LuoGu":
        return `https://www.luogu.com.cn/record/${submitId}`
      case "CodeForces":
        return `https://CodeForces.com/contest/${contest}/submission/${submitId}`
      case "QOJ":
        return `https://qoj.ac/submission/${submitId}`
      default:
        return ""
    }
  }

  /**
   * 题面 URL 拼接（只处理题号形态能确定的平台；没把握一律返回空串，调用方不显示链接）。
   * - CodeForces：1679-B / 1679B / 1679/B → /problemset/problem/1679/B
   * - LuoGu：P1001 → /problem/P1001
   * - QOJ：1 → /problem/1
   * - NowCoder：21301 → /acm/problem/21301
   * - AtCoder：abc372_c → /contests/abc372/tasks/abc372_c
   * - LeetCode / 未知平台：""（力扣无完整流水，不生成伪题面链接）
   */
  static buildProblemUrl = (platform: string, problemKey: string): string => {
    const name = String(platform || "").trim()
    const key = String(problemKey || "").trim()
    if (!key) return ""
    switch (name) {
      case "CodeForces": {
        const matched = key.match(/^(\d+)[-/]?([A-Za-z]\d*)$/)
        const contestId = matched?.[1] || ""
        const problemIndex = matched?.[2] || ""
        if (!contestId || !problemIndex) return ""
        return `https://codeforces.com/problemset/problem/${contestId}/${problemIndex.toUpperCase()}`
      }
      case "LuoGu":
        return /^[A-Za-z]{0,4}\d+[A-Za-z0-9_]*$/.test(key)
          ? `https://www.luogu.com.cn/problem/${encodeURIComponent(key)}`
          : ""
      case "QOJ":
        return /^\d+$/.test(key) ? `https://qoj.ac/problem/${key}` : ""
      case "NowCoder":
        return /^\d+$/.test(key) ? `https://ac.nowcoder.com/acm/problem/${key}` : ""
      case "AtCoder": {
        const matched = key.match(/^([A-Za-z0-9]+)_[A-Za-z0-9_]+$/)
        const contestId = matched?.[1] || ""
        if (!contestId) return ""
        return `https://atcoder.jp/contests/${contestId}/tasks/${key}`
      }
      default:
        return ""
    }
  }
}
