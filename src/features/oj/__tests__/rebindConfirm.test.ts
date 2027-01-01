/**
 * 换号确认的口径：只有「换成另一个账号」才拦，同号保存是刷新。
 *
 * 前端不能自己定义同号：牛客允许粘贴个人主页链接，服务端会归一成链接里的数字 ID，
 * 这里必须用同一口径，否则把同号刷新误判成换号、或把换号放过去。
 */
import { describe, expect, it } from "vitest"
import { isSameOjHandle } from "../bindingInput"
import { rebindConfirmMessage } from "../confirmText"

describe("isSameOjHandle（与后端 NormalizeUsername 同口径）", () => {
  it("普通平台 trim 后精确比较：CF handle 区分大小写", () => {
    expect(isSameOjHandle("CODEFORCES", "tourist", "tourist")).toBe(true)
    expect(isSameOjHandle("CODEFORCES", "tourist", "  tourist  ")).toBe(true)
    expect(isSameOjHandle("CODEFORCES", "tourist", "Tourist")).toBe(false)
    expect(isSameOjHandle("ATCODER", "chokudai", "chokudai_")).toBe(false)
  })

  it("牛客：数字 ID 与个人主页链接视为同号", () => {
    const id = "1234567"
    for (const link of [
      "https://ac.nowcoder.com/acm/contest/profile/" + id,
      "https://www.nowcoder.com/users/" + id,
      "/acm/contest/profile/" + id + "/practice-coding",
    ]) {
      expect(isSameOjHandle("NOWCODER", id, link)).toBe(true)
    }
    expect(isSameOjHandle("NOWCODER", "1234567", "7654321")).toBe(false)
  })

  it("非牛客链接不会被误挖数字；后端不认识的链接归一为空串，因此不会误判同号", () => {
    expect(isSameOjHandle("NOWCODER", "1234567", "https://codeforces.com/profile/1234567")).toBe(
      false,
    )
    expect(isSameOjHandle("CODEFORCES", "https://x/1", "https://x/1")).toBe(true)
  })
})

describe("rebindConfirmMessage（后果与前后 handle）", () => {
  it("写明会删除当前账号在站内的该平台提交与比赛记录，且不可恢复", () => {
    const text = rebindConfirmMessage({
      platform: "CODEFORCES",
      currentHandle: "tourist",
      nextHandle: "Petr",
    })
    expect(text).toBe(
      "CodeForces换到另一个账号会删除当前账号在本站的该平台提交与比赛记录，不可恢复。\n当前账号 tourist → 新账号 Petr，确定继续吗？",
    )
  })

  it("平台名缺失时退化为「该平台」，不出现空占位", () => {
    const text = rebindConfirmMessage({
      platform: "",
      currentHandle: "a",
      nextHandle: "b",
    })
    expect(text).toBe(
      "该平台换到另一个账号会删除当前账号在本站的该平台提交与比赛记录，不可恢复。\n当前账号 a → 新账号 b，确定继续吗？",
    )
  })
})
