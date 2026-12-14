/**
 * 汇总条的数据编排：请求失败、未绑定或没有快照都只是「不出现」，不阻断提交列表。
 */
import { describe, expect, it } from "vitest"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import { PLATFORM_STATS, problemResponse } from "@/test/msw/handlers"
import { useLeetCodeSummary } from "../useLeetCodeSummary"

const USER_ID = "01930000-0000-7000-8000-000000000101"

describe("useLeetCodeSummary", () => {
  it("有基线的力扣行：生涯 AC 与近 24h 增量都拿到", async () => {
    server.use(
      http.get("/api/users/:id/statistics/platforms", () => HttpResponse.json(PLATFORM_STATS)),
    )
    const { summary, load } = useLeetCodeSummary(() => USER_ID)
    await load()
    expect(summary.value?.solved).toBe(120)
    expect(summary.value?.delta).toBe(6)
    expect(summary.value?.observedAt).toBe("2026-12-08T02:00:00Z")
  })

  it("未绑定：整条不出现", async () => {
    server.use(
      http.get("/api/users/:id/statistics/platforms", () =>
        HttpResponse.json({
          items: [
            {
              platform: "LEETCODE",
              bound: false,
              solved: null,
              ac_submits: null,
              submits: null,
              submit_history_available: false,
              daily_ac_available: false,
              observed_at: null,
              previous_observed_at: null,
              previous_solved: null,
              delta_24h: null,
            },
          ],
        }),
      ),
    )
    const { summary, load } = useLeetCodeSummary(() => USER_ID)
    await load()
    expect(summary.value).toBeNull()
  })

  it("请求失败：整条不出现（不把失败写成 0）", async () => {
    server.use(
      http.get("/api/users/:id/statistics/platforms", () =>
        problemResponse(500, "INTERNAL", "统计服务暂时不可用"),
      ),
    )
    const { summary, load } = useLeetCodeSummary(() => USER_ID)
    await load()
    expect(summary.value).toBeNull()
  })

  it("没有用户 id：不发请求，整条不出现", async () => {
    let calls = 0
    server.use(
      http.get("/api/users/:id/statistics/platforms", () => {
        calls += 1
        return HttpResponse.json(PLATFORM_STATS)
      }),
    )
    const { summary, load } = useLeetCodeSummary(() => null)
    await load()
    expect(calls).toBe(0)
    expect(summary.value).toBeNull()
  })
})
