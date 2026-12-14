/**
 * features/team 公共出口（pages 只能从这里 import，禁止深挖 feature 内部实现）。
 */
export { default as TeamApplicationsTable } from "./components/TeamApplicationsTable.vue"
export { default as TeamApplyDialog } from "./components/TeamApplyDialog.vue"
export { default as TeamDisbandDialog } from "./components/TeamDisbandDialog.vue"
export { default as TeamFormDialog } from "./components/TeamFormDialog.vue"
export { default as TeamMemberTable } from "./components/TeamMemberTable.vue"
export { default as TeamMembersDialog } from "./components/TeamMembersDialog.vue"
export { default as TeamRejectDialog } from "./components/TeamRejectDialog.vue"
export { default as TeamStatsCard } from "./components/TeamStatsCard.vue"
export { default as TeamTable } from "./components/TeamTable.vue"
export { default as TeamTransferDialog } from "./components/TeamTransferDialog.vue"

export { useAdminTeams } from "./useAdminTeams"
export { useTeamApplications } from "./useTeamApplications"
export { useTeamBadge } from "./useTeamBadge"
export { useTeamDetail } from "./useTeamDetail"
export { useTeamList } from "./useTeamList"

export { TEAM_BADGE_UPDATED_EVENT, emitTeamBadgeUpdated, onTeamBadgeUpdated } from "./badge"

export {
  canApplyToTeam,
  canCreateTeam,
  canGovernTeam,
  canLeaveTeam,
  canMarkApplicationRead,
  canReviewApplications,
  canWithdrawApplication,
  isActiveTeam,
  isTeacherReadOnly,
} from "./permissions"

export {
  TEAM_MAX_MEMBERS,
  TEAM_PAGE_SIZE,
  formatTeamDate,
  formatTeamDateTime,
  formatTeamShortDateTime,
  hasUnreadApplicationResult,
  parseTeamDateTime,
  teamActionErrorMessage,
  teamApplicationResultText,
  teamApplicationStatusClass,
  teamApplicationStatusLabel,
  teamBadgeText,
  teamBadgeTotal,
  teamMemberCountText,
  teamMyRoleLabel,
  teamNumberText,
  teamRoleLabel,
  teamStatusClass,
  teamStatusLabel,
} from "./format"

export type { TeamActionContext } from "./format"

export type {
  Team,
  TeamApplication,
  TeamApplicationDecision,
  TeamApplicationScope,
  TeamApplicationStatus,
  TeamApplicationsPage,
  TeamBadgeCounts,
  TeamCreateRequest,
  TeamMember,
  TeamMemberList,
  TeamPatchRequest,
  TeamRole,
  TeamStatistics,
  TeamStatus,
  TeamsPage,
  TeamsQuery,
} from "./api"
