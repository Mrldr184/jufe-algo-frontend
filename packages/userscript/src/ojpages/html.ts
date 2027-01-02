// =============================================================================
// packages/userscript/src/ojpages/html.ts — HTML 文本解码与账号名比较
//
// 职责：解码 HTML 实体 / 标签取纯文本 / 安全 URL 解码 / 跨平台账号名比较。
// 不负责：整页解析（各平台 parser 负责）、网络与错误分类。
// 依赖：无（纯字符串工具）。
// 约束：不依赖 DOM，Node 测试环境与浏览器行为一致；URL 解码失败保留原串不抛错。
// =============================================================================
// 页面 HTML 文本解码与跨平台账号名比较。

export function decodeHtmlEntities(value: string): string {
  const codePoint = (code: number, whole: string): string =>
    Number.isInteger(code) && code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole
  return value
    .replace(/&nbsp;/gi, " ")
    .replace(/&#x([0-9a-f]+);/gi, (whole, hex: string) =>
      codePoint(Number.parseInt(hex, 16), whole),
    )
    .replace(/&#(d+);/g, (whole, decimal: string) => codePoint(Number.parseInt(decimal, 10), whole))
    .replace(/&apos;|&#39;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&amp;/gi, "&")
}

export function safeDecodeUriComponent(value: string): string {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

export function htmlText(value: string): string {
  return decodeHtmlEntities(value.replace(/<[^>]*>/g, " "))
    .replace(/\u00a0/g, " ")
    .replace(/\s+/g, " ")
    .trim()
}

/** 保留用户名内部空白的文本提取（用于 span.uoj-username）。 */
export function htmlRawText(value: string): string {
  return decodeHtmlEntities(value.replace(/<[^>]*>/g, " "))
    .replace(/\u00a0/g, " ")
    .trim()
}
/** QOJ 用户名区分大小写的兜底：先精确，再忽略大小写（登录名展示大小写可能与链接不同）。 */
export function sameQojUsername(left: string, right: string): boolean {
  const a = left.trim()
  const b = right.trim()
  return a === b || a.toLowerCase() === b.toLowerCase()
}
