import { describe, expect, it } from "vitest"

import {
  insertInlineTag,
  insertLineBreak,
  insertLink,
  insertList,
  insertParagraph,
} from "../bulletinEditor"

describe("bulletinEditor", () => {
  it("insertInlineTag 包裹选中文本", () => {
    const result = insertInlineTag("两个步骤", 0, 2, "b")
    expect(result.value).toBe("<b>两个</b>步骤")
    expect(result.selectionStart).toBe(3)
    expect(result.selectionEnd).toBe(5)
  })

  it("insertInlineTag 无选中时插入空标签并把光标放中间", () => {
    const result = insertInlineTag("", 0, 0, "h3")
    expect(result.value).toBe("<h3></h3>")
    expect(result.selectionStart).toBe(4)
    expect(result.selectionEnd).toBe(4)
  })

  it("insertList 把选中多行拆成有序列表", () => {
    const result = insertList("第一步\n第二步\n第三步", 0, 11, "ol")
    expect(result.value).toBe(
      "<ol>\n  <li>第一步</li>\n  <li>第二步</li>\n  <li>第三步</li>\n</ol>",
    )
    expect(result.selectionStart).toBe(result.value.length)
  })

  it("insertList 无选中时插入空列表且光标在第一个 li 内", () => {
    const result = insertList("", 0, 0, "ul")
    expect(result.value).toBe("<ul>\n  <li></li>\n</ul>")
    expect(result.selectionStart).toBe(11)
  })

  it("insertList 保留选区前后内容", () => {
    const result = insertList("前\n甲\n乙\n后", 2, 5, "ol")
    expect(result.value).toContain("前")
    expect(result.value).toContain("<li>甲</li>")
    expect(result.value).toContain("<li>乙</li>")
    expect(result.value.endsWith("后")).toBe(true)
  })

  it("insertParagraph 把多行纯文本拆成段落", () => {
    const result = insertParagraph("第一段\n第二段", 0, 7)
    expect(result.value).toBe("<p>第一段</p>\n<p>第二段</p>")
  })

  it("insertParagraph 包裹单行文本", () => {
    const result = insertParagraph("正文", 0, 2)
    expect(result.value).toBe("<p>正文</p>")
  })

  it("insertLineBreak 在光标处插入 br", () => {
    const result = insertLineBreak("ab", 1, 1)
    expect(result.value).toBe("a<br>b")
    expect(result.selectionStart).toBe(5)
  })

  it("insertLink 转义属性引号并保留选中文字", () => {
    const result = insertLink("教程", 0, 2, 'https://example.com/?a="b"')
    expect(result.value).toBe('<a href="https://example.com/?a=&quot;b&quot;">教程</a>')
    expect(result.selectionStart).toBe(result.value.length)
  })

  it("insertLink 无选中时使用占位文字", () => {
    const result = insertLink("", 0, 0, "https://example.com")
    expect(result.value).toBe('<a href="https://example.com">链接文字</a>')
  })

  it("选区越界时夹到合法范围", () => {
    const result = insertInlineTag("abc", 99, 120, "i")
    expect(result.value).toBe("abc<i></i>")
    expect(result.selectionStart).toBe(6)
  })
})
