// =============================================================================
// packages/userscript/src/config.ts — 构建期注入的运行时常量
//
// 职责：导出 build.mjs 用 esbuild define 注入的默认 API 基址与脚本版本。
// 不负责：读写配置（运行时覆盖在 index.ts 的 resolveApiOrigin）、网络与存储。
// 依赖：仅构建期 define（__JUFE_API_ORIGIN__ / __JUFE_USERSCRIPT_VERSION__）。
// 约束：单一配置源是 packages/userscript/package.json；本包只能经 build.mjs 构建，
//       绕过 define 自行打包会在加载时报未定义。
// =============================================================================

/** 由 build.mjs 注入：生产 API 基址（origin 形式，无尾部斜杠）。 */
declare const __JUFE_API_ORIGIN__: string

/** 由 build.mjs 注入：脚本版本（= package.json version）。 */
declare const __JUFE_USERSCRIPT_VERSION__: string

/**
 * 默认 API 基址。运行时可由 GM 键 jufe-algo.api-origin 覆盖（部署迁移用），
 * 本模块只保留构建注入的默认值，不做任何持久化。
 */
export const DEFAULT_API_ORIGIN: string = __JUFE_API_ORIGIN__

/** 脚本版本：只用于排障与版本闸门，不参与鉴权。 */
export const USERSCRIPT_VERSION: string = __JUFE_USERSCRIPT_VERSION__
