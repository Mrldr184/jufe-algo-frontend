import { describe, expect, it } from "vitest"

import { markdownToPlainText, renderMarkdown, withLazyImages } from "../markdown"

describe("Markdown 渲染（文化板块 R18/R20）", () => {
  it("空内容返回空串", () => {
    expect(renderMarkdown("")).toBe("")
    expect(renderMarkdown("   ")).toBe("")
  })

  it("渲染 Markdown 文本，且不输出脚本/事件处理器", () => {
    const title = "标题"
    const bold = "粗体"
    const html = renderMarkdown(
      `# ${title}\n\n**${bold}** <script>alert(1)</script> <img src=x onerror=alert(2)>`,
    )
    expect(html).not.toContain("<script")
    expect(html).not.toContain("onerror")
    expect(html).toContain(title)
    expect(html).toContain(bold)
  })

  it("正文图片补懒加载属性，但不改尺寸（比例交给 CSS）", () => {
    const html = withLazyImages('<p><img src="a.png" alt="图"></p>')
    expect(html).toContain('loading="lazy"')
    expect(html).toContain('decoding="async"')
    // 尺寸属性一个都不加：加了会和原图比例打架
    expect(html).not.toMatch(/<img[^>]*\s(width|height)=/)
    // 幂等：已经带 loading 的保持原样，不会重复插入
    const twice = withLazyImages(html)
    expect(twice).toBe(html)
    expect(twice.match(/loading=/g)).toHaveLength(1)
  })

  it("纯文本摘要去掉 Markdown 标记并截断", () => {
    expect(markdownToPlainText("## 题解\n\n- **思路**：动态规划 [链接](https://x)\n- 代码")).toBe(
      "题解 思路 ：动态规划 链接 代码",
    )
    expect(markdownToPlainText("a".repeat(50), 10)).toBe("aaaaaaaaaa…")
  })
})
