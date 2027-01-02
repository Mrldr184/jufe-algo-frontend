/**
 * features/oj 公共出口（pages 只允许 import 本文件）。
 * 域边界：OJ 绑定与同步总览（OJI）+ 插件授权（OJI）；统计展示在 features/stats。
 */
export { default as OjBindDialog } from "./components/OjBindDialog.vue"
export { default as OjSyncPlatformRow } from "./components/OjSyncPlatformRow.vue"
export { default as OjSyncDetailDialog } from "./components/OjSyncDetailDialog.vue"
export { default as OjAuthorizationDialog } from "./components/OjAuthorizationDialog.vue"
export { default as PluginGuideDialog } from "./components/PluginGuideDialog.vue"
export { default as PluginAuthorizationDetails } from "./components/PluginAuthorizationDetails.vue"
export { default as SyncJobsTable } from "./components/SyncJobsTable.vue"
export { default as SyncJobDetailPanel } from "./components/SyncJobDetailPanel.vue"
export { default as PluginGrantPanel } from "./components/PluginGrantPanel.vue"
export { default as PluginAuthorizePanel } from "./components/PluginAuthorizePanel.vue"
export {
  useOjSyncOverview,
  POLL_LIMIT_NOTICE,
  type OjSyncPollingOptions,
} from "./useOjSyncOverview"
export {
  toOjSyncRowView,
  bindingStatePresentation,
  syncSummaryLine,
  authorizationSummaryLine,
  type OjSyncActionView,
  type OjSyncRowView,
} from "./syncOverviewView"
export {
  useSyncJobs,
  isTerminalStatus,
  syncJobStatusText,
  syncJobStatusTone,
  syncJobKindText,
  syncJobDurationText,
  syncJobUserText,
  syncJobUserIdText,
} from "./useSyncJobs"
export { usePluginAuthorizations } from "./usePluginAuthorizations"
export {
  createPkcePair,
  createCodeChallenge,
  createCodeVerifier,
  PKCE_CHALLENGE_PATTERN,
} from "./pkce"
export {
  OJ_PLATFORM_CATALOG,
  PLUGIN_PLATFORMS,
  PLUGIN_PLATFORM_LIST_TEXT,
  getOjPlatform,
  platformColorVarOf,
  platformDescriptionOf,
  platformLabelOf,
  pluginPlatformLabel,
  type OjPlatformPresentation,
} from "@/shared/oj/catalog"
export {
  syncStatusText,
  syncStatusTone,
  syncModeText,
  isSyncing,
  authStatusText,
  authStatusTone,
  authorizationStatusKey,
  type AuthorizationStatusFields,
  type EffectiveAuthorizationStatus,
  type StatusTone,
} from "./statusText"
export { syncFailureText, syncFailureReason, type SyncFailureReason } from "./failureText"
export { shortUuid } from "./shortUuid"
export { checkOjUsername, isSameOjHandle } from "./bindingInput"
export {
  REVOKE_AUTH_CONFIRM,
  unbindConfirmMessage,
  rebindConfirmMessage,
  type RebindConfirmInput,
  type UnbindConfirmInput,
} from "./confirmText"
export {
  getOjSyncOverview,
  createOjAccount,
  updateOjAccount,
  deleteOjPlatformBinding,
  listPluginAuthorizations,
  createPluginAuthorization,
  revokePluginAuthorization,
  listSyncJobs,
  getSyncJob,
  createSyncJob,
  type OjSyncOverview,
  type OjSyncPlatform,
  type OjSyncAction,
  type OjBindingState,
  type OjSyncStatus,
  type OjSyncSummary,
  type OjSyncAccount,
  type Platform,
  type PluginAuthorization,
  type PluginAuthorizationGrant,
  type PluginAuthorizationEffectiveStatus,
  type PluginPlatform,
  type SyncJob,
  type SyncJobsPage,
  type SyncJobStatus,
  type SyncJobKind,
  type SyncJobCreateRequest,
  type SyncJobsQuery,
  type ApiResult,
} from "./api"
