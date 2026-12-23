/**
 * 油猴脚本安装页（P09）的展示常量与站内产物读取 —— 唯一真相源。
 *
 * 版本事实来源：
 * - 源码包版本 = packages/userscript/package.json 的 version（当前 0.4.4）；
 * - 公开安装产物 = public/userscript/jufe-algo-sync.user.js（由源码 --release 生成，当前 0.4.4；
 *   新协议要求脚本 ≥ 0.2.0，见 packages/userscript/README.md「版本与最低支持」）；
 * - 插件协议版本 = packages/userscript/src/protocol.ts 的 PLUGIN_PROTOCOL_VERSION（当前 1）。
 *
 * 本文件**不写站点 IP / 域名**：下载链接用站内相对路径，API 基址由脚本构建时注入并可被
 * GM 键覆盖（《数据从哪里来》 部署可迁移），页面不重复一份地址。
 */

import { PLUGIN_PLATFORMS, PLUGIN_SITE_ORIGINS, platformLabelOf } from "@/shared/oj/catalog"

/** 仓库内源码包版本（packages/userscript/package.json） */
export const USERSCRIPT_SOURCE_VERSION = "0.4.4"

/** 新协议最低支持的脚本版本（0.1.5 只对接旧端点，无法在新协议下授权） */
export const USERSCRIPT_MIN_SUPPORTED_VERSION = "0.2.0"

/** 当前 public/ 下公开安装产物的版本（由源码 --release 生成） */
export const USERSCRIPT_PUBLIC_VERSION = "0.4.4"

/** 插件协议版本（X-Plugin-Protocol-Version） */
export const USERSCRIPT_PROTOCOL_VERSION = 1

/** 站内安装/更新地址（相对路径，避免写死域名/IP） */
export const USERSCRIPT_DOWNLOAD_PATH = "/userscript/jufe-algo-sync.user.js"
export const USERSCRIPT_META_PATH = "/userscript/jufe-algo-sync.meta.js"

/**
 * 读安装产物的原文，供「手动装脚本」时复制。
 *
 * 这是取本站静态产物，不是 API 请求：shared/api/client 只承载 openapi-fetch 契约请求，
 * 文本产物没有对应契约，所以在这里用浏览器 fetch 并单独豁免分层规则的 fetch 禁令。
 * 禁缓存：手动粘贴的必须是当前版本，不能拿浏览器缓存里的旧脚本充数。
 */
export const fetchUserscriptSource = async (): Promise<string> => {
  // eslint-disable-next-line no-restricted-globals -- 取静态产物文本，非 API 请求
  const response = await fetch(USERSCRIPT_DOWNLOAD_PATH, { cache: "no-store" })
  if (!response.ok) throw new Error(`userscript source ${response.status}`)
  const source = await response.text()
  // 静态文件缺失时 SPA 会兜底成 index.html：头部不对就不复制，免得把页面贴进篡改猴
  if (!source.startsWith("// ==UserScript==")) throw new Error("userscript source invalid")
  return source
}

/** 支持平台（脚本 @match 白名单）：键/顺序/站点来自共享协议，展示名来自平台目录 */
export const USERSCRIPT_PLATFORMS = PLUGIN_PLATFORMS.map((key) => ({
  key,
  label: platformLabelOf(key),
  hosts: PLUGIN_SITE_ORIGINS[key].map((origin) => new URL(origin).hostname).join(" / "),
}))
