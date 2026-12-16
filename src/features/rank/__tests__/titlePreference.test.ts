/**
 * 佩戴称号偏好单测：只允许已解锁称号、角色身份限定、按用户读写与回落。
 */
import { beforeEach, describe, expect, it } from "vitest"
import {
  availableTitleOptions,
  mergeCareerScore,
  readTitlePreference,
  titleForKey,
  writeTitlePreference,
} from "../titlePreference"

const names = (role: string, score: number) =>
  availableTitleOptions(role, score).map((option) => option.title.name)

describe("可佩戴称号（按解锁）", () => {
  it("学生只解锁刷题数达到的成长称号", () => {
    expect(names("STUDENT", 50)).toEqual(["Novice"])
    expect(names("STUDENT", 950)).toEqual([
      "Novice",
      "Apprentice",
      "Specialist",
      "Expert",
      "Knight",
    ])
  })

  it("管理员可佩戴角色称号 + 已解锁成长称号，未达到的不出现", () => {
    const result = names("ADMIN", 620)
    expect(result).toContain("Admin")
    expect(result).toContain("Novice")
    expect(result).toContain("Expert")
    expect(result).not.toContain("Knight")
  })

  it("未解锁的称号不可佩戴", () => {
    expect(titleForKey("grandmaster", "STUDENT", 950)).toBeNull()
  })

  it("已解锁的称号可佩戴", () => {
    expect(titleForKey("expert", "STUDENT", 950)?.name).toBe("Expert")
  })

  it("角色称号只对对应身份可选", () => {
    expect(titleForKey("ADMIN", "STUDENT", 950)).toBeNull()
    expect(titleForKey("ADMIN", "ADMIN", 10)?.name).toBe("Admin")
  })
})

describe("偏好读写（按用户隔离）", () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  it("默认未选择", () => {
    expect(readTitlePreference("u-1")).toBeNull()
  })

  it("写入后可读回", () => {
    writeTitlePreference("u-1", "knight")
    expect(readTitlePreference("u-1")).toBe("knight")
  })

  it("清除后回到未选择", () => {
    writeTitlePreference("u-1", "admin")
    writeTitlePreference("u-1", null)
    expect(readTitlePreference("u-1")).toBeNull()
  })

  it("不同用户的佩戴偏好互不影响", () => {
    writeTitlePreference("u-1", "knight")
    writeTitlePreference("u-2", "expert")
    expect(readTitlePreference("u-1")).toBe("knight")
    expect(readTitlePreference("u-2")).toBe("expert")
  })

  it("没有用户 id 时不读写", () => {
    writeTitlePreference("", "knight")
    expect(readTitlePreference("")).toBeNull()
  })
})

describe("生涯已解决题数缓存", () => {
  it("翻页后自己不在当前页，称号解锁集合同样不变", () => {
    const firstPage = [
      { user_id: "u-1", score: 950 },
      { user_id: "u-2", score: 1200 },
    ]
    const secondPage = [{ user_id: "u-2", score: 1200 }]
    const cached = mergeCareerScore(null, "u-1", firstPage)
    expect(cached).toBe(950)

    const afterNextPage = mergeCareerScore(cached, "u-1", secondPage)
    expect(afterNextPage).toBe(950)
    expect(availableTitleOptions("STUDENT", afterNextPage ?? 0)).toEqual(
      availableTitleOptions("STUDENT", 950),
    )
  })

  it("再次遇到自己时更新为最新题数", () => {
    expect(mergeCareerScore(950, "u-1", [{ user_id: "u-1", score: 1300 }])).toBe(1300)
  })
})
