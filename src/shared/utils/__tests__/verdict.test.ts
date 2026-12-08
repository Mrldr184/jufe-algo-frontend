import { describe, expect, it } from "vitest"
import { isAcceptedStatus } from "@/shared/utils/verdict"

describe("isAcceptedStatus", () => {
  it("识别后端统一后的 AC 与历史兼容值（BIZ-01）", () => {
    const accepted = ["AC", "ac", " AC ", "OK", "ok", "Accepted", "ACCEPTED", "答案正确", "通过"]
    accepted.forEach((status) => {
      expect(isAcceptedStatus(status), status).toBe(true)
    })
  })

  it("非 AC 状态返回 false", () => {
    const rejected = [
      "WA",
      "Wrong Answer",
      "TLE",
      "CE",
      "RE",
      "MLE",
      "答案错误",
      "编译错误",
      "unaccepted",
      "PENDING",
    ]
    rejected.forEach((status) => {
      expect(isAcceptedStatus(status), status).toBe(false)
    })
  })

  it("空值与非字符串输入安全返回 false", () => {
    ;[null, undefined, "", "   ", 0, 1, {}, []].forEach((value) => {
      expect(isAcceptedStatus(value)).toBe(false)
    })
  })
})
