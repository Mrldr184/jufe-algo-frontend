import { describe, expect, it } from "vitest"
import { isAdminRole, isCoachRole, ROLE_IDS, roleLabel } from "@/utils/role"

describe("角色编号映射（教师=1 / 管理员=2）", () => {
  it("ROLE_IDS 使用负责人定稿的编号", () => {
    expect(ROLE_IDS.user).toBe(0)
    expect(ROLE_IDS.coach).toBe(1)
    expect(ROLE_IDS.admin).toBe(2)
  })

  it("isCoachRole 只认 1，isAdminRole 只认 2", () => {
    expect(isCoachRole(1)).toBe(true)
    expect(isCoachRole(2)).toBe(false)
    expect(isAdminRole(2)).toBe(true)
    expect(isAdminRole(1)).toBe(false)
    expect(isAdminRole(0)).toBe(false)
  })

  it("兼容后端返回字符串编号与空值", () => {
    expect(isCoachRole("1")).toBe(true)
    expect(isAdminRole("2")).toBe(true)
    expect(isAdminRole(undefined)).toBe(false)
    expect(isCoachRole(null)).toBe(false)
  })

  it("roleLabel 输出中文角色名", () => {
    expect(roleLabel(0)).toBe("普通用户")
    expect(roleLabel(1)).toBe("教练")
    expect(roleLabel(2)).toBe("管理员")
    expect(roleLabel(9)).toBe("普通用户")
    expect(roleLabel(undefined)).toBe("普通用户")
  })
})
