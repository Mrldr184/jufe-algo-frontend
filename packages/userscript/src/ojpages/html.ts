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
