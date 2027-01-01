/**
 * features/admin-roster 公共出口
 */
export { default as RosterUploadCard } from "./components/RosterUploadCard.vue"
export { default as RosterLogList } from "./components/RosterLogList.vue"
export { default as RosterImportResult } from "./components/RosterImportResult.vue"
export { default as RosterStudentTable } from "./components/RosterStudentTable.vue"
export { default as RosterStudentEditDialog } from "./components/RosterStudentEditDialog.vue"
export { default as RosterStudentCreateDialog } from "./components/RosterStudentCreateDialog.vue"
export { default as RosterStudentDeleteDialog } from "./components/RosterStudentDeleteDialog.vue"
export { default as RosterClearDialog } from "./components/RosterClearDialog.vue"
export { useRosterImports } from "./useRosterImports"
export { useRosterStudents } from "./useRosterStudents"
export { useUsersRosterImports, type UsersRosterImportsContext } from "./useUsersRosterImports"
export { useUsersRosterStudents, type UsersRosterStudentsContext } from "./useUsersRosterStudents"
export {
  listRosterImports,
  uploadRoster,
  downloadRosterTemplate,
  listRosterStudents,
  createRosterStudent,
  updateRosterStudent,
  deleteRosterStudent,
  clearRoster,
  listRosterClasses,
} from "./api"
export type {
  RosterImport,
  RosterImportsPage,
  RosterKind,
  RosterSource,
  RosterQuery,
  RosterStudent,
  RosterStudentsPage,
  RosterStudentsQuery,
  RosterStudentCreateRequest,
  RosterStudentUpdateRequest,
  RosterClearMode,
  RosterClearRequest,
  RosterClearResult,
  RosterClassOption,
  ApiResult,
} from "./api"
