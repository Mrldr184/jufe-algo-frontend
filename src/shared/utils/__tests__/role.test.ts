import { describe, expect, it } from "vitest"
import {
  isAdminRole,
  isCoachRole,
  isTeacherRole,
  ROLE_IDS,
  roleLabel,
  roleLandingPath,
} from "@/shared/utils/role"

describe("角色编号映射（学生=0 / 助教=1 / 管理员=2 / 教师=3）", () => {
  it("ROLE_IDS 使用二期定稿的编号", () => {
    expect(ROLE_IDS.user).toBe(0)
    expect(ROLE_IDS.coach).toBe(1)
    expect(ROLE_IDS.admin).toBe(2)
    expect(ROLE_IDS.teacher).toBe(3)
  })

  it("isCoachRole 只认 1，isAdminRole 只认 2，isTeacherRole 只认 3", () => {
    expect(isCoachRole(1)).toBe(true)
    expect(isCoachRole(2)).toBe(false)
    expect(isCoachRole(3)).toBe(false)
    expect(isAdminRole(2)).toBe(true)
    expect(isAdminRole(1)).toBe(false)
    expect(isAdminRole(3)).toBe(false)
    expect(isTeacherRole(3)).toBe(true)
    expect(isTeacherRole(1)).toBe(false)
    expect(isTeacherRole(2)).toBe(false)
  })

  it("兼容后端返回字符串编号与空值", () => {
    expect(isCoachRole("1")).toBe(true)
    expect(isAdminRole("2")).toBe(true)
    expect(isTeacherRole("3")).toBe(true)
    expect(isAdminRole(undefined)).toBe(false)
    expect(isCoachRole(null)).toBe(false)
    expect(isTeacherRole("")).toBe(false)
  })

  it("roleLandingPath 按角色决定登录落地页（R15）", () => {
    expect(roleLandingPath(0)).toBe("/")
    expect(roleLandingPath(1)).toBe("/coach/overview")
    expect(roleLandingPath(2)).toBe("/dashboard")
    expect(roleLandingPath(3)).toBe("/coach/overview")
    expect(roleLandingPath("3")).toBe("/coach/overview")
    expect(roleLandingPath(undefined)).toBe("/")
  })

  it("roleLabel 输出中文角色名（1 = 助教，不再显示「教练」）", () => {
    expect(roleLabel(0)).toBe("学生")
    expect(roleLabel(1)).toBe("助教")
    expect(roleLabel(2)).toBe("管理员")
    expect(roleLabel(3)).toBe("教师")
    expect(roleLabel(9)).toBe("学生")
    expect(roleLabel(undefined)).toBe("学生")
  })
})
