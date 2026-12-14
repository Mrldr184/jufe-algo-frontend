/**
 * 首页仪表盘卡：加载 / 失败 / 空态 / 有数据。
 *
 * 后端契约只有三数（solved_problems / ac_submits / submits），按 period 现算：
 * 今日 / 本周 / 生涯已解决题数 + 本周提交次数；「本周 AC 率」已整条删除。
 * 缺失字段显示「—」，不在前端二次计算、也不兜底成 0。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import { problemResponse } from "@/test/msw/handlers"
import { useAuthStore } from "@/shared/stores/auth"
import DashboardCard from "../DashboardCard.vue"

const USER_ID = "01930000-0000-7000-8000-000000000101"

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

const statistics = (period: string, solved: number, submits: number | null = 12) => ({
  user_id: USER_ID,
  period,
  solved_problems: solved,
  ac_submits: solved,
  submits,
  active_days: 1,
  last_submit_at: null,
  availability: {
    submit_history_available: true,
    ac_detail_available: false,
    excluded_platforms: ["LEETCODE"],
  },
})

/** 字段可能缺失时的响应（后端降级/字段没给 → null） */
const statisticsWithNulls = (
  period: string,
  solved: number | null,
  submits: number | null,
): Record<string, unknown> => ({
  user_id: USER_ID,
  period,
  solved_problems: solved,
  ac_submits: solved,
  submits,
  active_days: 0,
  last_submit_at: null,
  availability: {
    submit_history_available: true,
    ac_detail_available: false,
    excluded_platforms: [],
  },
})

const useStatistics = (
  resolve: (period: string) => { solved: number; submits?: number | null },
) => {
  const periods: string[] = []
  const handler = http.get("/api/users/:id/statistics", ({ request }) => {
    const period = new URL(request.url).searchParams.get("period") ?? "CAREER"
    periods.push(period)
    const value = resolve(period)
    return HttpResponse.json(statistics(period, value.solved, value.submits))
  })
  return { handler, periods }
}

describe("首页仪表盘卡", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it("加载中显示加载态", async () => {
    seed()
    const { handler } = useStatistics(() => ({ solved: 3 }))
    server.use(handler)
    const wrapper = mount(DashboardCard)
    expect(wrapper.find('[data-testid="loading-state"]').exists()).toBe(true)
    // 等请求落地再卸载，避免未完成的请求串到下一个用例的 handler
    await vi.waitFor(() =>
      expect(wrapper.find("[data-testid='dashboard-today-solved']").exists()).toBe(true),
    )
    wrapper.unmount()
  })

  it("有数据：今日 / 本周 / 生涯已解决题数 + 本周提交次数全部来自后端字段", async () => {
    seed()
    const { handler, periods } = useStatistics((period) =>
      period === "TODAY"
        ? { solved: 3, submits: 12 }
        : period === "WEEK"
          ? { solved: 9, submits: 7 }
          : { solved: 420, submits: 900 },
    )
    server.use(handler)
    const wrapper = mount(DashboardCard)
    await vi.waitFor(() =>
      expect(wrapper.find("[data-testid='dashboard-career-solved']").exists()).toBe(true),
    )
    expect(wrapper.find("[data-testid='dashboard-today-solved']").text()).toBe("3")
    expect(wrapper.find("[data-testid='dashboard-week-solved']").text()).toBe("9")
    // 本周提交次数取 WEEK 响应（7），不能用 TODAY 的 12，也不额外发请求
    expect(wrapper.find("[data-testid='dashboard-week-submits']").text()).toBe("7")
    // 生涯已解决题数只能来自 CAREER 响应（窗口响应不冒充生涯）
    expect(wrapper.find("[data-testid='dashboard-career-solved']").text()).toBe("420")
    expect(periods.sort()).toEqual(["CAREER", "TODAY", "WEEK"])
    expect(wrapper.text()).toContain("不含这些平台")
    expect(wrapper.text()).not.toContain("较上周")
    // AC 率整条删除：页面上不再出现该指标
    expect(wrapper.text()).not.toContain("AC 率")
    wrapper.unmount()
  })

  it("本周提交次数缺失时显示「—」，不当 0", async () => {
    seed()
    const { handler } = useStatistics((period) =>
      period === "TODAY" ? { solved: 3, submits: 12 } : { solved: 9, submits: null },
    )
    server.use(handler)
    const wrapper = mount(DashboardCard)
    await vi.waitFor(() =>
      expect(wrapper.find("[data-testid='dashboard-week-submits']").exists()).toBe(true),
    )
    expect(wrapper.find("[data-testid='dashboard-week-submits']").text()).toBe("—")
    expect(wrapper.find("[data-testid='dashboard-week-submits']").text()).not.toBe("0")
    wrapper.unmount()
  })

  it("失败：错误条可重试，重试后恢复数据", async () => {
    seed()
    let calls = 0
    server.use(
      http.get("/api/users/:id/statistics", () => {
        calls += 1
        if (calls === 1) return problemResponse(500, "INTERNAL", "统计服务暂时不可用")
        return HttpResponse.json(statistics("TODAY", 3))
      }),
    )
    const wrapper = mount(DashboardCard)
    await vi.waitFor(() => expect(wrapper.text()).toContain("统计服务暂时不可用"))
    const retry = wrapper.find('[data-testid="error-retry"]')
    expect(retry).toBeTruthy()
    await retry!.trigger("click")
    await vi.waitFor(() =>
      expect(wrapper.find("[data-testid='dashboard-today-solved']").exists()).toBe(true),
    )
    expect(calls).toBeGreaterThanOrEqual(4)
    wrapper.unmount()
  })

  it("字段缺失：四项都显示「—」并保留位置，不把「数据不可用」说成「还没刷题」", async () => {
    seed()
    server.use(
      http.get("/api/users/:id/statistics", ({ request }) => {
        const period = new URL(request.url).searchParams.get("period") ?? "CAREER"
        return HttpResponse.json(statisticsWithNulls(period, null, null))
      }),
    )
    const wrapper = mount(DashboardCard)
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="home-dashboard-metrics"]').exists()).toBe(true),
    )
    // 不是空态：缺失不等于 0，不能给「你还没刷题」的结论
    expect(wrapper.find('[data-testid="empty-state"]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain("还没有刷题数据")
    for (const testId of [
      "dashboard-today-solved",
      "dashboard-week-solved",
      "dashboard-week-submits",
      "dashboard-career-solved",
    ]) {
      expect(wrapper.get("[data-testid='" + testId + "']").text()).toBe("—")
    }
    wrapper.unmount()
  })

  it("真 0 与缺失可区分：0 照常显示「0」，缺的那项才「—」", async () => {
    seed()
    server.use(
      http.get("/api/users/:id/statistics", ({ request }) => {
        const period = new URL(request.url).searchParams.get("period") ?? "CAREER"
        const solved = period === "TODAY" ? 0 : period === "WEEK" ? 9 : 420
        return HttpResponse.json(statisticsWithNulls(period, solved, period === "WEEK" ? 0 : null))
      }),
    )
    const wrapper = mount(DashboardCard)
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="dashboard-career-solved"]').exists()).toBe(true),
    )
    expect(wrapper.find('[data-testid="home-dashboard-metrics"]').exists()).toBe(true)
    expect(wrapper.get("[data-testid='dashboard-today-solved']").text()).toBe("0")
    expect(wrapper.get("[data-testid='dashboard-week-submits']").text()).toBe("0")
    expect(wrapper.get("[data-testid='dashboard-career-solved']").text()).toBe("420")
    wrapper.unmount()
  })

  it("空态：三数与本周提交次数都是 0 时给「还没有刷题数据」", async () => {
    seed()
    const { handler } = useStatistics(() => ({ solved: 0, submits: 0 }))
    server.use(handler)
    const wrapper = mount(DashboardCard)
    await vi.waitFor(() => expect(wrapper.find('[data-testid="empty-state"]').exists()).toBe(true))
    expect(wrapper.find("[data-testid='home-dashboard-metrics']").exists()).toBe(false)
    wrapper.unmount()
  })
})
