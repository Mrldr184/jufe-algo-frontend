// =============================================================================
// packages/userscript/src/config.ts — 构建期注入的运行时常量
//
// 单一配置源是 packages/userscript/package.json：
//   · version              → banner 的 @version + 请求体里的 client_version
//   · userscript.apiOrigin → 默认 API 基址 + banner 的 @namespace/@updateURL/@connect
//
// build.mjs 用 esbuild define 注入这两个值（不把 package.json 打进产物）。
// 因此本包只能经 build.mjs 构建：绕过 define 自行打包会在加载时报未定义。
// =============================================================================

/** 由 build.mjs 注入：生产 API 基址（origin 形式，无尾部斜杠）。 */
declare const __JUFE_API_ORIGIN__: string

/** 由 build.mjs 注入：脚本版本（= package.json version）。 */
declare const __JUFE_USERSCRIPT_VERSION__: string

/**
 * 默认 API 基址。下一块的 GM_* 设置面板可覆盖（《数据从哪里来》 的部署可迁移要求），
 * 本块只保留默认值，不做任何持久化。
 */
export const DEFAULT_API_ORIGIN: string = __JUFE_API_ORIGIN__

/** 脚本版本：只用于排障与版本闸门，不参与鉴权。 */
export const USERSCRIPT_VERSION: string = __JUFE_USERSCRIPT_VERSION__
