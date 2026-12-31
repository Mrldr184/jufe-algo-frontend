/**
 * 团队红点跨组件刷新事件。
 *
 * 团队写操作（建队 / 申请 / 审批 / 撤回 / 移出 / 转让 / 解散 / 标记已读）成功后广播
 * TEAM_BADGE_UPDATED_EVENT；壳层（App.vue 侧栏）据此重新拉 GET /api/team-badge-counts。
 * 与 shared/utils/team.ts 的旧 TEAM_UPDATED_EVENT 解耦：本事件只表达「红点可能变了」。
 */
export const TEAM_BADGE_UPDATED_EVENT = "jufe:team-badge-updated"

/** 广播团队红点变化（浏览器环境下安全调用） */
export const emitTeamBadgeUpdated = (): void => {
  if (typeof window === "undefined") return
  window.dispatchEvent(new CustomEvent(TEAM_BADGE_UPDATED_EVENT))
}

/** 监听团队红点变化；返回取消监听函数 */
export const onTeamBadgeUpdated = (handler: () => void): (() => void) => {
  if (typeof window === "undefined") return () => {}
  window.addEventListener(TEAM_BADGE_UPDATED_EVENT, handler)
  return () => window.removeEventListener(TEAM_BADGE_UPDATED_EVENT, handler)
}
