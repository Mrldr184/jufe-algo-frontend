/**
 * Markdown 渲染（二期文化板块，spec §9 / R18/R20）。
 *
 * 后端只存 Markdown 源，前端用 marked 渲染后必须经 DOMPurify 清洗再交给 v-html：
 *   DOMPurify.sanitize(marked.parse(md))
 * 额外禁止 iframe/form/内联 style 等文化文章不需要的高风险标签/属性。
 */

import DOMPurify from "dompurify"
import { marked } from "marked"

marked.setOptions({
  gfm: true,
  breaks: true,
})

const FORBID_TAGS = ["style", "iframe", "form", "input", "textarea", "select", "button", "object"]
const FORBID_ATTR = ["style"]

type PurifierLike = {
  sanitize: (html: string, options?: Record<string, unknown>) => string
}

/**
 * 取 DOMPurify 实例：浏览器里默认导出即实例；SSR/测试（无 window）下它是工厂函数，
 * 这里回退为保守的「去标签」实现，保证任何环境下都不会把未清洗的 HTML 交给 v-html。
 */
const XSS_PROBE = '<img src=x onerror="alert(1)"><script>alert(2)</script>'

/**
 * 取一个「确实会清洗」的 DOMPurify 实例。
 *
 * DOMPurify 依赖真实 DOM/jsdom；在 happy-dom 等测试运行时里它的 sanitize 可能是空操作
 * （原样返回）。用一个已知 XSS 样本做一次探测，清洗无效就视为不可用，走保守兜底
 * （宁可少渲染，也不把未清洗 HTML 交给 v-html）。
 */
const resolvePurifier = (): PurifierLike | null => {
  const candidate = DOMPurify as unknown as PurifierLike & {
    (window?: unknown): PurifierLike
  }
  let instance: PurifierLike | null = null
  if (candidate && typeof candidate.sanitize === "function") {
    instance = candidate
  } else if (typeof candidate === "function" && typeof window !== "undefined") {
    try {
      instance = candidate(window)
    } catch {
      instance = null
    }
  }
  if (!instance || typeof instance.sanitize !== "function") return null
  try {
    const probe = instance.sanitize(XSS_PROBE)
    if (/<script|onerror/i.test(probe)) return null
  } catch {
    return null
  }
  return instance
}

/** 无 DOM 环境下的保守兜底：直接去掉所有标签（宁可少渲染，也不输出未清洗 HTML） */
const stripHtml = (html: string): string => html.replace(/<[^>]*>/g, "")

/**
 * 给正文图片补 loading="lazy" / decoding="async"（只加属性，不动任何尺寸）。
 *
 * 尺寸交给 CSS：.md-body img 是 `max-width:100%; height:auto`，等比缩放由浏览器按
 * 内部比例算，不需要（也不该）在这里写 width/height —— 写了反而会和作者的原图比例打架。
 * 幂等：已经带 loading 的 <img> 原样保留。
 */
export const withLazyImages = (html: string): string =>
  html.replace(/<img\b(?![^>]*\bloading=)/gi, '<img loading="lazy" decoding="async"')

/** 渲染并清洗 Markdown；空内容返回空串 */
export const renderMarkdown = (markdown: string): string => {
  const source = String(markdown ?? "")
  if (!source.trim()) return ""
  const raw = marked.parse(source, { async: false }) as string
  const purifier = resolvePurifier()
  if (!purifier) return stripHtml(raw)
  // 属性注入放在清洗之后：只往已经干净的 HTML 里追加常量属性，不引入任何用户输入
  return withLazyImages(purifier.sanitize(raw, { FORBID_TAGS, FORBID_ATTR }))
}

/** 去除 Markdown 标记后的纯文本摘要（列表/预览兜底用，最多 maxLength 字符） */
export const markdownToPlainText = (markdown: string, maxLength = 160): string => {
  const source = String(markdown ?? "")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/[#>*_`~|-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
  if (source.length <= maxLength) return source
  return source.slice(0, maxLength) + "…"
}
