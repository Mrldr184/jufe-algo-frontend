/**
 * 首页年度热力图：整年区间 / 提交与 AC 模式切换 / 年份切换 / 旧内容保留 / 错误重试 / 格子读屏提示。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { nextTick } from "vue"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http } from "msw"
import { server } from "@/test/msw/server"
import { problemResponse, json } from "@/test/msw/handlers"
import { useAuthStore } from "@/shared/stores/auth"
import { shanghaiDateParts } from "@/shared/utils/date"
import HomeHeatmapCard from "../HomeHeatmapCard.vue"

const USER_ID = "01930000-0000-7000-8000-000000000101"
const CURRENT_YEAR = shanghaiDateParts(new Date()).year
const PREVIOUS_YEAR = CURRENT_YEAR - 1

const seed = (): void => {
  useAuthStore().setSession({
    user: {
      id: USER_ID,
      username: "s20230001",
      name: "张三",
      role: "STUDENT",
      student_id: "2202506853",
      avatar_url: "",
    },
    csrf_token: "a".repeat(64),
    must_change_password: false,
  })
}

const heatmapOf = (year: number, mode: string, acUnavailable = false) => ({
  from: year + "-01-01",
  to: year + "-12-31",
  mode,
  days: [
    { date: year + "-01-05", submits: 3, ac: acUnavailable ? null : 2 },
    { date: year + "-01-12", submits: 5, ac: acUnavailable ? null : 4 },
    { date: year + "-12-08", submits: 1, ac: acUnavailable ? null : 1 },
  ],
  totals: { submits: 9, ac: acUnavailable ? null : 7 },
  availability: {
    submit_history_available: true,
    ac_detail_available: !acUnavailable,
    excluded_platforms: acUnavailable ? ["LEETCODE"] : [],
  },
})

const mountCard = () => mount(HomeHeatmapCard, { attachTo: document.body })

describe("首页年度热力图", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it("首屏请求整年提交热力图，年份按钮可选今年与去年", async () => {
    seed()
    const queries: URLSearchParams[] = []
    server.use(
      http.get("/api/users/:id/statistics/heatmap", ({ request }) => {
        const url = new URL(request.url)
        queries.push(url.searchParams)
        return json(heatmapOf(CURRENT_YEAR, url.searchParams.get("mode") ?? "SUBMIT"))
      }),
    )
    const wrapper = mountCard()
    expect(wrapper.find("[data-testid='loading-state']").exists()).toBe(true)
    await vi.waitFor(() =>
      expect(wrapper.find("[data-date='" + CURRENT_YEAR + "-01-05']").exists()).toBe(true),
    )
    expect(queries).toHaveLength(1)
    expect(queries[0].get("from")).toBe(CURRENT_YEAR + "-01-01")
    expect(queries[0].get("to")).toBe(CURRENT_YEAR + "-12-31")
    expect(queries[0].get("mode")).toBe("SUBMIT")
    expect(wrapper.get('[data-testid="home-heatmap-scroll"]').attributes("aria-label")).toBe(
      "年度热力图",
    )
    const gridLabel = wrapper.get('[data-testid="home-heatmap-grid"]').attributes("aria-label")
    // 夹具 3 个不相邻活跃日：完整标签同时锁定年份、口径、活跃天数与最长连续
    expect(gridLabel).toBe(CURRENT_YEAR + " 年提交热力图：活跃 3 天，最长连续 1 天")
    expect(
      wrapper.get("[data-testid='heatmap-year-" + CURRENT_YEAR + "']").attributes("aria-pressed"),
    ).toBe("true")
    expect(wrapper.find("[data-testid='heatmap-year-" + PREVIOUS_YEAR + "']").exists()).toBe(true)
    expect(wrapper.find("[data-testid='heatmap-mode-submit']").attributes("aria-pressed")).toBe(
      "true",
    )
    // 星期与月份标记
    const weekdays = wrapper.findAll('[data-testid="home-heatmap-weekday"]')
    expect(weekdays).toHaveLength(3)
    expect(weekdays.every((node) => node.text().trim().length > 0)).toBe(true)
    expect(new Set(weekdays.map((node) => node.text())).size).toBe(3)
    const months = wrapper.findAll('[data-testid="home-heatmap-month"]')
    expect(months).toHaveLength(12)
    expect(months[0]!.text()).toMatch(/\b1\b/)
    expect(months[11]!.text()).toMatch(/\b12\b/)
    // hover / focus 提供清晰读数与提示
    const cell = wrapper.get("[data-date='" + CURRENT_YEAR + "-01-05']")
    const readout = () => wrapper.get("[data-testid='heatmap-readout']").text()
    await cell.trigger("mouseenter")
    expect(readout()).toContain(CURRENT_YEAR + "-01-05")
    expect(readout()).toContain("3")
    await cell.trigger("focus")
    await wrapper
      .get("[data-date='" + CURRENT_YEAR + "-01-05']")
      .trigger("keydown", { key: "ArrowRight" })
    await nextTick()
    await nextTick()
    expect(readout()).toContain(CURRENT_YEAR + "-01-12")
    expect(readout()).toContain("5")
    wrapper.unmount()
  })

  it("切到 AC 模式：请求 mode=AC，加载期间保留旧图并标 aria-busy，完成后保留仅汇总说明", async () => {
    seed()
    const modes: string[] = []
    let releaseAc: () => void = () => {}
    const acGate = new Promise<void>((resolve) => {
      releaseAc = resolve
    })
    server.use(
      http.get("/api/users/:id/statistics/heatmap", async ({ request }) => {
        const url = new URL(request.url)
        const mode = url.searchParams.get("mode") ?? "SUBMIT"
        modes.push(mode)
        if (mode === "AC") await acGate
        return json(heatmapOf(CURRENT_YEAR, mode, mode === "AC"))
      }),
    )
    const wrapper = mountCard()
    await vi.waitFor(() =>
      expect(wrapper.find("[data-date='" + CURRENT_YEAR + "-01-05']").exists()).toBe(true),
    )
    await wrapper.get("[data-testid='heatmap-mode-ac']").trigger("click")
    await vi.waitFor(() => expect(modes).toEqual(["SUBMIT", "AC"]))
    expect(wrapper.get("[data-testid='home-heatmap']").attributes("aria-busy")).toBe("true")
    expect(wrapper.find("[data-testid='loading-state']").exists()).toBe(false)
    expect(wrapper.find("[data-date='" + CURRENT_YEAR + "-01-05']").exists()).toBe(true)
    releaseAc()
    await vi.waitFor(() =>
      expect(wrapper.find("[data-testid='heatmap-aggregate-note']").exists()).toBe(true),
    )
    expect(wrapper.get("[data-testid='home-heatmap']").attributes("aria-busy")).toBeUndefined()
    expect(wrapper.find("[data-testid='heatmap-aggregate-note']").exists()).toBe(true)
    expect(wrapper.find("[data-testid='heatmap-totals-note']").exists()).toBe(false)
    // AC 明细为 null：不能显示 -1 或把它当 0 的读数
    await wrapper.get("[data-date='" + CURRENT_YEAR + "-01-05']").trigger("mouseenter")
    expect(wrapper.get("[data-testid='heatmap-readout']").text()).toBe(
      CURRENT_YEAR + "-01-05 · AC每日明细不可用",
    )
    expect(wrapper.text()).not.toContain("-1")
    wrapper.unmount()
  })

  it("切到去年：请求去年整年区间，期间保留旧图，回来后更新年份与数据", async () => {
    seed()
    const ranges: string[] = []
    let releasePrevious: () => void = () => {}
    const previousGate = new Promise<void>((resolve) => {
      releasePrevious = resolve
    })
    server.use(
      http.get("/api/users/:id/statistics/heatmap", async ({ request }) => {
        const url = new URL(request.url)
        const from = url.searchParams.get("from") ?? ""
        ranges.push(from)
        if (from.startsWith(String(PREVIOUS_YEAR))) await previousGate
        const year = Number(from.slice(0, 4))
        return json(heatmapOf(year, url.searchParams.get("mode") ?? "SUBMIT"))
      }),
    )
    const wrapper = mountCard()
    await vi.waitFor(() =>
      expect(wrapper.find("[data-date='" + CURRENT_YEAR + "-01-05']").exists()).toBe(true),
    )
    await wrapper.get("[data-testid='heatmap-year-" + PREVIOUS_YEAR + "']").trigger("click")
    await vi.waitFor(() => expect(ranges).toHaveLength(2))
    expect(ranges[1]).toBe(PREVIOUS_YEAR + "-01-01")
    expect(wrapper.get("[data-testid='home-heatmap']").attributes("aria-busy")).toBe("true")
    expect(wrapper.find("[data-date='" + CURRENT_YEAR + "-01-05']").exists()).toBe(true)
    releasePrevious()
    await vi.waitFor(() =>
      expect(wrapper.find("[data-date='" + PREVIOUS_YEAR + "-01-05']").exists()).toBe(true),
    )
    expect(wrapper.find("[data-date='" + CURRENT_YEAR + "-01-05']").exists()).toBe(false)
    expect(
      wrapper.get("[data-testid='heatmap-year-" + PREVIOUS_YEAR + "']").attributes("aria-pressed"),
    ).toBe("true")
    wrapper.unmount()
  })

  it("加载失败显示错误态，重试后恢复", async () => {
    seed()
    let calls = 0
    const failureDetail = "热力图服务暂时不可用"
    server.use(
      http.get("/api/users/:id/statistics/heatmap", () => {
        calls += 1
        if (calls === 1) return problemResponse(500, "INTERNAL", failureDetail)
        return json(heatmapOf(CURRENT_YEAR, "SUBMIT"))
      }),
    )
    const wrapper = mountCard()
    await vi.waitFor(() => expect(wrapper.find("[data-testid='error-state']").exists()).toBe(true))
    expect(wrapper.get("[data-testid='error-state']").text()).toContain(failureDetail)
    await wrapper.get("[data-testid='error-retry']").trigger("click")
    await vi.waitFor(() =>
      expect(wrapper.find("[data-date='" + CURRENT_YEAR + "-01-05']").exists()).toBe(true),
    )
    expect(calls).toBe(2)
    wrapper.unmount()
  })
})
