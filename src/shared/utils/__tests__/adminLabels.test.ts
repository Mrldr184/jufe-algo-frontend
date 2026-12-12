import { describe, expect, it } from "vitest"
import {
  classStatusText,
  classTypeText,
  rosterKindText,
  rosterStatusText,
  rosterStatusTone,
  statusText,
  statusTone,
} from "../adminLabels"

describe("后台枚举文案（W2-18）", () => {
  it("用户状态", () => {
    expect(statusText("ACTIVE")).toBe("正常")
    expect(statusText("DISABLED")).toBe("已禁用")
    expect(statusText("WHATEVER")).toBe("WHATEVER")
    expect(statusTone("ACTIVE")).toBe("ok")
    expect(statusTone("DISABLED")).toBe("bad")
    expect(statusTone("LEFT")).toBe("wait")
    expect(statusTone(undefined)).toBe("none")
  })

  it("班级类型/状态", () => {
    expect(classTypeText("ADMIN")).toBe("行政班")
    expect(classTypeText("ELECTIVE")).toBe("选课班")
    expect(classStatusText("ACTIVE")).toBe("在用")
    expect(classStatusText("ARCHIVED")).toBe("已归档")
  })

  it("名单类型/导入状态", () => {
    expect(rosterKindText("ADMIN")).toBe("行政班名单")
    expect(rosterKindText("ELECTIVE")).toBe("选课班名单")
    expect(rosterStatusText("SUCCEEDED")).toBe("成功")
    expect(rosterStatusText("FAILED")).toBe("失败")
    expect(rosterStatusTone("SUCCEEDED")).toBe("ok")
    expect(rosterStatusTone("FAILED")).toBe("bad")
  })
})
