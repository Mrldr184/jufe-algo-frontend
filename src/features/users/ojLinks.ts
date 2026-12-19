/**
 * 用户主页的 OJ 平台用户页外链（纯函数）。
 *
 * 只认契约里的 6 个平台枚举；href 只由固定 https 基底 + 编码后的 handle 组成，
 * 不接受后端/用户提供的任意 URL。handle 来自公开的 UserOJAccount（platform + username）。
 */
import type { components } from "@/api/gen/types"
import { PLATFORM_ORDER_UPPER, platformLabelOf } from "@/shared/utils/platform"
import type { UserOJAccount } from "./api"

type Platform = components["schemas"]["Platform"]

export interface OjProfileLink {
  platform: Platform
  username: string
  label: string
  href: string
}

const PLATFORM_BASE: Record<Platform, string> = {
  ATCODER: "https://atcoder.jp/users/",
  CODEFORCES: "https://codeforces.com/profile/",
  NOWCODER: "https://ac.nowcoder.com/acm/contest/profile/",
  LUOGU: "https://www.luogu.com.cn/user/",
  LEETCODE: "https://leetcode.cn/u/",
  QOJ: "https://qoj.ac/user/profile/",
}

const HANDLE_MAX_LENGTH = 64
const WHITESPACE = /\s/

const hasControlChar = (value: string): boolean => {
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i)
    if (code <= 0x1f || code === 0x7f) return true
  }
  return false
}

const isPlatform = (value: string): value is Platform =>
  (PLATFORM_ORDER_UPPER as readonly string[]).includes(value)

const normalizePlatform = (raw: string | null | undefined): Platform | null => {
  if (typeof raw !== "string") return null
  const key = raw.trim().toUpperCase()
  return isPlatform(key) ? key : null
}

/** 平台 + 绑定标识 → 平台用户页 URL；不可构造时返回 null。 */
export const ojProfileUrl = (
  platform: string | null | undefined,
  rawUsername: string | null | undefined,
): string | null => {
  const key = normalizePlatform(platform)
  if (!key || typeof rawUsername !== "string") return null
  const username = rawUsername.trim()
  if (!username || username.length > HANDLE_MAX_LENGTH) return null
  if (WHITESPACE.test(username) || hasControlChar(username)) return null
  if ((key === "NOWCODER" || key === "LUOGU") && !/^\d{1,20}$/.test(username)) return null
  if (key === "LEETCODE" && !/^[A-Za-z0-9_-]{1,64}$/.test(username)) return null
  const suffix = key === "LEETCODE" ? "/" : ""
  return PLATFORM_BASE[key] + encodeURIComponent(username) + suffix
}

/** 过滤不可跳转项、按平台固定顺序排列并去重（同平台保留第一条有效记录）。 */
export const buildOjProfileLinks = (
  accounts: readonly UserOJAccount[] | null | undefined,
): OjProfileLink[] => {
  if (!Array.isArray(accounts)) return []
  const byPlatform = new Map<Platform, OjProfileLink>()
  for (const account of accounts) {
    if (!account || typeof account !== "object") continue
    const platform = normalizePlatform(account.platform)
    if (!platform) continue
    const href = ojProfileUrl(platform, account.username)
    if (!href) continue
    if (!byPlatform.has(platform)) {
      byPlatform.set(platform, {
        platform,
        username: account.username.trim(),
        label: platformLabelOf(platform),
        href,
      })
    }
  }
  return PLATFORM_ORDER_UPPER.flatMap((platform) => {
    const link = byPlatform.get(platform)
    return link ? [link] : []
  })
}
