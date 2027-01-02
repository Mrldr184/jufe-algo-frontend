/**
 * OJ 平台展示目录（前端唯一真相源）。
 *
 * - 平台键、规范顺序、插件平台子集与站点 origin 来自共享协议包 packages/oj-protocol；
 * - 这里只维护展示信息（标签、品牌色变量、说明、placeholder、主页外链基底、导出旧名），
 *   不保存渠道能力/绑定规则：绑定与否、可用动作一律以后端总览读模型为准；
 * - 平台键只认规范 UPPER_SNAKE（生成类型 Platform），不再维护第二套大小写回退表。
 */
import type { components } from "@/api/gen/types"
import {
  OJ_PLATFORM_CODES,
  PLUGIN_PLATFORMS,
  PLUGIN_SITE_ORIGINS,
  asPluginPlatform,
  isPluginPlatform,
} from "../../../packages/oj-protocol/src"

type Platform = components["schemas"]["Platform"]

export {
  OJ_PLATFORM_CODES,
  PLUGIN_PLATFORMS,
  PLUGIN_SITE_ORIGINS,
  asPluginPlatform,
  isPluginPlatform,
}
export type { OjPlatformCode, PluginPlatform } from "../../../packages/oj-protocol/src"

/** 规范平台键的展示顺序（与 OJ_PLATFORM_CODES 同源）。 */
export const PLATFORM_ORDER_UPPER = OJ_PLATFORM_CODES

/** 导出等旧契约仍需要的 PascalCase 平台名（后端导出枚举尚未迁移）。 */
export type OjPlatformLegacyName =
  "CodeForces" | "AtCoder" | "NowCoder" | "LuoGu" | "QOJ" | "LeetCode"

export interface OjPlatformPresentation {
  /** 契约平台键（UPPER_SNAKE） */
  code: Platform
  /** 界面展示名 */
  label: string
  /** 品牌色 CSS 变量表达式（颜色只在 theme.css 定义） */
  colorVar: string
  /** 平台限制说明 */
  description: string
  /** 绑定输入框 placeholder */
  placeholder: string
  /** 用户主页外链固定 https 基底 */
  profileUrlBase: string
  /** 旧导出契约沿用的 PascalCase 名称 */
  legacyName: OjPlatformLegacyName
  /** 插件平台允许的站点 origin；非插件平台为空数组 */
  pluginOrigins: readonly string[]
}

type PresentationFields = Omit<OjPlatformPresentation, "code" | "pluginOrigins">

const PRESENTATION: Record<Platform, PresentationFields> = {
  CODEFORCES: {
    label: "CodeForces",
    colorVar: "var(--oj-codeforces)",
    description: "填 CF handle（区分大小写）。绑定后自动同步公开提交。",
    placeholder: "如 tourist",
    profileUrlBase: "https://codeforces.com/profile/",
    legacyName: "CodeForces",
  },
  ATCODER: {
    label: "AtCoder",
    colorVar: "var(--oj-atcoder)",
    description:
      "需安装浏览器插件：打开并登录 AtCoder 页面 → 点右侧「JUFE 同步」→「连接 JUFE Algo」完成授权；首次同步会校验当前登录账号与授权账号一致。",
    placeholder: "AtCoder 用户名",
    profileUrlBase: "https://atcoder.jp/users/",
    legacyName: "AtCoder",
  },
  NOWCODER: {
    label: "牛客",
    colorVar: "var(--oj-nowcoder)",
    description:
      "填牛客数字 ID（个人主页链接里的那串数字，不是昵称），也可以直接粘贴个人主页链接。绑定后自动同步。",
    placeholder: "如 1234567 或主页链接",
    profileUrlBase: "https://ac.nowcoder.com/acm/contest/profile/",
    legacyName: "NowCoder",
  },
  LUOGU: {
    label: "洛谷",
    colorVar: "var(--oj-luogu)",
    description:
      "需安装浏览器插件：打开并登录洛谷页面 → 点右侧「JUFE 同步」→「连接 JUFE Algo」完成授权。",
    placeholder: "洛谷用户名或 UID",
    profileUrlBase: "https://www.luogu.com.cn/user/",
    legacyName: "LuoGu",
  },
  QOJ: {
    label: "QOJ",
    colorVar: "var(--oj-qoj)",
    description:
      "需安装浏览器插件：打开并登录 QOJ 页面 → 点右侧「JUFE 同步」→「连接 JUFE Algo」完成授权；首次同步会校验当前登录账号与授权账号一致。",
    placeholder: "QOJ 用户名",
    profileUrlBase: "https://qoj.ac/user/profile/",
    legacyName: "QOJ",
  },
  LEETCODE: {
    label: "力扣",
    colorVar: "var(--oj-leetcode)",
    description:
      "仅支持中国站 leetcode.cn（国际站 leetcode.com 不支持）。只有生涯汇总，今日/本周与每日明细不含力扣。",
    placeholder: "leetcode.cn 用户名",
    profileUrlBase: "https://leetcode.cn/u/",
    legacyName: "LeetCode",
  },
}

// 编译期护栏：协议目录漏掉任何契约平台都会在这里报错。
type MissingPlatformCode = Exclude<Platform, (typeof OJ_PLATFORM_CODES)[number]>
const _allPlatformsCatalogued: MissingPlatformCode extends never ? true : never = true
void _allPlatformsCatalogued

/** 六平台呈现目录，顺序固定为 OJ_PLATFORM_CODES。 */
export const OJ_PLATFORM_CATALOG: readonly OjPlatformPresentation[] = OJ_PLATFORM_CODES.map(
  (code) => ({
    code,
    ...PRESENTATION[code],
    pluginOrigins: isPluginPlatform(code) ? PLUGIN_SITE_ORIGINS[code] : [],
  }),
)

const CATALOG_BY_CODE: Readonly<Record<string, OjPlatformPresentation>> = Object.fromEntries(
  OJ_PLATFORM_CATALOG.map((item) => [item.code, item]),
)

/** 取平台展示条目；只认规范键，未知名返回 null。 */
export const getOjPlatform = (code?: string | null): OjPlatformPresentation | null => {
  const key = typeof code === "string" ? code.trim() : ""
  return key ? (CATALOG_BY_CODE[key] ?? null) : null
}

/** 平台展示名：规范键返回展示名，未知键原样返回，空值返回空串。 */
export const platformLabelOf = (code?: string | null): string => {
  const key = typeof code === "string" ? code.trim() : ""
  if (!key) return ""
  return getOjPlatform(key)?.label ?? key
}

/** 平台品牌色变量；未知键回落中性色变量。 */
export const platformColorVarOf = (code?: string | null): string =>
  getOjPlatform(code)?.colorVar ?? "var(--ink-3)"

/** 平台限制说明；未知键返回空串。 */
export const platformDescriptionOf = (code?: string | null): string =>
  getOjPlatform(code)?.description ?? ""

/** 插件平台展示名（归一为规范键后取目录标签）；未知值原样返回，空值给「未知平台」。 */
export const pluginPlatformLabel = (platform?: string | null): string => {
  const code = asPluginPlatform(platform)
  if (code) return platformLabelOf(code)
  const raw = typeof platform === "string" ? platform.trim() : ""
  return raw || "未知平台"
}

/** 插件平台展示名列表（界面文案统一引用，新增平台只改协议目录与标签）。 */
export const PLUGIN_PLATFORM_LIST_TEXT = PLUGIN_PLATFORMS.map(pluginPlatformLabel).join(" / ")
