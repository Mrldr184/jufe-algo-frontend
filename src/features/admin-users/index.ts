/**
 * features/admin-users 公共出口（pages 只允许 import 本文件）
 */
export { default as AdminUsersTable } from "./components/AdminUsersTable.vue"
export { default as UserEditDialog } from "./components/UserEditDialog.vue"
export { default as UserFilterBar } from "./components/UserFilterBar.vue"
export { default as TempPasswordDialog } from "./components/TempPasswordDialog.vue"
export { useAdminUsers } from "./useAdminUsers"
export { useUsersRosterUsers, type UsersRosterUsersContext } from "./useUsersRosterUsers"
export { deleteUser, listUsers, patchUser, resetUserPassword } from "./api"
export type { AdminUser, AdminUsersPage, UserStatus, UserRole, UsersQuery, ApiResult } from "./api"
