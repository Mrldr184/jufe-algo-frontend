/**
 * 公告编辑器纯函数（不依赖 DOM，便于单测）。
 *
 * 后台公告编辑框是裸 HTML textarea：工具条只做"改字符串 + 重新定位光标"。
 * 页面组件负责取得选区、调用这些函数并把结果写回 textarea。
 */

export interface EditorSelection {
  value: string
  selectionStart: number
  selectionEnd: number
}

/** 把用户输入放进 HTML 属性时先转义，避免拼出坏标签。 */
const escapeAttribute = (value: string): string =>
  value.replace(/&/g, "&amp;").replace(/"/g, "&quot;")

/** 夹住非法选区，防止越界切片。 */
const normalizeRange = (value: string, start: number, end: number): [number, number] => {
  const length = value.length
  const from = Math.min(Math.max(Number.isFinite(start) ? start : 0, 0), length)
  const to = Math.min(Math.max(Number.isFinite(end) ? end : from, from), length)
  return [from, to]
}

/** 行内标签（b/i/u/s/h3 等）：选中内容包进标签；无选中时插入空标签并定位光标。 */
export function insertInlineTag(
  value: string,
  start: number,
  end: number,
  tag: string,
): EditorSelection {
  const [from, to] = normalizeRange(value, start, end)
  const selected = value.slice(from, to)
  const open = `<${tag}>`
  const close = `</${tag}>`
  const replacement = `${open}${selected}${close}`
  return {
    value: value.slice(0, from) + replacement + value.slice(to),
    selectionStart: from + open.length,
    selectionEnd: from + open.length + selected.length,
  }
}

/** 插入换行 <br>；textarea 里的裸换行在 HTML 中会塌掉，必须用标签。 */
export function insertLineBreak(value: string, start: number, end: number): EditorSelection {
  const [from, to] = normalizeRange(value, start, end)
  const replacement = "<br>"
  const caret = from + replacement.length
  return {
    value: value.slice(0, from) + replacement + value.slice(to),
    selectionStart: caret,
    selectionEnd: caret,
  }
}

/**
 * 插入段落 <p>…</p>。
 * 选中多行纯文本时按行拆成多个段落，用于把纯文本公告整理成 HTML。
 */
export function insertParagraph(value: string, start: number, end: number): EditorSelection {
  const [from, to] = normalizeRange(value, start, end)
  const selected = value.slice(from, to)
  const lines = selected
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0)

  let replacement: string
  let caret: number
  if (lines.length > 1) {
    replacement = lines.map((line) => `<p>${line}</p>`).join("\n")
    caret = from + replacement.length
  } else {
    const text = lines[0] ?? ""
    replacement = `<p>${text}</p>`
    caret = from + "<p>".length + text.length
  }
  return {
    value: value.slice(0, from) + replacement + value.slice(to),
    selectionStart: caret,
    selectionEnd: caret,
  }
}

/**
 * 插入有序 / 无序列表。
 * - 选中多行：每行包一个 <li>，再包上 <ol>/<ul>；
 * - 无选中：插入空列表，光标落在第一个 <li> 内。
 */
export function insertList(
  value: string,
  start: number,
  end: number,
  tag: "ol" | "ul",
): EditorSelection {
  const [from, to] = normalizeRange(value, start, end)
  const selected = value.slice(from, to)
  const lines = selected
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0)

  const open = `<${tag}>`
  const close = `</${tag}>`
  const items = lines.length > 0 ? lines : [""]
  const body = items.map((line) => `  <li>${line}</li>`).join("\n")
  const replacement = `${open}\n${body}\n${close}`

  let caret: number
  if (lines.length === 0) {
    // 光标放进第一个 <li> 内，方便直接输入第一步。
    caret = from + replacement.indexOf("<li>") + "<li>".length
  } else {
    caret = from + replacement.length
  }
  return {
    value: value.slice(0, from) + replacement + value.slice(to),
    selectionStart: caret,
    selectionEnd: caret,
  }
}

/** 插入链接；选中文字作为链接文字，未选中时用"链接文字"占位。 */
export function insertLink(
  value: string,
  start: number,
  end: number,
  url: string,
): EditorSelection {
  const [from, to] = normalizeRange(value, start, end)
  const selected = value.slice(from, to) || "链接文字"
  const href = escapeAttribute(url.trim() || "https://")
  const replacement = `<a href="${href}">${selected}</a>`
  const caret = from + replacement.length
  return {
    value: value.slice(0, from) + replacement + value.slice(to),
    selectionStart: caret,
    selectionEnd: caret,
  }
}
