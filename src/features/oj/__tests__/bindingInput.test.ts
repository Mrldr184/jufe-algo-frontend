/**
 * 绑定用户名前端早校验：与后端 NormalizeUsername / PublicHandle 同口径，
 * 未传平台时保持通用规则（空/长度/空白/控制字符/BOM）。
 */
import { describe, expect, it } from "vitest"
import { checkOjUsername } from "../bindingInput"

describe("checkOjUsername（按平台早校验）", () => {
  it("未传平台时保持通用规则：trim、1..64，拒绝空白/控制字符/BOM", () => {
    expect(checkOjUsername("  tourist  ")).toEqual({ ok: true, error: "" })
    expect(checkOjUsername("a".repeat(64)).ok).toBe(true)
    expect(checkOjUsername("")).toEqual({ ok: false, error: "请填写 OJ 用户名" })
    expect(checkOjUsername("   ")).toEqual({ ok: false, error: "请填写 OJ 用户名" })
    expect(checkOjUsername(null)).toEqual({ ok: false, error: "请填写 OJ 用户名" })
    expect(checkOjUsername("a".repeat(65)).ok).toBe(false)
    expect(checkOjUsername("tour ist")).toEqual({ ok: false, error: "用户名不能包含空格" })
    expect(checkOjUsername("tour\u00a0ist").ok).toBe(false)
    expect(checkOjUsername("tour\u0000ist")).toEqual({
      ok: false,
      error: "用户名不能包含控制字符",
    })
    expect(checkOjUsername("\uFEFFtourist")).toEqual({
      ok: false,
      error: "用户名不能包含控制字符",
    })
    expect(checkOjUsername("tourist\uFEFF")).toEqual({
      ok: false,
      error: "用户名不能包含控制字符",
    })
  })

  it("CodeForces 等普通平台：trim 后只要求无空白/控制字符且不超过 64", () => {
    expect(checkOjUsername("tourist", "CODEFORCES")).toEqual({ ok: true, error: "" })
    expect(checkOjUsername("  Tourist  ", "CODEFORCES")).toEqual({ ok: true, error: "" })
    expect(checkOjUsername("tour ist", "CODEFORCES").ok).toBe(false)
    expect(checkOjUsername("tou\u0000rist", "CODEFORCES").ok).toBe(false)
    expect(checkOjUsername("a".repeat(64), "ATCODER").ok).toBe(true)
    expect(checkOjUsername("a".repeat(65), "QOJ").ok).toBe(false)
  })

  it("首尾空格/Tab/换行按 Go TrimSpace 放行，内部 Tab/换行仍拒绝", () => {
    expect(checkOjUsername("\tTourist\n", "CODEFORCES")).toEqual({ ok: true, error: "" })
    expect(checkOjUsername("  Tourist  ", "CODEFORCES")).toEqual({ ok: true, error: "" })
    expect(checkOjUsername("Tour\tist", "CODEFORCES")).toEqual({
      ok: false,
      error: "用户名不能包含控制字符",
    })
    expect(checkOjUsername("Tour\nist", "CODEFORCES")).toEqual({
      ok: false,
      error: "用户名不能包含控制字符",
    })
  })

  it("显式拒绝 DEL、C1 控制字符与任意位置 BOM", () => {
    for (const bad of [
      "tour\u007fist",
      "tour\u0085ist",
      "\uFEFFtourist",
      "tour\uFEFFist",
      "tourist\uFEFF",
    ]) {
      expect(checkOjUsername(bad, "CODEFORCES")).toEqual({
        ok: false,
        error: "用户名不能包含控制字符",
      })
    }
  })

  it("牛客：数字 ID 与主页链接归一为 1..20 位数字，昵称/外站链接/超长 ID 拒绝", () => {
    expect(checkOjUsername("1234567", "NOWCODER")).toEqual({ ok: true, error: "" })
    expect(checkOjUsername(" 1234567 ", "NOWCODER")).toEqual({ ok: true, error: "" })
    expect(checkOjUsername("1".repeat(20), "NOWCODER").ok).toBe(true)
    for (const link of [
      "https://ac.nowcoder.com/acm/contest/profile/1234567",
      "https://www.nowcoder.com/users/1234567",
      "/acm/contest/profile/1234567/practice-coding",
    ]) {
      expect(checkOjUsername(link, "NOWCODER")).toEqual({ ok: true, error: "" })
    }
    for (const bad of [
      "jufe_lx_nc",
      "1234567abc",
      "https://codeforces.com/profile/1234567",
      "1".repeat(21),
    ]) {
      const result = checkOjUsername(bad, "NOWCODER")
      expect(result.ok).toBe(false)
      expect(result.error).toContain("牛客需要填数字 ID")
    }
  })

  it("牛客长主页链接先归一成数字 ID 再判长/数字，外站链接与超长数字仍拒绝", () => {
    const longLink =
      "https://ac.nowcoder.com/acm/contest/profile/1234567?from=share&utm_source=" + "a".repeat(80)
    expect(longLink.length).toBeGreaterThan(64)
    expect(checkOjUsername(longLink, "NOWCODER")).toEqual({ ok: true, error: "" })
    expect(checkOjUsername("1".repeat(21), "NOWCODER").ok).toBe(false)
    expect(checkOjUsername("https://codeforces.com/profile/1234567", "NOWCODER").ok).toBe(false)
  })

  it("力扣：只接受字母、数字、下划线和连字符，拒绝其他字符与超长", () => {
    expect(checkOjUsername("abc_123-XYZ", "LEETCODE")).toEqual({ ok: true, error: "" })
    expect(checkOjUsername("  abc_123-XYZ  ", "LEETCODE")).toEqual({ ok: true, error: "" })
    for (const bad of ["bad.name", "张三", "abc def", "abc@def"]) {
      const result = checkOjUsername(bad, "LEETCODE")
      expect(result.ok).toBe(false)
      expect(result.error).toBe("力扣用户名只能包含字母、数字、下划线和连字符")
    }
    expect(checkOjUsername("a".repeat(65), "LEETCODE").error).toBe("用户名过长（最多 64 字符）")
    expect(checkOjUsername("abc\uFEFF", "LEETCODE").error).toBe("用户名不能包含控制字符")
  })

  it("旧调用不传平台仍接受普通昵称，传平台后按平台规则拒绝", () => {
    expect(checkOjUsername("jufe_lx_nc")).toEqual({ ok: true, error: "" })
    expect(checkOjUsername("jufe_lx_nc", "NOWCODER").ok).toBe(false)
  })
})
