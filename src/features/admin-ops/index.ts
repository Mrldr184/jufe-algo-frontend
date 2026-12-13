/**
 * features/admin-ops 公共出口（pages 只允许 import 本文件）。
 *
 * 域边界：操作日志（审计只读）+ 系统配置（敏感键值）+ 系统健康快照（只读诊断）。
 */
export { default as OperationLogsTable } from "./components/OperationLogsTable.vue"
export { default as OperationLogDetailDrawer } from "./components/OperationLogDetailDrawer.vue"
export { default as SystemConfigTable } from "./components/SystemConfigTable.vue"
export { default as SystemConfigEditorDrawer } from "./components/SystemConfigEditorDrawer.vue"
export { useOperationLogs, emptyOperationLogFilters } from "./useOperationLogs"
export { useSystemConfigs } from "./useSystemConfigs"
export { isKnownSystemConfigKey, TEACHER_INVITE_KEY } from "./configValue"
export {
  listOperationLogs,
  listSystemConfigs,
  getSystemConfig,
  patchSystemConfig,
  getSystemHealth,
} from "./api"
export type {
  ApiResult,
  OperationLog,
  OperationLogsPage,
  OperationLogsQuery,
  SystemConfig,
  SystemConfigKey,
  SystemConfigKeyList,
  SystemConfigWriteResult,
  SystemHealth,
} from "./api"
export type { OperationLogFilters } from "./useOperationLogs"
