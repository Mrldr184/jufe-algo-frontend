/**
 * features/auth 公共出口（pages 只允许 import 本文件）。
 * 边界规则见 eslint.config.js 的 no-restricted-imports。
 */
export { default as AuthBrand } from "./components/AuthBrand.vue"
export {
  useAuthStore,
  landingPathFor,
  safeRedirect,
  installAuthClientHooks,
  LOGIN_PATH,
  type UserRole,
  type UserSummary,
} from "@/shared/stores/auth"
