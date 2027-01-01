/**
 * features/auth 公共出口（pages 只允许 import 本文件）。
 * 边界规则见 eslint.config.js 的 no-restricted-imports。
 * 会话 store 在 shared/stores/auth，这里不转导出：应用壳只需要 store，经桶导入会把
 * 登录/注册表单一并拉进入口 chunk。
 */
export { default as AuthBrand } from "./components/AuthBrand.vue"
export { default as LoginForm } from "./components/LoginForm.vue"
export { default as ClaimForm } from "./components/ClaimForm.vue"
export { default as TeacherRegisterForm } from "./components/TeacherRegisterForm.vue"
export { default as ChangePasswordCard } from "./components/ChangePasswordCard.vue"
export { claimRegister, teacherRegister, changePassword } from "./api"
export type { UserSummary, ApiResult } from "./api"
