/**
 * features/users 公共出口（pages 只允许 import 本文件）。
 */
export { default as ProfileAccountCard } from "./components/ProfileAccountCard.vue"
export { default as ProfileEnrollmentCard } from "./components/ProfileEnrollmentCard.vue"
export { default as ProfileActionsCard } from "./components/ProfileActionsCard.vue"
export { default as UserTeamCard } from "./components/UserTeamCard.vue"
export { default as ProfileOjAccounts } from "./components/ProfileOjAccounts.vue"
export { default as UserProfileHeaderCard } from "./components/UserProfileHeaderCard.vue"
export { fetchUser, getUserTeam, updateUsername } from "./api"
export { useUserTeam } from "./useUserTeam"
export { userTeamRoleLabel } from "./format"
export { buildOjProfileLinks, ojProfileUrl } from "./ojLinks"
export type { OjProfileLink } from "./ojLinks"
export type {
  UserDetail,
  UserOJAccount,
  ClassRef,
  UserPatchRequest,
  UserTeam,
  UserTeamResponse,
  ApiResult,
} from "./api"
