/**
 * W4-11 团队权限分支（《权限与可见性》）：教师只读、非组长无治理、退出仅普通成员。
 */
import { describe, expect, it } from "vitest"
import {
  canApplyToTeam,
  canCreateTeam,
  canGovernTeam,
  canLeaveTeam,
  canMarkApplicationRead,
  canReviewApplications,
  canWithdrawApplication,
  isActiveTeam,
  isTeacherReadOnly,
} from "@/features/team"

describe("团队权限分支（W4-11）", () => {
  it("建队/申请：教师只读，其余登录角色可", () => {
    expect(canCreateTeam(null)).toBe(false)
    expect(canCreateTeam("TEACHER")).toBe(false)
    expect(canCreateTeam("STUDENT")).toBe(true)
    expect(canCreateTeam("ASSISTANT")).toBe(true)
    expect(canCreateTeam("ADMIN")).toBe(true)

    expect(canApplyToTeam("TEACHER")).toBe(false)
    expect(canApplyToTeam("STUDENT")).toBe(true)
    expect(canApplyToTeam("ADMIN")).toBe(true)
    expect(isTeacherReadOnly("TEACHER")).toBe(true)
    expect(isTeacherReadOnly("STUDENT")).toBe(false)
  })

  it("治理/审批：组长或管理员；教师即使 team 里是 LEADER 也不行", () => {
    expect(canGovernTeam("STUDENT", "LEADER")).toBe(true)
    expect(canGovernTeam("STUDENT", "MEMBER")).toBe(false)
    expect(canGovernTeam("STUDENT", null)).toBe(false)
    expect(canGovernTeam("ASSISTANT", "LEADER")).toBe(true)
    expect(canGovernTeam("ADMIN", null)).toBe(true)
    expect(canGovernTeam("TEACHER", "LEADER")).toBe(false)
    expect(canReviewApplications("TEACHER", "LEADER")).toBe(false)
    expect(canReviewApplications("ADMIN", "MEMBER")).toBe(true)
  })

  it("退出：仅普通成员；组长必须先转让", () => {
    expect(canLeaveTeam("MEMBER")).toBe(true)
    expect(canLeaveTeam("LEADER")).toBe(false)
    expect(canLeaveTeam(null)).toBe(false)
  })

  it("撤回：仅 PENDING；已处理且未读才显示标已读", () => {
    expect(canWithdrawApplication("PENDING")).toBe(true)
    expect(canWithdrawApplication("APPROVED")).toBe(false)
    expect(canWithdrawApplication("REJECTED")).toBe(false)
    expect(canWithdrawApplication("CANCELLED")).toBe(false)
    expect(canWithdrawApplication(null)).toBe(false)

    expect(canMarkApplicationRead("APPROVED", false)).toBe(true)
    expect(canMarkApplicationRead("REJECTED", false)).toBe(true)
    expect(canMarkApplicationRead("APPROVED", true)).toBe(false)
    expect(canMarkApplicationRead("PENDING", false)).toBe(false)
  })

  it("已解散团队只读", () => {
    expect(isActiveTeam("ACTIVE")).toBe(true)
    expect(isActiveTeam("DISBANDED")).toBe(false)
    expect(isActiveTeam(null)).toBe(false)
  })
})
