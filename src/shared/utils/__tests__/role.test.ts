/**
 * 角色与用户状态的中文展示名。
 *
 * 只锁四件事：已知枚举映射中文、未知枚举原样返回（服务端新增值不被吞掉）、
 * 非字符串输入归空串（未登录 / 缺字段时界面上不出现 null、undefined 字样）、
 * 原型属性名不当成已知枚举（否则会把函数/对象当标签渲染出去）。
 */
import { describe, expect, it } from "vitest"
import { userRoleLabel, userStatusLabel } from "@/shared/utils/role"

describe("角色与用户状态的中文展示名", () => {
  it("已知角色枚举映射为中文名", () => {
    expect(userRoleLabel("STUDENT")).toBe("学生")
    expect(userRoleLabel("ASSISTANT")).toBe("助教")
    expect(userRoleLabel("ADMIN")).toBe("管理员")
    expect(userRoleLabel("TEACHER")).toBe("教师")
  })

  it("已知用户状态映射为中文名", () => {
    expect(userStatusLabel("ACTIVE")).toBe("正常")
    expect(userStatusLabel("LEFT")).toBe("离校")
    expect(userStatusLabel("GRADUATED")).toBe("毕业")
    expect(userStatusLabel("DISABLED")).toBe("已禁用")
  })

  it("未知枚举原样返回，不吞掉服务端新增值", () => {
    expect(userRoleLabel("MODERATOR")).toBe("MODERATOR")
    expect(userStatusLabel("SUSPENDED")).toBe("SUSPENDED")
    expect(userRoleLabel("")).toBe("")
    expect(userStatusLabel("")).toBe("")
  })

  it("非字符串输入归空串", () => {
    for (const value of [null, undefined, 1, {}]) {
      expect(userRoleLabel(value)).toBe("")
      expect(userStatusLabel(value)).toBe("")
    }
  })

  it("原型属性名不当成已知枚举：原样返回字符串，不是函数或对象", () => {
    for (const key of ["constructor", "toString", "hasOwnProperty", "__proto__"]) {
      expect(userRoleLabel(key)).toBe(key)
      expect(userStatusLabel(key)).toBe(key)
    }
  })
})
