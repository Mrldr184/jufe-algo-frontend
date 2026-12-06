import { describe, expect, it } from "vitest"
import {
  MAX_PASTE_LINES,
  dedupeRows,
  errorCodeToMessage,
  parseLocalProblemLink,
  pasteRowErrorText,
  splitLines,
  toPasteRows,
  type ResolvedItem,
} from "../problemPaste"

const resolved = (patch: Partial<ResolvedItem> = {}): ResolvedItem => ({
  raw: "https://codeforces.com/problemset/problem/1850/A",
  ok: true,
  platform: "CodeForces",
  problemKey: "1850A",
  problemName: "To My Critics",
  problemUrl: "https://codeforces.com/problemset/problem/1850/A",
  known: true,
  mySolved: false,
  solvers: 0,
  source: "url",
  errorCode: "",
  errorMessage: "",
  ...patch,
})

describe("problemPaste.splitLines", () => {
  it("按行拆分、trim、去空行并保持顺序去重", () => {
    expect(splitLines("  https://a/1  \n\nhttps://a/2\r\n https://a/1 ")).toEqual([
      "https://a/1",
      "https://a/2",
    ])
    expect(splitLines("")).toEqual([])
    expect(splitLines("   \n\t\n")).toEqual([])
  })

  it("不做 20 行截断（截断由调用方按 MAX_PASTE_LINES 处理）", () => {
    const lines = Array.from({ length: 25 }, (_, index) => "https://qoj.ac/problem/" + index)
    expect(splitLines(lines.join("\n"))).toHaveLength(25)
    expect(MAX_PASTE_LINES).toBe(20)
  })
})

describe("problemPaste.toPasteRows", () => {
  it("成功行默认勾选、失败行不可勾选，key 稳定唯一", () => {
    const rows = toPasteRows([
      resolved(),
      resolved({ ok: false, problemKey: "", errorCode: "LINK_NOT_PROBLEM" }),
    ])
    expect(rows).toHaveLength(2)
    expect(rows[0]?.selected).toBe(true)
    expect(rows[1]?.selected).toBe(false)
    expect(rows[0]?.key).not.toBe(rows[1]?.key)
    expect(rows[0]?.duplicate).toBe(false)
  })

  it("空数组/非法输入返回空数组", () => {
    expect(toPasteRows([])).toEqual([])
    expect(toPasteRows(null as unknown as ResolvedItem[])).toEqual([])
  })
})

describe("problemPaste.dedupeRows", () => {
  it("与任务里已有题目重复时标记 duplicate 且不可勾选（平台大小写/空白不敏感）", () => {
    const rows = toPasteRows([resolved()])
    const deduped = dedupeRows(rows, [
      { itemType: "problem", platform: " codeforces ", problemKey: " 1850a " },
    ])
    expect(deduped[0]?.duplicate).toBe(true)
    expect(deduped[0]?.selected).toBe(false)
  })

  it("忽略非指定题的已有项与其他平台的同题号", () => {
    const rows = toPasteRows([resolved()])
    expect(
      dedupeRows(rows, [{ itemType: "count", platform: "CodeForces", problemKey: "1850A" }])[0]
        ?.duplicate,
    ).toBe(false)
    expect(
      dedupeRows(rows, [{ itemType: "problem", platform: "LuoGu", problemKey: "1850A" }])[0]
        ?.duplicate,
    ).toBe(false)
  })

  it("本次解析结果内部重复只保留第一条可勾选，失败行始终不可勾选", () => {
    const rows = toPasteRows([
      resolved(),
      resolved({ raw: "dup" }),
      resolved({ ok: false, problemKey: "" }),
    ])
    const deduped = dedupeRows(rows)
    expect(deduped[0]?.duplicate).toBe(false)
    expect(deduped[1]?.duplicate).toBe(true)
    expect(deduped[1]?.selected).toBe(false)
    expect(deduped[2]?.duplicate).toBe(false)
    expect(deduped[2]?.selected).toBe(false)
  })
})

describe("problemPaste.errorCodeToMessage / pasteRowErrorText", () => {
  it("已知错误码给中文文案，未知错误码返回空串（大小写不敏感）", () => {
    expect(errorCodeToMessage("LINK_EMPTY")).toBe("链接为空")
    expect(errorCodeToMessage("link_not_url")).toBe("不是有效的链接")
    expect(errorCodeToMessage("LINK_NOT_OJ")).toContain("不是支持的 OJ 链接")
    expect(errorCodeToMessage("LINK_NOT_PROBLEM")).toContain("不是题目页")
    expect(errorCodeToMessage("LINK_AMBIGUOUS")).toContain("多道题")
    expect(errorCodeToMessage("RATE_LIMITED")).toContain("解析太频繁")
    expect(errorCodeToMessage("METADATA_UNAVAILABLE")).toContain("暂不可用")
    expect(errorCodeToMessage("SOMETHING_NEW")).toBe("")
  })

  it("预览行失败文案：错误码优先，其次后端 errorMessage，最后兜底", () => {
    expect(pasteRowErrorText({ errorCode: "LINK_NOT_URL", errorMessage: "后端原始文案" })).toBe(
      "不是有效的链接",
    )
    expect(pasteRowErrorText({ errorCode: "UNKNOWN", errorMessage: " 后端原始文案 " })).toBe(
      "后端原始文案",
    )
    expect(pasteRowErrorText({ errorCode: "", errorMessage: "" })).toBe("解析失败")
  })
})

describe("problemPaste.parseLocalProblemLink", () => {
  it("识别 CodeForces problemset / contest 链接并归一题号", () => {
    expect(parseLocalProblemLink("https://codeforces.com/problemset/problem/1679/B")).toEqual({
      platform: "CodeForces",
      problemKey: "1679B",
      problemUrl: "https://codeforces.com/problemset/problem/1679/B",
    })
    expect(
      parseLocalProblemLink("https://codeforces.com/contest/1850/problem/A?x=1").problemKey,
    ).toBe("1850A")
  })

  it("识别洛谷 / QOJ / 牛客 / AtCoder 题目页链接", () => {
    expect(parseLocalProblemLink("https://www.luogu.com.cn/problem/P1001")).toMatchObject({
      platform: "LuoGu",
      problemKey: "P1001",
    })
    expect(parseLocalProblemLink("https://qoj.ac/problem/1/")).toMatchObject({
      platform: "QOJ",
      problemKey: "1",
    })
    expect(parseLocalProblemLink("https://ac.nowcoder.com/acm/problem/21301")).toMatchObject({
      platform: "NowCoder",
      problemKey: "21301",
    })
    expect(
      parseLocalProblemLink("https://atcoder.jp/contests/abc372/tasks/abc372_c"),
    ).toMatchObject({ platform: "AtCoder", problemKey: "abc372_c" })
  })

  it("非链接 / 非题目页 / 多行 / 力扣一律返回 null（不打断默认粘贴）", () => {
    expect(parseLocalProblemLink("P1001")).toBeNull()
    expect(parseLocalProblemLink("https://codeforces.com/")).toBeNull()
    expect(parseLocalProblemLink("https://leetcode.cn/problems/two-sum/")).toBeNull()
    expect(parseLocalProblemLink("https://qoj.ac/problem/1\nhttps://qoj.ac/problem/2")).toBeNull()
    expect(parseLocalProblemLink("   ")).toBeNull()
  })
})
