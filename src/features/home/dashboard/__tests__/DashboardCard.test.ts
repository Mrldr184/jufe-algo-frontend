/**
 * 首页「我的数据统计」：六张卡映射 / 上期对比（含 0 基准）/ 缺失与真 0 / 五态 / KeepAlive 后台刷新。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { nextTick } from "vue"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http } from "msw"
import { server } from "@/test/msw/server"
import { problemResponse, json } from "@/test/msw/handlers"
import { useAuthStore } from "@/shared/stores/auth"
import { mountWithKeepAlive } from "../../__tests__/keepAliveHost"
import DashboardCard from "../DashboardCard.vue"

const USER_ID = "01930000-0000-7000-8000-000000000101"
const PLATFORM_LABELS: Record<string, string> = { LEETCODE: "力扣" }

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

const comparison = (
  ac: number | null,
  previous: number | null,
  delta: number | null,
  deltaPercent: number | null,
  direction: string | null,
) => ({
  ac_submits: ac,
  previous_ac_submits: previous,
  delta,
  delta_percent: deltaPercent,
  direction,
})

const submitComparison = (
  submits: number | null,
  previous: number | null,
  delta: number | null,
  deltaPercent: number | null,
  direction: string | null,
) => ({
  submits,
  previous_submits: previous,
  delta,
  delta_percent: deltaPercent,
  direction,
})

const allZeroSubmits = () => ({
  career: 0,
  today: 0,
  year: submitComparison(0, 0, 0, null, "FLAT"),
  month: submitComparison(0, 0, 0, null, "FLAT"),
  week: submitComparison(0, 0, 0, null, "FLAT"),
})

const defaultSubmits = () => ({
  career: 5678,
  today: 45,
  year: submitComparison(528, 94, 434, 461.7, "UP"),
  month: submitComparison(13, 81, -68, -84, "DOWN"),
  week: submitComparison(0, 7, -7, -100, "DOWN"),
})

const overview = (overrides: Record<string, unknown> = {}) => ({
  user_id: USER_ID,
  career_ac_submits: 1234,
  career_solved_problems: 987,
  today_ac_submits: 23,
  year: comparison(236, 200, 36, 18, "UP"),
  month: comparison(80, 90, -10, -11.1, "DOWN"),
  week: comparison(5, 0, 5, null, "UP"),
  submits: defaultSubmits(),
  availability: {
    submit_history_available: true,
    ac_detail_available: false,
    excluded_platforms: ["LEETCODE"],
  },
  ...overrides,
})

const useOverview = (body: () => unknown) =>
  http.get("/api/users/:id/statistics/overview", () => json(body()))

describe("首页我的数据统计", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it("加载中显示加载态", async () => {
    seed()
    server.use(useOverview(() => overview()))
    const wrapper = mount(DashboardCard)
    expect(wrapper.find('[data-testid="loading-state"]').exists()).toBe(true)
    await vi.waitFor(() =>
      expect(wrapper.find("[data-testid='dashboard-career-ac']").exists()).toBe(true),
    )
    wrapper.unmount()
  })

  it("六张卡按顺序展示后端总览字段，周期对比用后端方向与百分比", async () => {
    seed()
    const calls: string[] = []
    server.use(
      http.get("/api/users/:id/statistics/overview", ({ request }) => {
        calls.push(new URL(request.url).pathname)
        return json(overview())
      }),
    )
    const wrapper = mount(DashboardCard)
    await vi.waitFor(() =>
      expect(wrapper.find("[data-testid='dashboard-week-ac']").exists()).toBe(true),
    )
    expect(calls).toEqual(["/api/users/" + USER_ID + "/statistics/overview"])
    expect(wrapper.get("[data-testid='home-stats-title']").text().trim().length).toBeGreaterThan(0)
    expect(wrapper.findAll("[data-card]").map((card) => card.attributes("data-card"))).toEqual([
      "career-ac",
      "career-solved",
      "today-ac",
      "year-ac",
      "month-ac",
      "week-ac",
    ])
    expect(wrapper.get("[data-testid='dashboard-career-ac']").text()).toBe("1,234")
    expect(wrapper.get("[data-testid='dashboard-career-solved']").text()).toBe("987")
    expect(wrapper.get("[data-testid='dashboard-today-ac']").text()).toBe("23")
    expect(wrapper.get("[data-testid='dashboard-year-ac']").text()).toBe("236")
    expect(wrapper.get("[data-testid='dashboard-month-ac']").text()).toBe("80")
    expect(wrapper.get("[data-testid='dashboard-week-ac']").text()).toBe("5")
    expect(wrapper.get("[data-testid='dashboard-year-ac-delta']").text()).toContain("+18.0%")
    expect(
      wrapper.get("[data-testid='dashboard-year-ac-delta']").attributes("data-direction"),
    ).toBe("UP")
    expect(wrapper.get("[data-testid='dashboard-month-ac-delta']").text()).toContain("-11.1%")
    expect(
      wrapper.get("[data-testid='dashboard-month-ac-delta']").attributes("data-direction"),
    ).toBe("DOWN")
    // 上期为 0：不渲染箭头/破折号与涨跌色，保持中性方向
    expect(wrapper.find("[data-testid='dashboard-week-ac-delta']").exists()).toBe(false)
    const weekCard = wrapper.get("[data-card='week-ac']")
    const weekFace = weekCard.get(".home-stat-face[data-active='true']")
    expect(weekFace.text().trim().length).toBeGreaterThan(0)
    expect(weekFace.text()).not.toContain("↑")
    expect(weekFace.text()).not.toContain("—")
    expect(weekFace.find(".home-stat-arrow").exists()).toBe(false)
    expect(weekCard.attributes("data-direction")).toBe("NONE")
    const weekLabel = weekCard.attributes("aria-label") ?? ""
    expect(weekLabel).toContain("5")
    expect(weekLabel).not.toContain("—")
    expect(wrapper.text()).not.toMatch(/NaN|Infinity/)
    const cardLabels = wrapper.findAll("[data-testid$='-label']")
    expect(cardLabels).toHaveLength(6)
    expect(cardLabels.every((node) => node.text().trim().length > 0)).toBe(true)
    // 标题右侧弱提示同时提供鼠标 / 键盘与触屏两种可发现性文案（由样式按 hover 能力切换）
    const hint = wrapper.get("[data-testid='home-stats-hint']")
    const hintParts = hint.findAll("span")
    expect(hintParts).toHaveLength(2)
    expect(hintParts.every((node) => node.text().trim().length > 0)).toBe(true)
    const note = wrapper.get("[data-testid='dashboard-availability-note']").text()
    const excludedLabel = PLATFORM_LABELS[overview().availability.excluded_platforms[0]!]!
    expect(note).toContain(excludedLabel)
    expect(note.trim().length).toBeGreaterThan(excludedLabel.length)
    expect(
      wrapper.get("[data-testid='dashboard-year-ac-label']").text().trim().length,
    ).toBeGreaterThan(0)
    for (const card of wrapper.findAll("[data-card]")) {
      if (card.attributes("data-card") !== "career-solved") {
        expect(card.attributes("data-showing")).toBe("ac")
      }
    }
    // 同一张卡的提交面上一期非零，仍显示方向与百分比；切回 AC 仍是中性说明
    await weekCard.trigger("pointerenter", { pointerType: "mouse" })
    await vi.waitFor(() =>
      expect(wrapper.get("[data-testid='dashboard-week-ac']").text()).toBe("0"),
    )
    expect(wrapper.get("[data-testid='dashboard-week-ac-delta']").text()).toContain("-100.0%")
    expect(
      wrapper.get("[data-testid='dashboard-week-ac-delta']").attributes("data-direction"),
    ).toBe("DOWN")
    expect(weekCard.attributes("aria-pressed")).toBe("true")
    expect(weekCard.attributes("data-showing")).toBe("submits")
    const submitLabel = weekCard.attributes("aria-label") ?? ""
    expect(submitLabel).not.toBe(weekLabel)
    expect(submitLabel.trim().length).toBeGreaterThan(0)
    await weekCard.trigger("pointerleave", { pointerType: "mouse" })
    await vi.waitFor(() =>
      expect(wrapper.get("[data-testid='dashboard-week-ac']").text()).toBe("5"),
    )
    expect(wrapper.find("[data-testid='dashboard-week-ac-delta']").exists()).toBe(false)
    wrapper.unmount()
  })

  it("五张可切换卡可键盘聚焦并带可访问名称；总题数卡不 tab 也不切换", async () => {
    seed()
    server.use(useOverview(() => overview()))
    const wrapper = mount(DashboardCard)
    await vi.waitFor(() => expect(wrapper.findAll("[data-card]")).toHaveLength(6))
    const cards = wrapper.findAll("[data-card]")
    for (const card of cards) expect(card.attributes("aria-label")).toBeTruthy()
    const switchable = cards.filter((card) => card.attributes("data-card") !== "career-solved")
    expect(switchable).toHaveLength(5)
    for (const card of switchable) {
      expect(card.attributes("tabindex")).toBe("0")
      expect(card.attributes("role")).toBe("button")
      expect(card.attributes("aria-pressed")).toBe("false")
      expect(card.attributes("data-showing")).toBe("ac")
      expect(card.attributes("aria-label")).toBeTruthy()
    }
    const solved = wrapper.get("[data-card='career-solved']")
    expect(solved.attributes("tabindex")).toBeUndefined()
    expect(solved.attributes("role")).toBeUndefined()
    expect(solved.attributes("aria-pressed")).toBeUndefined()
    expect(solved.attributes("data-showing")).toBeUndefined()
    expect(solved.find("[data-testid='home-stat-switch']").exists()).toBe(false)
    expect(solved.findAll(".home-stat-switch-opt")).toHaveLength(0)
    expect(solved.findAll(".home-stat-face")).toHaveLength(1)
    for (const card of switchable) {
      const indicator = card.get("[data-testid='home-stat-switch']")
      expect(indicator.get("[data-on='true']").text()).toBe("AC")
      expect(card.findAll(".home-stat-face")).toHaveLength(2)
    }
    const yearCard = wrapper.get("[data-card='year-ac']")
    const yearLabel = yearCard.attributes("aria-label") ?? ""
    expect(yearLabel).toBeTruthy()
    expect(yearLabel).toContain("236")
    expect(yearLabel).toContain("528")
    wrapper.unmount()
  })

  it("字段缺失显示「—」并保留位置，不把不可用当成空态或 0", async () => {
    seed()
    server.use(
      useOverview(() =>
        overview({
          career_ac_submits: null,
          career_solved_problems: null,
          today_ac_submits: null,
          year: comparison(null, null, null, null, null),
          month: null,
          week: comparison(null, null, null, null, null),
          submits: undefined,
        }),
      ),
    )
    const wrapper = mount(DashboardCard)
    await vi.waitFor(() =>
      expect(wrapper.find("[data-testid='home-dashboard-metrics']").exists()).toBe(true),
    )
    expect(wrapper.find("[data-testid='empty-state']").exists()).toBe(false)
    for (const id of [
      "dashboard-career-ac",
      "dashboard-career-solved",
      "dashboard-today-ac",
      "dashboard-year-ac",
      "dashboard-month-ac",
      "dashboard-week-ac",
    ]) {
      expect(wrapper.get("[data-testid='" + id + "']").text()).toBe("—")
    }
    expect(wrapper.find("[data-testid='dashboard-year-ac-delta']").exists()).toBe(false)
    const yearCard = wrapper.get("[data-card='year-ac']")
    const missingYearFace = yearCard.get(".home-stat-face[data-active='true']")
    expect(missingYearFace.text().trim().length).toBeGreaterThan(0)
    expect(missingYearFace.find(".home-stat-arrow").exists()).toBe(false)
    expect(yearCard.attributes("data-direction")).toBe("NONE")
    const missingLabel = yearCard.attributes("aria-label") ?? ""
    expect(missingLabel).toContain("—")
    expect(missingLabel.trim().length).toBeGreaterThan(0)
    expect(wrapper.text()).not.toMatch(/NaN|Infinity/)
    // 旧后端缺 submits：不出现提交备选、双面指示器与提示，也不改变 tab stop
    expect(wrapper.find("[data-testid='home-stats-hint']").exists()).toBe(false)
    for (const card of wrapper.findAll("[data-card]")) {
      expect(card.attributes("tabindex")).toBeUndefined()
      expect(card.attributes("role")).toBeUndefined()
      expect(card.attributes("aria-pressed")).toBeUndefined()
      expect(card.attributes("data-showing")).toBeUndefined()
    }
    wrapper.unmount()
  })

  it("真 0 显示 0，只有六项全为 0 才进空态", async () => {
    seed()
    server.use(
      useOverview(() =>
        overview({
          career_ac_submits: 0,
          career_solved_problems: 0,
          today_ac_submits: 0,
          year: comparison(0, 0, 0, null, "FLAT"),
          month: comparison(0, 0, 0, null, "FLAT"),
          week: comparison(0, 0, 0, null, "FLAT"),
          submits: allZeroSubmits(),
        }),
      ),
    )
    const empty = mount(DashboardCard)
    await vi.waitFor(() => expect(empty.find("[data-testid='empty-state']").exists()).toBe(true))
    expect(empty.find("[data-testid='home-dashboard-metrics']").exists()).toBe(false)
    expect(empty.find("[data-testid='home-stats-hint']").exists()).toBe(false)
    empty.unmount()

    server.use(
      useOverview(() =>
        overview({
          career_ac_submits: 0,
          career_solved_problems: null,
          today_ac_submits: 0,
          year: comparison(0, 0, 0, null, "FLAT"),
          month: comparison(0, 0, 0, null, "FLAT"),
          week: comparison(0, 0, 0, null, "FLAT"),
          submits: allZeroSubmits(),
        }),
      ),
    )
    const mixed = mount(DashboardCard)
    await vi.waitFor(() =>
      expect(mixed.find("[data-testid='home-dashboard-metrics']").exists()).toBe(true),
    )
    expect(mixed.get("[data-testid='dashboard-career-ac']").text()).toBe("0")
    expect(mixed.get("[data-testid='dashboard-career-solved']").text()).toBe("—")
    expect(mixed.find("[data-testid='empty-state']").exists()).toBe(false)
    mixed.unmount()
  })

  it("只有 WA 提交（AC 全 0、提交 > 0）不是空态，可切到提交", async () => {
    seed()
    server.use(
      useOverview(() =>
        overview({
          career_ac_submits: 0,
          career_solved_problems: 0,
          today_ac_submits: 0,
          year: comparison(0, 0, 0, null, "FLAT"),
          month: comparison(0, 0, 0, null, "FLAT"),
          week: comparison(0, 0, 0, null, "FLAT"),
          submits: {
            career: 5,
            today: 0,
            year: submitComparison(2, 0, 2, null, "UP"),
            month: submitComparison(2, 0, 2, null, "UP"),
            week: submitComparison(1, 0, 1, null, "UP"),
          },
        }),
      ),
    )
    const wrapper = mount(DashboardCard)
    await vi.waitFor(() =>
      expect(wrapper.find("[data-testid='home-dashboard-metrics']").exists()).toBe(true),
    )
    expect(wrapper.find("[data-testid='empty-state']").exists()).toBe(false)
    expect(wrapper.get("[data-testid='dashboard-career-ac']").text()).toBe("0")
    await wrapper.get("[data-card='career-ac']").trigger("focus")
    expect(wrapper.get("[data-testid='dashboard-career-ac']").text()).toBe("5")
    expect(wrapper.get("[data-card='career-ac']").attributes("aria-pressed")).toBe("true")
    // 本年 AC / 提交的上期都是 0：两面都不出现箭头、破折号或涨跌色
    const yearCard = wrapper.get("[data-card='year-ac']")
    expect(wrapper.find("[data-testid='dashboard-year-ac-delta']").exists()).toBe(false)
    expect(yearCard.attributes("data-direction")).toBe("NONE")
    expect(yearCard.attributes("aria-label")).not.toContain("↑")
    expect(yearCard.attributes("aria-label")).not.toContain("—")
    await yearCard.trigger("focus")
    await nextTick()
    expect(wrapper.get("[data-testid='dashboard-year-ac']").text()).toBe("2")
    expect(wrapper.find("[data-testid='dashboard-year-ac-delta']").exists()).toBe(false)
    const yearSubmitFace = yearCard.get(".home-stat-face[data-active='true']")
    expect(yearSubmitFace.text().trim().length).toBeGreaterThan(0)
    expect(yearSubmitFace.text()).not.toContain("↑")
    expect(yearSubmitFace.text()).not.toContain("—")
    expect(yearCard.attributes("data-direction")).toBe("NONE")
    expect(yearCard.attributes("aria-pressed")).toBe("true")
    expect(yearCard.attributes("data-showing")).toBe("submits")
    expect(yearCard.attributes("aria-label") ?? "").not.toContain("—")
    wrapper.unmount()
  })

  it("鼠标 hover 只切换当前卡，其它卡与总题数卡保持 AC", async () => {
    seed()
    server.use(useOverview(() => overview()))
    const wrapper = mount(DashboardCard)
    await vi.waitFor(() =>
      expect(wrapper.find("[data-testid='home-dashboard-metrics']").exists()).toBe(true),
    )
    await wrapper.get("[data-card='month-ac']").trigger("pointerenter", { pointerType: "mouse" })
    await vi.waitFor(() =>
      expect(wrapper.get("[data-testid='dashboard-month-ac']").text()).toBe("13"),
    )
    expect(wrapper.get("[data-testid='dashboard-month-ac-delta']").text()).toContain("-84.0%")
    expect(wrapper.get("[data-card='month-ac']").attributes("aria-pressed")).toBe("true")
    expect(wrapper.get("[data-card='month-ac']").attributes("data-showing")).toBe("submits")
    expect(
      wrapper.findAll("[data-card='month-ac'] .home-stat-switch-opt[data-on='true']"),
    ).toHaveLength(1)
    expect(
      wrapper.get("[data-card='month-ac'] .home-stat-switch-opt[data-on='true']").text().trim()
        .length,
    ).toBeGreaterThan(0)
    expect(wrapper.get("[data-card='year-ac'] .home-stat-switch-opt[data-on='true']").text()).toBe(
      "AC",
    )
    expect(wrapper.findAll("[data-testid='dashboard-month-ac']")).toHaveLength(1)
    expect(wrapper.get("[data-testid='dashboard-year-ac']").text()).toBe("236")
    expect(wrapper.get("[data-testid='dashboard-career-ac']").text()).toBe("1,234")
    expect(wrapper.get("[data-testid='dashboard-today-ac']").text()).toBe("23")
    expect(wrapper.get("[data-testid='dashboard-career-solved']").text()).toBe("987")
    expect(wrapper.get("[data-card='year-ac']").attributes("aria-pressed")).toBe("false")
    expect(wrapper.get("[data-card='career-solved']").attributes("aria-pressed")).toBeUndefined()
    await wrapper.get("[data-card='month-ac']").trigger("pointerleave", { pointerType: "mouse" })
    await vi.waitFor(() =>
      expect(wrapper.get("[data-testid='dashboard-month-ac']").text()).toBe("80"),
    )
    expect(wrapper.get("[data-testid='dashboard-month-ac-delta']").text()).toContain("-11.1%")
    wrapper.unmount()
  })

  it("失败给可重试错误态，重试后恢复数据", async () => {
    seed()
    let calls = 0
    const failureDetail = "统计服务暂时不可用"
    server.use(
      http.get("/api/users/:id/statistics/overview", () => {
        calls += 1
        if (calls === 1) return problemResponse(500, "INTERNAL", failureDetail)
        return json(overview())
      }),
    )
    const wrapper = mount(DashboardCard)
    await vi.waitFor(() => expect(wrapper.find("[data-testid='error-state']").exists()).toBe(true))
    expect(wrapper.get("[data-testid='error-state']").text()).toContain(failureDetail)
    await wrapper.get("[data-testid='error-retry']").trigger("click")
    await vi.waitFor(() =>
      expect(wrapper.find("[data-testid='dashboard-today-ac']").exists()).toBe(true),
    )
    expect(calls).toBe(2)
    expect(wrapper.get("[data-testid='dashboard-today-ac']").text()).toBe("23")
    wrapper.unmount()
  })

  it("KeepAlive 回访刷新期间保留旧值并标 aria-busy，新响应到达后更新", async () => {
    seed()
    let calls = 0
    let releaseRefresh: () => void = () => {}
    const refreshGate = new Promise<void>((resolve) => {
      releaseRefresh = resolve
    })
    server.use(
      http.get("/api/users/:id/statistics/overview", async () => {
        calls += 1
        const refreshing = calls > 1
        if (refreshing) await refreshGate
        return json(
          refreshing
            ? overview({
                career_ac_submits: 2222,
                today_ac_submits: 99,
                year: comparison(999, 200, 799, 399.5, "UP"),
                submits: {
                  ...defaultSubmits(),
                  career: 3456,
                  today: 77,
                  month: submitComparison(55, 81, -26, -32.1, "DOWN"),
                },
              })
            : overview(),
        )
      }),
    )
    const { show, wrapper } = mountWithKeepAlive(DashboardCard)
    await vi.waitFor(() =>
      expect(wrapper.get("[data-testid='dashboard-today-ac']").text()).toBe("23"),
    )
    expect(calls).toBe(1)
    expect(wrapper.find("[data-testid='loading-state']").exists()).toBe(false)

    // 先把「本月」悬停到提交态：刷新不得把它重置回 AC
    await wrapper.get("[data-card='month-ac']").trigger("pointerenter", { pointerType: "mouse" })
    await vi.waitFor(() =>
      expect(wrapper.get("[data-testid='dashboard-month-ac']").text()).toBe("13"),
    )
    expect(wrapper.get("[data-card='month-ac']").attributes("aria-pressed")).toBe("true")

    show.value = "other"
    await nextTick()
    show.value = "cached"
    await nextTick()

    // 刷新在途：旧指标继续显示，不出现整块 LoadingState
    await vi.waitFor(() => expect(calls).toBe(2))
    expect(wrapper.find("[data-testid='loading-state']").exists()).toBe(false)
    expect(wrapper.get("[data-testid='home-dashboard-metrics']").attributes("aria-busy")).toBe(
      "true",
    )
    expect(wrapper.get("[data-testid='dashboard-today-ac']").text()).toBe("23")
    expect(wrapper.get("[data-testid='dashboard-career-ac']").text()).toBe("1,234")
    expect(wrapper.get("[data-testid='dashboard-month-ac']").text()).toBe("13")
    expect(wrapper.get("[data-card='month-ac']").attributes("aria-pressed")).toBe("true")

    releaseRefresh()
    await vi.waitFor(() =>
      expect(wrapper.get("[data-testid='dashboard-today-ac']").text()).toBe("99"),
    )
    expect(wrapper.get("[data-testid='dashboard-career-ac']").text()).toBe("2,222")
    expect(wrapper.get("[data-testid='dashboard-year-ac']").text()).toBe("999")
    expect(wrapper.get("[data-testid='dashboard-month-ac']").text()).toBe("55")
    expect(wrapper.get("[data-testid='dashboard-month-ac-delta']").text()).toContain("-32.1%")
    expect(wrapper.get("[data-card='month-ac']").attributes("aria-pressed")).toBe("true")
    expect(
      wrapper.find("[data-testid='home-dashboard-metrics']").attributes("aria-busy"),
    ).toBeUndefined()
    expect(wrapper.find("[data-testid='loading-state']").exists()).toBe(false)
    wrapper.unmount()
  })
})
