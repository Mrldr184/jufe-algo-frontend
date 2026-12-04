/**
 * 二期团队展示口径与跨组件刷新事件（spec §7 / §11.3）。
 *
 * 1) 状态文案 / 徽章色类只在这里映射一次，页面禁止手写 if-else 文案；
 * 2) 团队写操作成功后 dispatch TEAM_UPDATED_EVENT：App.vue 的侧栏「团队」红点与
 *    品牌下空间位（学生当前团队）据此刷新，避免为团队单独引一个 Pinia store。
 */

import { shanghaiDateParts } from "./date"

/** 含队长最多 10 人（spec §7.2） */
export const TEAM_MAX_MEMBERS = 10

/** 团队数据变更事件：创建 / 申请 / 审批 / 移出 / 退出 / 转让 / 解散 / 改名后统一广播 */
export const TEAM_UPDATED_EVENT = "juxfe:team-updated"

/** 广播团队数据变更（浏览器环境下安全调用） */
export const emitTeamUpdated = (): void => {
  if (typeof window === "undefined") return
  window.dispatchEvent(new CustomEvent(TEAM_UPDATED_EVENT))
}

/** 监听团队数据变更；返回取消监听函数 */
export const onTeamUpdated = (handler: () => void): (() => void) => {
  if (typeof window === "undefined") return () => {}
  window.addEventListener(TEAM_UPDATED_EVENT, handler)
  return () => window.removeEventListener(TEAM_UPDATED_EVENT, handler)
}

/** 当前用户对某团队的加入状态文案（列表 / 详情共用） */
export const teamMyStatusLabel = (status: unknown): string => {
  switch (String(status || "")) {
    case "leader":
      return "组长"
    case "member":
      return "已加入"
    case "applied":
      return "待审批"
    default:
      return "未加入"
  }
}

/** 当前用户加入状态 → 公共徽章色类（见 design-system.css 的 .st） */
export const teamMyStatusClass = (status: unknown): "ok" | "wait" | "none" | "bad" => {
  switch (String(status || "")) {
    case "leader":
    case "member":
      return "ok"
    case "applied":
      return "wait"
    default:
      return "none"
  }
}

/** 学生申请状态文案（我的申请 / 组长待审批共用） */
export const teamApplicationStatusLabel = (status: unknown): string => {
  switch (String(status || "")) {
    case "pending":
      return "待审批"
    case "approved":
      return "已通过"
    case "rejected":
      return "已拒绝"
    case "cancelled":
      return "已取消"
    default:
      return "未知状态"
  }
}

/** 申请状态 → 公共徽章色类 */
export const teamApplicationStatusClass = (status: unknown): "ok" | "wait" | "none" | "bad" => {
  switch (String(status || "")) {
    case "approved":
      return "ok"
    case "pending":
      return "wait"
    case "rejected":
      return "bad"
    default:
      return "none"
  }
}

/** 秒级时间戳 → 北京时间 YYYY-MM-DD（团队创建 / 加入 / 申请时间展示用）；0 / 非法值返回「—」 */
export const formatTeamDate = (seconds: unknown): string => {
  const value = Number(seconds)
  if (!Number.isFinite(value) || value <= 0) return "—"
  const parts = shanghaiDateParts(new Date(value * 1000))
  return (
    parts.year +
    "-" +
    String(parts.month).padStart(2, "0") +
    "-" +
    String(parts.day).padStart(2, "0")
  )
}

/** 秒级时间戳 → 北京时间 YYYY-MM-DD HH:mm；0 / 非法值返回「—」 */
export const formatTeamDateTime = (seconds: unknown): string => {
  const value = Number(seconds)
  if (!Number.isFinite(value) || value <= 0) return "—"
  const parts = shanghaiDateParts(new Date(value * 1000))
  return (
    formatTeamDate(value) +
    " " +
    String(parts.hour).padStart(2, "0") +
    ":" +
    String(parts.minute).padStart(2, "0")
  )
}
