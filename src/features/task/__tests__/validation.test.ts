/**
 * 任务表单校验（标题/窗口/items 上限/力扣禁选）。
 */
import { describe, expect, it } from "vitest"
import { validateTaskDraft, type TaskDraft } from "../validation"

const base = (patch: Partial<TaskDraft> = {}): TaskDraft => ({
  title: "第 12 周训练任务",
  description: "完成指定题",
  startAt: "2026-12-01T08:00",
  dueAt: "2026-12-15T23:59",
  targets: [{ type: "USER", target_id: "01930000-0000-7000-8000-000000000001" }],
  items: [
    {
      type: "PROBLEM",
      platform: "CODEFORCES",
      problem_key: "1900A",
      problem_name: "测试题",
      problem_url: "https://codeforces.com/problemset/problem/1900/A",
    },
  ],
  ...patch,
})

describe("任务表单校验（W4-10 / R-W4-12）", () => {
  it("合法草稿：request 生成 RFC3339 UTC 时间与按顺序的 items", () => {
    const result = validateTaskDraft(
      base({
        items: [
          { type: "COUNT", target_count: 10 },
          { type: "MANUAL", manual_title: "课堂签到", manual_desc: "线下" },
        ],
      }),
    )
    expect(result.valid).toBe(true)
    expect(result.request?.start_at).toBe("2026-12-01T00:00:00.000Z")
    expect(result.request?.due_at).toBe("2026-12-15T15:59:00.000Z")
    expect(result.request?.items).toHaveLength(2)
    expect(result.request?.items[0]).toMatchObject({ type: "COUNT", sort: 0, target_count: 10 })
    expect(result.request?.items[1]).toMatchObject({
      type: "MANUAL",
      sort: 1,
      manual_title: "课堂签到",
    })
  })

  it("标题：空 / 超 200 都拦截", () => {
    expect(validateTaskDraft(base({ title: "   " })).fieldErrors.title).toContain("不能为空")
    expect(validateTaskDraft(base({ title: "a".repeat(201) })).fieldErrors.title).toContain("200")
  })

  it("时间窗：due 必须晚于 start 且跨度 ≤366 天", () => {
    const reversed = validateTaskDraft(base({ dueAt: "2026-11-30T08:00" }))
    expect(reversed.valid).toBe(false)
    expect(reversed.fieldErrors.dueAt).toContain("晚于")

    const tooLong = validateTaskDraft(base({ dueAt: "2027-12-03T08:00" }))
    expect(tooLong.valid).toBe(false)
    expect(tooLong.fieldErrors.dueAt).toContain("366")
  })

  it("targets：至少 1 个、不能重复、最多 50 个", () => {
    expect(validateTaskDraft(base({ targets: [] })).fieldErrors.targets).toContain("至少")
    const target = { type: "USER" as const, target_id: "u1" }
    expect(validateTaskDraft(base({ targets: [target, target] })).fieldErrors.targets).toContain(
      "重复",
    )
    const many = Array.from({ length: 51 }, (_, i) => ({
      type: "USER" as const,
      target_id: "u" + i,
    }))
    expect(validateTaskDraft(base({ targets: many })).fieldErrors.targets).toContain("50")
  })

  it("items：至少 1 个、最多 50 个", () => {
    expect(validateTaskDraft(base({ items: [] })).fieldErrors.items).toContain("至少")
    const many = Array.from({ length: 51 }, () => ({ type: "COUNT" as const, target_count: 1 }))
    expect(validateTaskDraft(base({ items: many })).fieldErrors.items).toContain("50")
  })

  it("指定题：平台白名单（力扣禁选）+ key 必填", () => {
    const leetcode = validateTaskDraft(
      base({ items: [{ type: "PROBLEM", platform: "LEETCODE", problem_key: "two-sum" }] }),
    )
    expect(leetcode.valid).toBe(false)
    expect(leetcode.itemErrors[0]).toContain("力扣不能指定题")

    const noKey = validateTaskDraft(
      base({ items: [{ type: "PROBLEM", platform: "LUOGU", problem_key: " " }] }),
    )
    expect(noKey.valid).toBe(false)
    expect(noKey.itemErrors[0]).toContain("题目 key")

    const ok = validateTaskDraft(
      base({ items: [{ type: "PROBLEM", platform: "LUOGU", problem_key: "P1001" }] }),
    )
    expect(ok.valid).toBe(true)
  })

  it("计题数 1..10000；人工题标题必填", () => {
    expect(
      validateTaskDraft(base({ items: [{ type: "COUNT", target_count: 0 }] })).itemErrors[0],
    ).toContain("1..10000")
    expect(
      validateTaskDraft(base({ items: [{ type: "COUNT", target_count: 10001 }] })).itemErrors[0],
    ).toContain("1..10000")
    expect(
      validateTaskDraft(base({ items: [{ type: "MANUAL", manual_title: " " }] })).itemErrors[0],
    ).toContain("人工题标题")
  })
})
