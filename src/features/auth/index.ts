/**
 * features/auth 公共出口（pages 只允许 import 本文件）。
 * 边界规则见 eslint.config.js 的 no-restricted-imports。
 */
export { default as AuthBrand } from "./components/AuthBrand.vue"
export { default as LoginForm } from "./components/LoginForm.vue"
export { default as ClaimForm } from "./components/ClaimForm.vue"
export { default as TeacherRegisterForm } from "./components/TeacherRegisterForm.vue"
export { default as ChangePasswordCard } from "./components/ChangePasswordCard.vue"
export {
  claimRegister,
  teacherRegister,
  changePassword,
  createSession,
  getSession,
  deleteSession,
} from "./api"
export type { UserSummary, ApiResult } from "./api"
export {
  useAuthStore,
  landingPathFor,
  safeRedirect,
  installAuthClientHooks,
  LOGIN_PATH,
  PROFILE_PATH,
  type UserRole,
} from "./useAuthStore"
