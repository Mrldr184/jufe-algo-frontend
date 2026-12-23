/**
 * 同步状态 / 渠道 / 插件授权状态的展示口径（唯一来源）。
 *
 * 授权状态只翻译服务端返回的 effective_status（ACTIVE/PENDING/EXPIRED/REVOKED）；
 * 前端不按浏览器时钟推导过期，也不把库内原始 status 当作可用性结论。
 */
import type { SyncStatus } from "./api"

/** 五态胶囊色调（对应公共类 .st.ok/.st.wait/.st.none/.st.bad） */
export type StatusTone = "ok" | "wait" | "none" | "bad"

/** 服务端派生的授权有效状态（PluginAuthorization.effective_status） */
export type EffectiveAuthorizationStatus = "ACTIVE" | "PENDING" | "EXPIRED" | "REVOKED"

/** 同步状态 → 中文 */
export const syncStatusText = (status?: string | null): string => {
  switch (status) {
    case "IDLE":
      return "空闲"
    case "QUEUED":
      return "排队中"
    case "RUNNING":
      return "同步中"
    case "SUCCEEDED":
      return "同步成功"
    case "FAILED":
      return "同步失败"
    default:
      return status || "未知"
  }
}

/** 同步状态 → 五态色类 */
export const syncStatusTone = (status?: string | null): StatusTone => {
  switch (status) {
    case "SUCCEEDED":
      return "ok"
    case "QUEUED":
    case "RUNNING":
      return "wait"
    case "FAILED":
      return "bad"
    default:
      return "none"
  }
}

/** 是否需要继续轮询（QUEUED / RUNNING 才算进行中） */
export const isSyncing = (status?: SyncStatus | string | null): boolean =>
  status === "QUEUED" || status === "RUNNING"

/** 同步渠道 → 中文 */
export const syncModeText = (mode?: string | null): string => {
  switch (mode) {
    case "SERVER":
      return "服务端抓取"
    case "PLUGIN":
      return "插件同步"
    default:
      return mode || "未知"
  }
}

/** 授权状态 → 中文（输入应为 effective_status） */
export const authStatusText = (status?: string | null): string => {
  switch (status) {
    case "PENDING":
      return "待领取"
    case "ACTIVE":
      return "已生效"
    case "EXPIRED":
      return "已过期"
    case "REVOKED":
      return "已撤销"
    default:
      return status || "未知"
  }
}

/** 授权状态 → 五态色类 */
export const authStatusTone = (status?: string | null): StatusTone => {
  switch (status) {
    case "ACTIVE":
      return "ok"
    case "PENDING":
      return "wait"
    case "EXPIRED":
    case "REVOKED":
      return "bad"
    default:
      return "none"
  }
}

/** 授权记录里决定展示状态的两个字段（新契约用 effective_status，旧数据缺失时回退原 status）。 */
export interface AuthorizationStatusFields {
  effective_status?: string | null
  status?: string | null
}

/** 取授权展示状态键：只读服务端给出的 effective_status，不在前端重算过期。 */
export const authorizationStatusKey = (auth: AuthorizationStatusFields): string => {
  const effective = typeof auth.effective_status === "string" ? auth.effective_status.trim() : ""
  if (effective) return effective
  return typeof auth.status === "string" ? auth.status.trim() : ""
}
