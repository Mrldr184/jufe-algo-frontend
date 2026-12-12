/**
 * 佩戴称号偏好单测：只允许已解锁称号、角色身份限定、读写与回落。
 */
import { beforeEach, describe, expect, it } from "vitest"
import {
  availableTitleOptions,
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

describe("偏好读写", () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  it("默认未选择", () => {
    expect(readTitlePreference()).toBeNull()
  })

  it("写入后可读回", () => {
    writeTitlePreference("knight")
    expect(readTitlePreference()).toBe("knight")
  })

  it("清除后回到未选择", () => {
    writeTitlePreference("admin")
    writeTitlePreference(null)
    expect(readTitlePreference()).toBeNull()
  })
})
