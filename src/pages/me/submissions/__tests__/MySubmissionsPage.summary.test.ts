/**
 * 「我的提交」页的力扣汇总条：筛选卡下方显示生涯 AC / 近 24h +K / 上次汇总时间。
 *
 * 行为口径（数据语义，不锁布局）：
 * - 未绑定或没有快照 → 整条不出现；
 * - 有快照但没有 24h 基线 → 只显示生涯 AC 与上次汇总时间（不出现 +K）；
 * - 刷新按钮同时刷新列表与汇总条。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { flushPromises, mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import { useAuthStore } from "@/shared/stores/auth"
import MySubmissionsPage from "@/pages/me/submissions/MySubmissionsPage.vue"

vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>()
  return {
    ...actual,
    useRouter: () => ({
      push: vi.fn(),
      replace: vi.fn(),
      currentRoute: { value: { name: "MeSubmissions" } },
    }),
    RouterLink: { props: ["to"], template: '<a :href="String(to)"><slot /></a>' },
  }
})

// 只做透传：父组件的 @click 由 fallthrough attrs 挂到原生按钮上。
// 不要再 $emit('click')，否则一次点击会触发两次（attrs + emit）。
const stubs = {
  "font-awesome-icon": true,
  AppButton: { template: '<button v-bind="$attrs"><slot /></button>' },
  ConfirmDialog: { template: "<div />" },
}

const PAGE_LINKS = {
  self: "/api/submissions",
  first: "/api/submissions",
  prev: null,
  next: null,
  last: "/api/submissions",
}

const seed = (): void => {
  useAuthStore().setSession({
    user: {
      id: "01930000-0000-7000-8000-000000000101",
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

const mountPage = () => mount(MySubmissionsPage, { attachTo: document.body, global: { stubs } })

/** 提交列表：内容不参与汇总条断言，给一份可用空页即可。 */
const mockSubmissions = (calls?: { count: number }): void => {
  server.use(
    http.get("/api/submissions", () => {
      if (calls) calls.count += 1
      return HttpResponse.json({
        items: [],
        availability: { history_available: true, excluded_platforms: [], reason: null },
        ...PAGE_LINKS,
      })
    }),
  )
}

const LEETCODE_ROW = {
  platform: "LEETCODE",
  bound: true,
  solved: 120,
  ac_submits: 140,
  submits: 160,
  submit_history_available: false,
  daily_ac_available: false,
  observed_at: "2026-12-08T02:00:00Z",
  previous_observed_at: "2026-12-07T02:00:00Z",
  previous_solved: 114,
  delta_24h: 6,
}

const mockPlatforms = (row: Record<string, unknown>): void => {
  server.use(
    http.get("/api/users/:id/statistics/platforms", () =>
      HttpResponse.json({ items: [{ ...LEETCODE_ROW, ...row }] }),
    ),
  )
}

describe("页面文案：只服务使用者", () => {
  beforeEach(() => setActivePinia(createPinia()))

  it("筛选区不出现维护者自证（「不用 0 冒充」是内部口径，不进界面）", async () => {
    seed()
    mockSubmissions()
    mockPlatforms({})
    const wrapper = mountPage()
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="submissions-refresh"]').exists()).toBe(true),
    )
    expect(wrapper.text()).not.toContain("不用 0 冒充")
    expect(wrapper.text()).not.toContain("显式标注，不用")
    wrapper.unmount()
  })
})

describe("P10 力扣汇总条", () => {
  beforeEach(() => setActivePinia(createPinia()))

  it("有基线：显示生涯 AC、近 24h +K 与上次汇总时间", async () => {
    seed()
    mockSubmissions()
    mockPlatforms({})
    const wrapper = mountPage()

    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="leetcode-summary"]').exists()).toBe(true),
    )
    const summary = wrapper.get('[data-testid="leetcode-summary"]')
    expect(summary.get('[data-testid="leetcode-summary-solved"]').attributes("data-solved")).toBe(
      "120",
    )
    expect(summary.get('[data-testid="leetcode-summary-delta"]').attributes("data-delta")).toBe("6")
    expect(
      summary.get('[data-testid="leetcode-summary-observed-at"]').attributes("data-observed-at"),
    ).toBe("2026-12-08T02:00:00Z")
    wrapper.unmount()
  })

  it("无基线：只显示生涯 AC 与上次汇总时间，不显示 +K", async () => {
    seed()
    mockSubmissions()
    mockPlatforms({ previous_observed_at: null, previous_solved: null, delta_24h: null })
    const wrapper = mountPage()

    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="leetcode-summary"]').exists()).toBe(true),
    )
    expect(wrapper.find('[data-testid="leetcode-summary-solved"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="leetcode-summary-observed-at"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="leetcode-summary-delta"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it("未绑定 / 没有快照：整条不出现", async () => {
    seed()
    mockSubmissions()
    mockPlatforms({ bound: false, solved: null, observed_at: null })
    const unbound = mountPage()
    await vi.waitFor(() =>
      expect(unbound.find('[data-testid="submissions-refresh"]').exists()).toBe(true),
    )
    await flushPromises()
    expect(unbound.find('[data-testid="leetcode-summary"]').exists()).toBe(false)
    unbound.unmount()

    mockPlatforms({ observed_at: null })
    const noSnapshot = mountPage()
    await vi.waitFor(() =>
      expect(noSnapshot.find('[data-testid="submissions-refresh"]').exists()).toBe(true),
    )
    await flushPromises()
    expect(noSnapshot.find('[data-testid="leetcode-summary"]').exists()).toBe(false)
    noSnapshot.unmount()
  })

  it("刷新：列表与汇总条一起重新请求", async () => {
    seed()
    const submissionCalls = { count: 0 }
    let platformCalls = 0
    mockSubmissions(submissionCalls)
    server.use(
      http.get("/api/users/:id/statistics/platforms", () => {
        platformCalls += 1
        return HttpResponse.json({ items: [LEETCODE_ROW] })
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(platformCalls).toBe(1))
    await flushPromises()

    await wrapper.get('[data-testid="submissions-refresh"]').trigger("click")
    await vi.waitFor(() => expect(platformCalls).toBe(2))
    expect(submissionCalls.count).toBe(2)
    wrapper.unmount()
  })
})
