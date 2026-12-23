import { describe, expect, it } from "vitest"
import { formatUserIdentity } from "../userIdentity"

describe("后台用户展示名", () => {
  it("姓名 + 用户名优先，只有用户名时原样兜底", () => {
    expect(formatUserIdentity("张三", "zhangsan")).toBe("张三 · @zhangsan")
    expect(formatUserIdentity("张三", "@zhangsan")).toBe("张三 · @zhangsan")
    expect(formatUserIdentity("", "zhangsan")).toBe("zhangsan")
    expect(formatUserIdentity("  ", "  zhangsan  ")).toBe("zhangsan")
    expect(formatUserIdentity("张三", "")).toBe("张三")
  })

  it("无用户信息使用明确兜底，不伪造身份", () => {
    expect(formatUserIdentity("", "")).toBe("未知用户")
    expect(formatUserIdentity(null, undefined)).toBe("未知用户")
    expect(formatUserIdentity(null, null, "系统")).toBe("系统")
  })
})
