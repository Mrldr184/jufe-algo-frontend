import { describe, expect, it } from "vitest"

import { markdownToPlainText, renderMarkdown } from "../markdown"

describe("Markdown 渲染（文化板块 R18/R20）", () => {
  it("空内容返回空串", () => {
    expect(renderMarkdown("")).toBe("")
    expect(renderMarkdown("   ")).toBe("")
  })

  it("渲染 Markdown 文本，且不输出脚本/事件处理器", () => {
    const html = renderMarkdown(
      "# 标题\n\n**粗体** <script>alert(1)</script> <img src=x onerror=alert(2)>",
    )
    expect(html).not.toContain("<script")
    expect(html).not.toContain("onerror")
    expect(html).toContain("标题")
    expect(html).toContain("粗体")
  })

  it("纯文本摘要去掉 Markdown 标记并截断", () => {
    expect(
      markdownToPlainText("## 题解\n\n- **思路**：动态规划 [链接](https://x)\n- 代码"),
    ).toContain("题解")
    expect(markdownToPlainText("a".repeat(50), 10)).toBe("aaaaaaaaaa…")
  })
})
