import { describe, expect, it } from "vitest"
import {
  AGGREGATE_ONLY_TEXT,
  UNAVAILABLE_TEXT,
  nullableCountText,
  nullablePercentText,
  nullableText,
  officialRankText,
} from "../nullable"
import { CONTEST_MATRIX, CONTEST_MATRIX_WITH_OFFICIAL, rankingsPage } from "@/test/msw/handlers"

describe("null 语义：官方名次 / 周增量不可得 → 「—」而不是 0", () => {
  it("officialRankText：null/undefined → 「—」，绝不为 0", () => {
    expect(officialRankText(null)).toBe(UNAVAILABLE_TEXT)
    expect(officialRankText(undefined)).toBe(UNAVAILABLE_TEXT)
    expect(officialRankText(null)).not.toBe("0")
    // 真的拿到名次才显示数字（第 1 名是 1，不是 0）
    expect(officialRankText(1)).toBe("1")
    expect(officialRankText(0)).toBe("0")
  })

  it("nullableText / nullableCountText：null → 「—」，真实 0 仍是 0", () => {
    expect(nullableText(null)).toBe(UNAVAILABLE_TEXT)
    expect(nullableText(undefined)).toBe(UNAVAILABLE_TEXT)
    expect(nullableText(0)).toBe("0")
    expect(nullableText(12)).toBe("12")
    expect(nullableCountText(null)).toBe(UNAVAILABLE_TEXT)
    expect(nullableCountText(0)).toBe("0")
    expect(nullableCountText(Number.NaN)).toBe(UNAVAILABLE_TEXT)
  })

  it("比赛矩阵 fixture：official_rank_available=false 时 official_rank 全是 null（不是 0）", () => {
    expect(CONTEST_MATRIX.official_rank_available).toBe(false)
    for (const row of CONTEST_MATRIX.rows) {
      expect(row.official_rank).toBeNull()
      expect(officialRankText(row.official_rank)).toBe(UNAVAILABLE_TEXT)
      expect(officialRankText(row.official_rank)).not.toBe("0")
      // 站内排名是真实的数字，必须显示
      expect(nullableCountText(row.rank)).not.toBe(UNAVAILABLE_TEXT)
    }
  })

  it("有官方名次的矩阵：显示真实名次（对照组，防止把「—」写死）", () => {
    expect(CONTEST_MATRIX_WITH_OFFICIAL.official_rank_available).toBe(true)
    expect(officialRankText(CONTEST_MATRIX_WITH_OFFICIAL.rows[0].official_rank)).toBe("12")
    expect(officialRankText(CONTEST_MATRIX_WITH_OFFICIAL.rows[1].official_rank)).toBe("88")
  })

  it("排行榜 fixture：week_score 缺失 → 「—」而不是 0", () => {
    const missing = rankingsPage(false).items.find((item) => item.week_score === null)
    expect(missing).toBeTruthy()
    expect(nullableCountText(missing!.week_score)).toBe(UNAVAILABLE_TEXT)
    expect(nullableCountText(missing!.week_score)).not.toBe("0")
  })

  it("计数只有一套口径：真数值加千分位，0 仍是 0，缺失是「—」", () => {
    expect(nullableCountText(1234)).toBe("1,234")
    expect(nullableCountText(0)).toBe("0")
    expect(nullableCountText(null)).toBe(UNAVAILABLE_TEXT)
    expect(nullablePercentText(null)).toBe(UNAVAILABLE_TEXT)
    expect(nullablePercentText(0)).toBe("0.0%")
    expect(nullablePercentText(12.34)).toBe("12.3%")
  })

  it("「仅汇总」文案仍由 availability 使用，与「—」是两个不同语义", () => {
    expect(AGGREGATE_ONLY_TEXT).toBe("仅汇总")
    expect(AGGREGATE_ONLY_TEXT).not.toBe(UNAVAILABLE_TEXT)
  })
})
