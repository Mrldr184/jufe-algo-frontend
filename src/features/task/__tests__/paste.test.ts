/**
 * W4-10：粘贴解析分类与 ≤20 行上限（纯函数，不依赖网络）。
 */
import { describe, expect, it } from "vitest"
import {
  buildPasteRows,
  classifyResolveFailure,
  mergePastedItems,
  pasteRowToItemInput,
  splitPasteLines,
} from "../paste"

describe("任务粘贴解析（W4-10 / 《任务》）", () => {
  it("按行拆分：忽略空行，≤20 行通过，>20 行 overflow 不静默截断", () => {
    const two = splitPasteLines("  https://a.example/1  \n\nhttps://a.example/2")
    expect(two.total).toBe(2)
    expect(two.lines).toEqual(["https://a.example/1", "https://a.example/2"])
    expect(two.overflow).toBe(0)

    const twenty = splitPasteLines(
      Array.from({ length: 20 }, (_, i) => "https://x/" + i).join("\n"),
    )
    expect(twenty.total).toBe(20)
    expect(twenty.overflow).toBe(0)

    const twentyOne = splitPasteLines(
      Array.from({ length: 21 }, (_, i) => "https://x/" + i).join("\n"),
    )
    expect(twentyOne.total).toBe(21)
    expect(twentyOne.lines).toHaveLength(20)
    expect(twentyOne.overflow).toBe(1)
  })

  it("错误码归类：空/非链接/非 OJ/非题目页/力扣/未找到", () => {
    expect(classifyResolveFailure("").code).toBe("LINK_EMPTY")
    expect(classifyResolveFailure("hello world").code).toBe("LINK_NOT_URL")
    expect(classifyResolveFailure("ftp://codeforces.com/problemset/problem/1/A").code).toBe(
      "LINK_NOT_URL",
    )
    expect(classifyResolveFailure("https://example.com/problem/1").code).toBe("LINK_NOT_OJ")
    expect(classifyResolveFailure("https://codeforces.com/contest/1900").code).toBe(
      "LINK_NOT_PROBLEM",
    )
    expect(classifyResolveFailure("https://ac.nowcoder.com/acm/contest/123").code).toBe(
      "LINK_NOT_PROBLEM",
    )
    expect(classifyResolveFailure("https://leetcode.com/problems/two-sum/").code).toBe(
      "LINK_UNSUPPORTED_PLATFORM",
    )
    expect(classifyResolveFailure("https://leetcode.cn/problems/two-sum/").code).toBe(
      "LINK_UNSUPPORTED_PLATFORM",
    )
    expect(classifyResolveFailure("https://codeforces.com/problemset/problem/1900/A").code).toBe(
      "PROBLEM_NOT_FOUND",
    )
  })

  it("响应逐行映射：成功可加入；力扣识别但不可加入；失败给客户端错误码", () => {
    const inputs = [
      "https://codeforces.com/problemset/problem/1900/A",
      "https://leetcode.cn/problems/two-sum/",
      "not-a-url",
    ]
    const rows = buildPasteRows(inputs, {
      items: [
        {
          input: inputs[0]!,
          recognized: true,
          platform: "CODEFORCES",
          problem_key: "1900A",
          problem_name: "测试题 A",
          url: "https://codeforces.com/problemset/problem/1900/A",
        },
        {
          input: inputs[1]!,
          recognized: true,
          platform: "LEETCODE",
          problem_key: "two-sum",
          problem_name: "两数之和",
          url: "https://leetcode.cn/problems/two-sum/",
        },
        {
          input: inputs[2]!,
          recognized: false,
          platform: null,
          problem_key: null,
          problem_name: null,
          url: null,
        },
      ],
    })

    expect(rows[0]).toMatchObject({ ok: true, addable: true, code: "", platform: "CODEFORCES" })
    expect(rows[1]).toMatchObject({ ok: true, addable: false, code: "LINK_UNSUPPORTED_PLATFORM" })
    expect(rows[2]).toMatchObject({ ok: false, addable: false, code: "LINK_NOT_URL" })
    expect(pasteRowToItemInput(rows[0]!)).toMatchObject({
      type: "PROBLEM",
      platform: "CODEFORCES",
      problem_key: "1900A",
    })
    expect(pasteRowToItemInput(rows[1]!)).toBeNull()
  })

  it("已识别的力扣/缺 key 行不能生成 PROBLEM 入参", () => {
    const rows = buildPasteRows(["https://codeforces.com/problemset/problem/1900/A"], {
      items: [
        {
          input: "x",
          recognized: true,
          platform: "CODEFORCES",
          problem_key: null,
          problem_name: null,
          url: null,
        },
      ],
    })
    expect(rows[0]?.code).toBe("METADATA_UNAVAILABLE")
    expect(rows[0]?.addable).toBe(false)
  })

  it("合并粘贴结果按平台+题号去重", () => {
    const existing = [{ platform: "CODEFORCES", problem_key: "1900A" }]
    const merged = mergePastedItems(existing, [
      { platform: "CODEFORCES", problem_key: "1900A" },
      { platform: "LUOGU", problem_key: "P1001" },
    ])
    expect(merged.items).toHaveLength(2)
    expect(merged.skipped).toBe(1)
  })
})
