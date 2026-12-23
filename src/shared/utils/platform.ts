/**
 * 平台展示口径的稳定入口（全站唯一目录实现在 src/shared/oj/catalog.ts）。
 *
 * 平台键统一为契约里的 UPPER_SNAKE（PLATFORM_ORDER_UPPER / OJ_PLATFORM_CODES），
 * 不再兼容旧的 TitleCase 键，也不在这里另存任何映射或顺序。
 */
export {
  OJ_PLATFORM_CATALOG,
  OJ_PLATFORM_CODES,
  PLATFORM_ORDER_UPPER,
  PLUGIN_PLATFORMS,
  PLUGIN_PLATFORM_LIST_TEXT,
  PLUGIN_SITE_ORIGINS,
  asPluginPlatform,
  getOjPlatform,
  isPluginPlatform,
  platformColorVarOf,
  platformDescriptionOf,
  platformLabelOf,
  pluginPlatformLabel,
} from "@/shared/oj/catalog"
export type {
  OjPlatformCode,
  OjPlatformLegacyName,
  OjPlatformPresentation,
  PluginPlatform,
} from "@/shared/oj/catalog"
