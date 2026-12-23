/**
 * 危险操作的二次确认口径（/me/oj 与 /plugin/authorize 共用）。
 */
import { isPluginPlatform, platformLabelOf } from "@/shared/oj/catalog"
import type { SyncMode } from "./api"

/** 撤销插件授权的确认口径：两个入口共用，避免「一处确认、一处直删」的漂移。 */
export const REVOKE_AUTH_CONFIRM = {
  title: "撤销插件授权",
  message: "撤销后该插件会立即无法同步，需要重新授权才能继续。",
  confirmText: "确认撤销",
} as const

export interface UnbindConfirmInput {
  platform: string
  /** 渠道以后端总览为准；缺省时仅按协议边界判断是否插件平台（兼容旧调用）。 */
  channel?: SyncMode | null
  /** 绑定用户名；纯插件授权没有用户名，用平台名收尾。 */
  username?: string | null
  /** 该平台将被删除的提交条数；null/缺省表示取不到，文案不报数字（不拿 0 冒充） */
  submits?: number | null
}

/**
 * 解绑 OJ 的确认文案：明确会删掉多少提交、插件授权是否立即失效。
 *
 * 数量只接受正整数：接口拿不到（null / 非有限数）或为 0 时退化为「全部提交记录」，
 * 不让 0 被读成「没有数据可删」。
 */
export const unbindConfirmMessage = (input: UnbindConfirmInput): string => {
  const label = platformLabelOf(input.platform) || "该平台"
  const count =
    typeof input.submits === "number" && Number.isFinite(input.submits) && input.submits > 0
      ? Math.trunc(input.submits)
      : null
  const deleted =
    count === null
      ? `解绑会删除${label}在站内的全部提交记录（以及 AC、平台统计等其它数据），删除后无法恢复。`
      : `解绑会删除${label}在站内的 ${count} 条提交记录（以及 AC、平台统计等其它数据），删除后无法恢复。`
  const isPlugin = input.channel ? input.channel === "PLUGIN" : isPluginPlatform(input.platform)
  const plugin = isPlugin ? "该平台的插件授权也会立即失效，需要重新授权才能继续同步。" : ""
  const rawName = typeof input.username === "string" ? input.username.trim() : ""
  const target = rawName || label
  return [deleted, plugin, `确定解绑 ${target} 吗？`].filter(Boolean).join("\n")
}

/**
 * 换绑到**另一个账号**的确认口径：后端会在同一事务删除旧账号在该平台的
 * 提交/比赛等事实（不可恢复），必须先把后果说清再提交；同一 handle 保存只是刷新。
 */
export interface RebindConfirmInput {
  platform: string
  currentHandle: string
  nextHandle: string
}

export const rebindConfirmMessage = (input: RebindConfirmInput): string => {
  const label = platformLabelOf(input.platform) || "该平台"
  return [
    `${label}换到另一个账号会删除当前账号在本站的该平台提交与比赛记录，不可恢复。`,
    `当前账号 ${input.currentHandle} → 新账号 ${input.nextHandle}，确定继续吗？`,
  ].join("\n")
}
