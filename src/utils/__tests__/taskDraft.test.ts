import { describe, expect, it } from "vitest"

import {
  createTaskItemDraft,
  taskItemDraftToInput,
  taskItemsToDrafts,
  taskTargetDraftToInput,
  validateTaskBasic,
  validateTaskItemDrafts,
  validateTaskTargetDrafts,
  type TaskItemDraft,
} from "../taskDraft"

const problemDraft = (patch: Partial<TaskItemDraft> = {}): TaskItemDraft => ({
  ...createTaskItemDraft("problem"),
  problemKey: "P1001",
  ...patch,
})

const countDraft = (targetCount = "5"): TaskItemDraft => ({
  ...createTaskItemDraft("count"),
  targetCount,
})

const manualDraft = (patch: Partial<TaskItemDraft> = {}): TaskItemDraft => ({
  ...createTaskItemDraft("manual"),
  manualTitle: "完成作业",
  ...patch,
})

describe("任务表单草稿（spec §8.2 / §8.3）", () => {
  it("三类草稿转后端字段：只提交对应类型字段", () => {
    expect(
      taskItemDraftToInput(problemDraft({ problemName: "  A+B  ", problemUrl: " https://x " })),
    ).toEqual({
      itemType: "problem",
      platform: "CodeForces",
      problemKey: "P1001",
      problemName: "A+B",
      problemUrl: "https://x",
    })
    expect(taskItemDraftToInput(countDraft(" 8 "))).toEqual({ itemType: "count", targetCount: 8 })
    expect(taskItemDraftToInput(manualDraft({ manualDesc: " 线下 " }))).toEqual({
      itemType: "manual",
      manualTitle: "完成作业",
      manualDesc: "线下",
    })
  })

  it("详情 items 回填草稿（编辑任务）", () => {
    const drafts = taskItemsToDrafts([
      {
        itemType: "problem",
        platform: "LuoGu",
        problemKey: "P1001",
        problemName: "A+B",
        targetCount: 0,
      },
      { itemType: "count", targetCount: 5 },
      { itemType: "manual", manualTitle: "作业", manualDesc: "说明" },
    ])
    expect(drafts.map((item) => item.itemType)).toEqual(["problem", "count", "manual"])
    expect(drafts[0]?.platform).toBe("LuoGu")
    expect(drafts[1]?.targetCount).toBe("5")
    expect(drafts[2]?.manualTitle).toBe("作业")
  })

  it("目标草稿转后端入参时去掉展示字段", () => {
    expect(
      taskTargetDraftToInput({
        targetType: "class",
        targetId: 3,
        targetName: "软件 2401",
        members: 30,
      }),
    ).toEqual({ targetType: "class", targetId: 3 })
  })

  it("任务项校验：空 / 类型 / 指定题平台与题号 / 重复题 / 链接", () => {
    expect(validateTaskItemDrafts([], true)).toBe("请至少添加一个任务项")
    expect(validateTaskItemDrafts([problemDraft({ platform: "" })], true)).toBe(
      "第 1 项：指定题必须选择平台",
    )
    expect(
      validateTaskItemDrafts([problemDraft({ platform: "LeetCode", problemKey: "two-sum" })], true),
    ).toBe("第 1 项：力扣没有完整提交记录，只能用于刷题量或手动项")
    expect(validateTaskItemDrafts([problemDraft({ problemKey: " " })], true)).toBe(
      "第 1 项：指定题必须填写题号",
    )
    expect(
      validateTaskItemDrafts([problemDraft(), problemDraft({ problemName: "重复" })], true),
    ).toBe("第 2 项：同一道题不能重复添加")
    expect(validateTaskItemDrafts([problemDraft({ problemUrl: "ftp://x" })], true)).toBe(
      "第 1 项：题目链接必须以 http(s):// 开头",
    )
    expect(
      validateTaskItemDrafts([problemDraft({ problemUrl: "https://codeforces.com/1" })], true),
    ).toBe("")
  })

  it("任务项校验：刷题量必须 >0，手动项仅管理角色且标题必填", () => {
    expect(validateTaskItemDrafts([countDraft("0")], true)).toBe("第 1 项：刷题量目标必须大于 0")
    expect(validateTaskItemDrafts([countDraft("5")], true)).toBe("")
    expect(validateTaskItemDrafts([manualDraft()], false)).toBe("手动项只能由教师/助教/管理员创建")
    expect(validateTaskItemDrafts([manualDraft({ manualTitle: " " })], true)).toBe(
      "第 1 项：手动项必须填写标题",
    )
    expect(validateTaskItemDrafts([manualDraft()], true)).toBe("")
  })

  it("对象校验：至少一个、类型合法、ID 合法、不重复", () => {
    expect(validateTaskTargetDrafts([])).toBe("请选择至少一个布置对象")
    expect(validateTaskTargetDrafts([{ targetType: "class", targetId: 0 }])).toBe(
      "布置对象 ID 非法",
    )
    expect(validateTaskTargetDrafts([{ targetType: "group", targetId: 1 }])).toBe(
      "布置对象类型仅支持班级/团队/个人",
    )
    expect(
      validateTaskTargetDrafts([
        { targetType: "user", targetId: 1 },
        { targetType: "user", targetId: 1 },
      ]),
    ).toBe("同一个布置对象不能重复添加")
    expect(
      validateTaskTargetDrafts([
        { targetType: "class", targetId: 1 },
        { targetType: "team", targetId: 2 },
        { targetType: "user", targetId: 3 },
      ]),
    ).toBe("")
  })

  it("基本信息校验：标题 / 说明 / 时间窗（与后端一致）", () => {
    const base = { title: "任务", description: "", startAt: 100, dueAt: 200 }
    expect(validateTaskBasic({ ...base, title: " " })).toBe("任务标题不能为空")
    expect(validateTaskBasic({ ...base, title: "a".repeat(201) })).toBe("任务标题不能超过 200 字")
    expect(validateTaskBasic({ ...base, description: "a".repeat(5001) })).toBe(
      "任务说明不能超过 5000 字",
    )
    expect(validateTaskBasic({ ...base, startAt: 0 })).toBe("任务开始/截止时间不能为空")
    expect(validateTaskBasic({ ...base, dueAt: 100 })).toBe("截止时间必须晚于开始时间")
    expect(validateTaskBasic({ ...base, dueAt: 100 + 366 * 24 * 60 * 60 + 1 })).toBe(
      "任务时间跨度不能超过 366 天",
    )
    expect(validateTaskBasic({ ...base, dueAt: 100 + 366 * 24 * 60 * 60 })).toBe("")
  })
})
