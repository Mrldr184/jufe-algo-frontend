/**
 * W4-11 团队展示口径：大写枚举 / RFC3339 / 红点两种口径 / 409 错误映射。
 */
import { describe, expect, it } from "vitest"
import {
  formatTeamDate,
  formatTeamDateTime,
  hasUnreadApplicationResult,
  teamActionErrorMessage,
  teamApplicationStatusClass,
  teamApplicationStatusLabel,
  teamBadgeText,
  teamBadgeTotal,
  teamMemberCountText,
  teamMyRoleLabel,
  teamNumberText,
  teamRoleLabel,
  teamStatusClass,
  teamStatusLabel,
} from "@/features/team"
import type { Problem } from "@/shared/api/problem"
import { APPLICATION_MINE_APPROVED, APPLICATION_MINE_PENDING } from "@/test/msw/teamHandlers"

const problem = (patch: Partial<Problem>): Problem => ({
  type: "about:blank",
  title: "x",
  status: 409,
  code: "ALREADY_EXISTS",
  trace_id: "trace",
  ...patch,
})

describe("团队展示口径（W4-11）", () => {
  it("状态/角色/申请状态文案与色类（大写枚举）", () => {
    expect(teamStatusLabel("ACTIVE")).toBe("正常")
    expect(teamStatusLabel("DISBANDED")).toBe("已解散")
    expect(teamStatusClass("ACTIVE")).toBe("ok")
    expect(teamStatusClass("DISBANDED")).toBe("none")
    expect(teamRoleLabel("LEADER")).toBe("组长")
    expect(teamRoleLabel("MEMBER")).toBe("成员")
    expect(teamMyRoleLabel("LEADER")).toBe("组长")
    expect(teamMyRoleLabel(null)).toBe("未加入")

    expect(teamApplicationStatusLabel("PENDING")).toBe("待审批")
    expect(teamApplicationStatusLabel("APPROVED")).toBe("已通过")
    expect(teamApplicationStatusLabel("REJECTED")).toBe("已拒绝")
    expect(teamApplicationStatusLabel("CANCELLED")).toBe("已撤回")
    expect(teamApplicationStatusClass("APPROVED")).toBe("ok")
    expect(teamApplicationStatusClass("PENDING")).toBe("wait")
    expect(teamApplicationStatusClass("REJECTED")).toBe("bad")
    expect(teamApplicationStatusClass("CANCELLED")).toBe("none")
  })

  it("RFC3339 时间按 Asia/Shanghai 格式化；非法值给「—」", () => {
    expect(formatTeamDate("2026-12-08T10:00:00Z")).toBe("2026-12-08")
    expect(formatTeamDateTime("2026-12-08T10:00:00Z")).toBe("2026-12-08 18:00")
    expect(formatTeamDate("")).toBe("—")
    expect(formatTeamDate("not-a-date")).toBe("—")
    expect(formatTeamDateTime(null)).toBe("—")
  })

  it("成员数 / 统计数字：0 与「不可用」分开", () => {
    expect(teamMemberCountText(3)).toBe("3 / 10")
    expect(teamMemberCountText(0)).toBe("0 / 10")
    // 缺失不是 0 人：先判空再转数字，Number(null) 会把「没有数据」说成「0 / 10」
    expect(teamMemberCountText(null)).toBe("—")
    expect(teamMemberCountText(undefined)).toBe("—")
    expect(teamNumberText(0)).toBe("0")
    expect(teamNumberText(1234)).toBe("1,234")
    expect(teamNumberText(411.3)).toBe("411.3")
    expect(teamNumberText(null)).toBe("—")
    expect(teamNumberText(undefined)).toBe("—")
  })

  it("红点两种口径：组长待审批数 / 申请人已处理未读数", () => {
    expect(teamBadgeTotal({ pending_applications: 3, application_updates: 0 })).toBe(3)
    expect(teamBadgeTotal({ pending_applications: 0, application_updates: 2 })).toBe(2)
    expect(teamBadgeTotal({ pending_applications: 2, application_updates: 1 })).toBe(3)
    expect(teamBadgeTotal(null)).toBe(0)
    expect(teamBadgeText(0)).toBe("")
    expect(teamBadgeText(5)).toBe("5")
    expect(teamBadgeText(120)).toBe("99+")
  })

  it("申请未读口径：已处理且 viewed_by_applicant=false", () => {
    expect(hasUnreadApplicationResult(APPLICATION_MINE_APPROVED)).toBe(true)
    expect(hasUnreadApplicationResult(APPLICATION_MINE_PENDING)).toBe(false)
    expect(
      hasUnreadApplicationResult({ ...APPLICATION_MINE_APPROVED, viewed_by_applicant: true }),
    ).toBe(false)
  })

  it("409 错误映射：优先 detail，缺失时按 code + 操作兜底", () => {
    expect(
      teamActionErrorMessage(
        problem({ code: "FAILED_PRECONDITION", detail: "你已加入其他团队 2202 班。" }),
        "apply",
      ),
    ).toBe("你已加入其他团队 2202 班。")

    const already = problem({ code: "ALREADY_EXISTS", status: 409, detail: "" })
    expect(teamActionErrorMessage(already, "apply")).toContain("等待组长审批")

    const full = problem({ code: "FAILED_PRECONDITION", status: 409, detail: "" })
    expect(teamActionErrorMessage(full, "apply")).toContain("满员")
    expect(teamActionErrorMessage(full, "decide")).toContain("已被处理")
    expect(teamActionErrorMessage(full, "leave")).toContain("转让")
    expect(teamActionErrorMessage(full, "kick")).toContain("不能移出组长")

    expect(
      teamActionErrorMessage(problem({ code: "ALREADY_EXISTS", detail: "" }), "create"),
    ).toContain("已加入其他团队")
    expect(
      teamActionErrorMessage(
        problem({ code: "UNPROCESSABLE", status: 422, detail: "" }),
        "disband",
      ),
    ).toContain("队名")
  })
})
