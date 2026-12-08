import { describe, expect, it } from "vitest"
import Link, { type platform } from "@/shared/utils/link"

describe("Link", () => {
  describe("getPlatformHomeLink", () => {
    it("builds platform home links for all supported OJs including LeetCode CN", () => {
      expect(Link.getPlatformHomeLink("LeetCode", "sanenchen-o")).toBe(
        "https://leetcode.cn/u/sanenchen-o",
      )
      expect(Link.getPlatformHomeLink("LuoGu", "123456")).toBe(
        "https://www.luogu.com.cn/user/123456",
      )
      expect(Link.getPlatformHomeLink("QOJ", "demo")).toBe("https://qoj.ac/user/profile/demo")
    })

    it("trims and encodes LeetCode userSlug in home link", () => {
      expect(Link.getPlatformHomeLink("LeetCode", " sanenchen-o ")).toBe(
        "https://leetcode.cn/u/sanenchen-o",
      )
      expect(Link.getPlatformHomeLink("LeetCode", "a b/c")).toBe("https://leetcode.cn/u/a%20b%2Fc")
    })
  })

  describe("parseLeetCodeUsername（F1 绑定清洗）", () => {
    it("trims plain userSlug", () => {
      expect(Link.parseLeetCodeUsername("  sanenchen-o  ")).toEqual({
        value: "sanenchen-o",
        error: "",
      })
    })

    it("extracts slug from leetcode.cn profile URL (with or without trailing slash)", () => {
      expect(Link.parseLeetCodeUsername("https://leetcode.cn/u/musing-i2hodesdmx/").value).toBe(
        "musing-i2hodesdmx",
      )
      expect(Link.parseLeetCodeUsername("leetcode.cn/u/abc_1").value).toBe("abc_1")
    })

    it("rejects international site leetcode.com", () => {
      const result = Link.parseLeetCodeUsername("https://leetcode.com/u/someone/")
      expect(result.value).toBe("")
      expect(result.error).toContain("leetcode.cn")
      expect(result.error).toContain("leetcode.com")
    })

    it("rejects empty, whitespace and illegal characters", () => {
      expect(Link.parseLeetCodeUsername("").error).toBeTruthy()
      expect(Link.parseLeetCodeUsername("   ").error).toBeTruthy()
      expect(Link.parseLeetCodeUsername("bad/slug").value).toBe("")
      expect(Link.parseLeetCodeUsername("姓名").value).toBe("")
    })
  })

  describe("getSubmitLink / extractLeetCodeSlug", () => {
    it("builds public LeetCode problem links from problem slug and strips slug for display", () => {
      expect(Link.getSubmitLink("LeetCode", "", "lc-prob-761150194", "two-sum 1. 两数之和")).toBe(
        "https://leetcode.cn/problems/two-sum/",
      )
      expect(Link.getSubmitLink("LeetCode", "", "lc-prob-1002", "lcr-038 LCR 038. 每日温度")).toBe(
        "https://leetcode.cn/problems/lcr-038/",
      )
      expect(Link.getSubmitLink("LeetCode", "", "lc-prob-1003", "")).toBe("")

      expect(Link.formatProblemDisplay("LeetCode", "two-sum 1. 两数之和")).toBe("1. 两数之和")
      expect(Link.formatProblemDisplay("LeetCode", "lcr-038 LCR 038. 每日温度")).toBe(
        "LCR 038. 每日温度",
      )
      expect(Link.formatProblemDisplay("CodeForces", "1900A Cover in Water")).toBe(
        "1900A Cover in Water",
      )
    })

    it("returns empty when LeetCode problem is missing (3-argument call)", () => {
      expect(Link.getSubmitLink("LeetCode", "", "lc-prob-761150194")).toBe("")
      expect(
        (Link.getSubmitLink as (...args: unknown[]) => string)("LeetCode", "", "lc-prob-1", null), // 兼容外部传 null
      ).toBe("")
    })

    it("never treats fake lc-prob-* / lc-ac-problem-* tokens as real slug", () => {
      expect(Link.extractLeetCodeSlug("lc-prob-761150194")).toBe("")
      expect(Link.extractLeetCodeSlug("lc-ac-problem-999 999. 假题")).toBe("")
      expect(Link.extractLeetCodeSlug("lc-cal-2026-01-01")).toBe("")
      expect(Link.getSubmitLink("LeetCode", "", "lc-prob-1", "lc-prob-761150194")).toBe("")
    })

    it("handles multi-space, whitespace-only, single-segment and illegal-character input", () => {
      expect(Link.formatProblemDisplay("LeetCode", "  two-sum    1. 两数之和 ")).toBe("1. 两数之和")
      expect(Link.formatProblemDisplay("LeetCode", "   ")).toBe("")
      expect(Link.formatProblemDisplay("LeetCode", "two-sum")).toBe("two-sum")
      expect(Link.extractLeetCodeSlug("two sum!!")).toBe("two")
      expect(Link.extractLeetCodeSlug("two/../sum")).toBe("")
      expect(Link.extractLeetCodeSlug("两数之和")).toBe("")
      expect(Link.getSubmitLink("LeetCode", "", "1", "two-sum")).toBe(
        "https://leetcode.cn/problems/two-sum/",
      )
    })

    it("keeps existing submission links intact for other OJs and unknown platform", () => {
      expect(Link.getSubmitLink("AtCoder", "abc300", "12345")).toBe(
        "https://atcoder.jp/contests/abc300/submissions/12345",
      )
      expect(Link.getSubmitLink("NowCoder", "main|978880410", "555")).toBe(
        "https://www.nowcoder.com/profile/978880410/codeBookDetail?submissionId=555",
      )
      expect(Link.getSubmitLink("LuoGu", "", "98765")).toBe("https://www.luogu.com.cn/record/98765")
      expect(Link.getSubmitLink("CodeForces", "1900", "42")).toBe(
        "https://CodeForces.com/contest/1900/submission/42",
      )
      expect(Link.getSubmitLink("QOJ", "", "888")).toBe("https://qoj.ac/submission/888")
      expect(Link.getSubmitLink("Unknown" as platform, "", "1")).toBe("")
    })
  })

  describe("buildProblemUrl（题面 URL 拼接）", () => {
    it("CodeForces：1679-B / 1679B / 1679/B 都归一成 problemset 题面", () => {
      expect(Link.buildProblemUrl("CodeForces", "1679-B")).toBe(
        "https://codeforces.com/problemset/problem/1679/B",
      )
      expect(Link.buildProblemUrl("CodeForces", "1679B")).toBe(
        "https://codeforces.com/problemset/problem/1679/B",
      )
      expect(Link.buildProblemUrl("CodeForces", " 1679/b ")).toBe(
        "https://codeforces.com/problemset/problem/1679/B",
      )
      expect(Link.buildProblemUrl("CodeForces", "1679")).toBe("")
      expect(Link.buildProblemUrl("CodeForces", "abc")).toBe("")
    })

    it("洛谷 / QOJ / 牛客 / AtCoder 标准题面", () => {
      expect(Link.buildProblemUrl("LuoGu", "P1001")).toBe("https://www.luogu.com.cn/problem/P1001")
      expect(Link.buildProblemUrl("LuoGu", "CF1A")).toBe("https://www.luogu.com.cn/problem/CF1A")
      expect(Link.buildProblemUrl("LuoGu", "not a key")).toBe("")
      expect(Link.buildProblemUrl("QOJ", "1")).toBe("https://qoj.ac/problem/1")
      expect(Link.buildProblemUrl("QOJ", "P1")).toBe("")
      expect(Link.buildProblemUrl("NowCoder", "21301")).toBe(
        "https://ac.nowcoder.com/acm/problem/21301",
      )
      expect(Link.buildProblemUrl("NowCoder", "abc")).toBe("")
      expect(Link.buildProblemUrl("AtCoder", "abc372_c")).toBe(
        "https://atcoder.jp/contests/abc372/tasks/abc372_c",
      )
      expect(Link.buildProblemUrl("AtCoder", "abc372")).toBe("")
    })

    it("力扣 / 未知平台 / 空题号返回空串（不生成伪题面链接）", () => {
      expect(Link.buildProblemUrl("LeetCode", "two-sum")).toBe("")
      expect(Link.buildProblemUrl("Unknown" as platform, "P1001")).toBe("")
      expect(Link.buildProblemUrl("LuoGu", "  ")).toBe("")
    })
  })
})
