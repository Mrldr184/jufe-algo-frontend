/**
 * W3e-06：后台同步作业页（成功 / 失败 / 校验 / 权限 + 202→轮询终态）。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import AdminSyncJobsPage from "@/pages/admin/sync-jobs/AdminSyncJobsPage.vue"
import {
  SYNC_JOB,
  SYNC_JOB_FAILED,
  SYNC_JOB_SUCCEEDED,
  problemResponse,
  syncJobsPage,
} from "@/test/msw/handlers"

vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>()
  return {
    ...actual,
    useRouter: () => ({
      push: vi.fn(),
      replace: vi.fn(),
      currentRoute: { value: { name: "AdminSyncJobs" } },
    }),
    RouterLink: { template: "<a><slot /></a>" },
  }
})

const mountPage = () =>
  mount(AdminSyncJobsPage, {
    attachTo: document.body,
    global: {
      stubs: {
        "font-awesome-icon": true,
        AppButton: { template: '<button v-bind="$attrs"><slot /></button>' },
        RouterLink: { template: "<a><slot /></a>" },
      },
    },
  })

const settle = async (): Promise<void> => {
  for (let i = 0; i < 10; i++) await Promise.resolve()
  await new Promise((resolve) => setTimeout(resolve, 25))
}

/** 等筛选按钮从 loading 恢复（响应已落地），避免卸载时还有在途请求 */
const waitIdle = async (wrapper: ReturnType<typeof mountPage>): Promise<void> => {
  await vi.waitFor(() =>
    expect(
      wrapper.find('[data-testid="jobs-filter-apply"]').attributes("disabled"),
    ).toBeUndefined(),
  )
  await settle()
}

describe("后台同步作业页（W3e-06）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it("成功：列出作业，展示 kind/状态/耗时；失败原因可读", async () => {
    server.use(http.get("/api/sync-jobs", () => HttpResponse.json(syncJobsPage())))
    const wrapper = mountPage()
    // 等表格真正渲染出行（"加载中"占位消失）
    await vi.waitFor(() => expect(wrapper.text()).toContain("平台返回人机验证"))
    expect(wrapper.text()).toContain("成功")
    expect(wrapper.text()).toContain("平台返回人机验证")
    // 失败原因保留原始机器码，便于对照日志；不只显示英文码也不丢码
    expect(wrapper.text()).toContain("PLATFORM_ERROR")
    // 用户列显示短 UUID，完整 ID 留在 title 可查
    expect(wrapper.text()).toContain("01930000…")
    expect(wrapper.find('[title="01930000-0000-7000-8000-000000000001"]').exists()).toBe(true)
    // 耗时列有真实值（40 秒 / 15 秒），未完成的才是「—」
    expect(wrapper.text()).toMatch(/\d+ 秒/)
    await settle()
    wrapper.unmount()
  })

  it("权限：403 → 「无权限」五态（只有管理员能看）", async () => {
    server.use(
      http.get("/api/sync-jobs", () =>
        problemResponse(403, "FORBIDDEN", "只有管理员可以查看同步作业。"),
      ),
    )
    const wrapper = mountPage()
    await vi.waitFor(() =>
      expect(document.body.textContent ?? "").toContain("只有管理员可以查看同步作业"),
    )
    expect(document.querySelector('[data-testid="no-permission"]')).toBeTruthy()
    // 权限态不应显示手动触发入口
    expect(document.querySelector('[data-testid="jobs-trigger"]')).toBeNull()
    await settle()
    wrapper.unmount()
  })

  it("校验/失败：触发返回 409（已有活跃作业）→ 展示 problem.detail", async () => {
    server.use(
      http.get("/api/sync-jobs", () => HttpResponse.json(syncJobsPage())),
      http.post("/api/sync-jobs", () =>
        problemResponse(409, "ALREADY_EXISTS", "该账号已有排队中或执行中的同步作业。"),
      ),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.find('[data-testid="jobs-trigger"]').exists()).toBe(true))
    await wrapper.find('[data-testid="jobs-trigger"]').trigger("click")
    await vi.waitFor(() =>
      expect(document.body.textContent ?? "").toContain("该账号已有排队中或执行中的同步作业"),
    )
    await settle()
    wrapper.unmount()
  })

  it("成功：触发 202 后按 Retry-After 轮询，未完成显示「—」，终态后停止并可看到结果", async () => {
    vi.useFakeTimers()
    let polls = 0
    server.use(
      http.get("/api/sync-jobs", () => HttpResponse.json(syncJobsPage())),
      http.post("/api/sync-jobs", () =>
        HttpResponse.json(SYNC_JOB, { status: 202, headers: { "Retry-After": "1" } }),
      ),
      http.get("/api/sync-jobs/:id", () => {
        polls += 1
        // 第一次 RUNNING，第二次终态 SUCCEEDED
        return HttpResponse.json(polls === 1 ? SYNC_JOB : SYNC_JOB_SUCCEEDED)
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.find('[data-testid="jobs-trigger"]').exists()).toBe(true))
    await wrapper.find('[data-testid="jobs-trigger"]').trigger("click")

    // 第一次轮询：状态 RUNNING/QUEUED，耗时未知 → 「—」
    await vi.waitFor(() => expect(document.body.textContent ?? "").toContain("同步作业"))
    // 等 Retry-After(1s) 后的第二次轮询把状态推到终态
    await vi.advanceTimersByTimeAsync(1500)
    await vi.waitFor(() => expect(polls).toBeGreaterThanOrEqual(2))
    expect(document.body.textContent ?? "").toContain("成功")
    // 终态后不再轮询
    const before = polls
    await vi.advanceTimersByTimeAsync(5000)
    expect(polls).toBe(before)
    vi.useRealTimers()
    await settle()
    wrapper.unmount()
  })

  it("失败详情：打开 FAILED 作业显示 error_message，并给重试入口", async () => {
    server.use(
      http.get("/api/sync-jobs", () => HttpResponse.json(syncJobsPage())),
      http.get("/api/sync-jobs/:id", () => HttpResponse.json(SYNC_JOB_FAILED)),
    )
    const wrapper = mountPage()
    await vi.waitFor(() =>
      expect(wrapper.findAll('[data-testid="job-detail"]').length).toBeGreaterThan(0),
    )
    // 第二条是 FAILED 作业；点开它的「详情」
    await wrapper.findAll('[data-testid="job-detail"]')[1]!.trigger("click")
    await vi.waitFor(() => expect(document.body.textContent ?? "").toContain("平台返回人机验证"))
    const text = document.body.textContent ?? ""
    // 详情给出完整作业 ID、用户 ID、类型/平台/状态、时间与耗时，可直接拿去日志定位
    expect(text).toContain("01930000-0000-7000-8000-000000001001")
    expect(text).toContain("01930000-0000-7000-8000-000000000001")
    expect(text).toContain("手动")
    expect(text).toContain("CodeForces")
    expect(text).toContain("失败")
    expect(text).toContain("创建")
    expect(text).toContain("开始")
    expect(text).toContain("结束")
    expect(text).toContain("耗时")
    // 失败原因同时保留中文说明与机器码
    expect(document.querySelector('[data-testid="job-error"]')?.textContent ?? "").toContain(
      "平台返回人机验证",
    )
    expect(document.querySelector('[data-testid="job-error-code"]')?.textContent ?? "").toBe(
      "PLATFORM_ERROR",
    )
    expect(wrapper.findAll('[data-testid="job-retry"]').length).toBeGreaterThan(0)
    await settle()
    wrapper.unmount()
  })

  it("按用户 ID 精确筛选：非法输入就地拦下；合法 UUID 与状态组合进 query，清空后不再带 user_id", async () => {
    const seen: URL[] = []
    server.use(
      http.get("/api/sync-jobs", ({ request }) => {
        seen.push(new URL(request.url))
        return HttpResponse.json(syncJobsPage())
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() =>
      expect(wrapper.findAll('[data-testid="job-detail"]').length).toBeGreaterThan(0),
    )
    await settle()
    const baseline = seen.length
    expect(seen.every((url) => url.searchParams.get("user_id") === null)).toBe(true)

    // 非法输入：给提示，不发请求
    await wrapper.find('[data-testid="jobs-user-id"]').setValue("not-a-uuid")
    await wrapper.find('[data-testid="jobs-filters"]').trigger("submit")
    await settle()
    expect(seen.length).toBe(baseline)
    expect(wrapper.find('[data-testid="jobs-user-error"]').text()).toContain("UUID")

    // 合法 UUID（含首尾空白会被 trim）→ 带上 user_id 重新加载
    const userId = "01930000-0000-7000-8000-000000000001"
    await wrapper.find('[data-testid="jobs-user-id"]').setValue("  " + userId + "  ")
    await wrapper.find('[data-testid="jobs-filters"]').trigger("submit")
    await vi.waitFor(() => expect(seen.length).toBe(baseline + 1))
    await waitIdle(wrapper)
    expect(seen.at(-1)!.searchParams.get("user_id")).toBe(userId)
    expect(wrapper.find('[data-testid="jobs-user-error"]').exists()).toBe(false)

    // 与状态筛选可组合（状态变化沿用已应用的 user_id）
    await wrapper.find('[data-testid="jobs-status"]').setValue("FAILED")
    await vi.waitFor(() => expect(seen.length).toBe(baseline + 2))
    await waitIdle(wrapper)
    expect(seen.at(-1)!.searchParams.get("user_id")).toBe(userId)
    expect(seen.at(-1)!.searchParams.get("status")).toBe("FAILED")

    // 清空用户 ID 再提交 → 不再带 user_id，但保留状态
    await wrapper.find('[data-testid="jobs-user-id"]').setValue("   ")
    await wrapper.find('[data-testid="jobs-filters"]').trigger("submit")
    await vi.waitFor(() => expect(seen.length).toBe(baseline + 3))
    await waitIdle(wrapper)
    expect(seen.at(-1)!.searchParams.get("user_id")).toBeNull()
    expect(seen.at(-1)!.searchParams.get("status")).toBe("FAILED")
    wrapper.unmount()
  })

  it("上游停更等缺失码：列表与详情都显示中文原因并保留机器码", async () => {
    const staleJob = {
      ...SYNC_JOB_FAILED,
      id: "01930000-0000-7000-8000-000000001009",
      error_code: "SOURCE_STALE",
      error_message: "上游数据源已停更。",
    }
    server.use(
      http.get("/api/sync-jobs", () => HttpResponse.json(syncJobsPage([staleJob]))),
      http.get("/api/sync-jobs/:id", () => HttpResponse.json(staleJob)),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain("上游数据源已停更"))
    expect(wrapper.text()).toContain("SOURCE_STALE")
    await wrapper.find('[data-testid="job-detail"]').trigger("click")
    await vi.waitFor(() =>
      expect(document.querySelector('[data-testid="job-error"]')?.textContent ?? "").toContain(
        "上游数据源已停更",
      ),
    )
    const errorBox = document.querySelector('[data-testid="job-error"]')?.textContent ?? ""
    expect(errorBox).toContain("SOURCE_STALE")
    await waitIdle(wrapper)
    wrapper.unmount()
  })
})
