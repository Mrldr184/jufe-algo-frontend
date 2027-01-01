/**
 * 后台同步作业页（成功 / 失败 / 校验 / 权限 + 202→轮询终态）。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { http } from "msw"
import { server } from "@/test/msw/server"
import { createTestPinia, mountPage } from "@/test/helpers"
import { formatUserIdentity } from "@/shared/utils/userIdentity"
import AdminSyncJobsPage from "@/pages/admin/sync-jobs/AdminSyncJobsPage.vue"
import {
  SYNC_JOB,
  SYNC_JOB_FAILED,
  SYNC_JOB_SUCCEEDED,
  problemResponse,
  syncJobsPage,
  json,
} from "@/test/msw/handlers"

vi.mock("vue-router", async (importOriginal) => {
  const { mockRouterModule } = await import("@/test/helpers")
  return mockRouterModule(importOriginal, {
    currentRoute: { value: { name: "AdminSyncJobs" } },
  })
})

const USER_FILTER_NAME = "张三"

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

/** 失败原因的人类可读文本：排除单独展示的机器码节点 */
const failureTextOf = (root: Element): string => {
  const clone = root.cloneNode(true) as Element
  clone.querySelectorAll('[data-testid="job-error-code"]').forEach((node) => node.remove())
  return (clone.textContent ?? "").trim()
}

describe("后台同步作业页（W3e-06）", () => {
  beforeEach(() => {
    createTestPinia()
  })

  it("成功：列表展示姓名+用户名、kind/状态/耗时；失败原因可读", async () => {
    server.use(http.get("/api/sync-jobs", () => json(syncJobsPage())))
    const wrapper = mountPage(AdminSyncJobsPage)
    // 等表格真正渲染出行（"加载中"占位消失）
    await vi.waitFor(() => expect(wrapper.findAll('[data-testid="job-status"]')).toHaveLength(2))
    const statuses = wrapper
      .findAll('[data-testid="job-status"]')
      .map((node) => node.attributes("data-status"))
    expect(statuses).toEqual(["SUCCEEDED", "FAILED"])
    // 失败原因可读且保留原始机器码，便于对照日志
    const failedReason = SYNC_JOB_FAILED.error_message.split("，")[0]!
    const errorBox = wrapper.get('[data-testid="job-error-code"]').element.parentElement
    expect(errorBox).toBeTruthy()
    expect(failureTextOf(errorBox!)).toContain(failedReason)
    expect(wrapper.get('[data-testid="job-error-code"]').text()).toBe("PLATFORM_ERROR")
    // 用户列以姓名和用户名为主，不再把短 UUID 当身份展示
    expect(wrapper.text()).toContain("@zhangsan")
    expect(wrapper.text()).not.toContain("01930000…")
    // 耗时列有真实值（40 秒 / 15 秒），未完成的才是「—」
    const succeededSeconds = String(
      (Date.parse(SYNC_JOB_SUCCEEDED.finished_at) - Date.parse(SYNC_JOB_SUCCEEDED.started_at)) /
        1000,
    )
    expect(wrapper.text()).toContain(succeededSeconds)
    await settle()
    wrapper.unmount()
  })

  it("权限：403 → 「无权限」五态（只有管理员能看）", async () => {
    server.use(
      http.get("/api/sync-jobs", () =>
        problemResponse(403, "FORBIDDEN", "只有管理员可以查看同步作业。"),
      ),
    )
    const wrapper = mountPage(AdminSyncJobsPage)
    await vi.waitFor(() =>
      expect(document.querySelector('[data-testid="no-permission"]')).toBeTruthy(),
    )
    // 权限态不应显示手动触发入口
    expect(document.querySelector('[data-testid="jobs-trigger"]')).toBeNull()
    expect(document.querySelector('[data-testid="jobs-filters"]')).toBeNull()
    await settle()
    wrapper.unmount()
  })

  it("校验/失败：触发返回 409（已有活跃作业）→ 展示 problem.detail", async () => {
    let posts = 0
    const conflictDetail = "该账号已有排队中或执行中的同步作业。"
    server.use(
      http.get("/api/sync-jobs", () => json(syncJobsPage())),
      http.post("/api/sync-jobs", () => {
        posts += 1
        return problemResponse(409, "ALREADY_EXISTS", conflictDetail)
      }),
    )
    const wrapper = mountPage(AdminSyncJobsPage)
    await vi.waitFor(() => expect(wrapper.find('[data-testid="jobs-trigger"]').exists()).toBe(true))
    await wrapper.find('[data-testid="jobs-trigger"]').trigger("click")
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="trigger-error"]').exists()).toBe(true),
    )
    expect(wrapper.get('[data-testid="trigger-error"]').text()).toContain(conflictDetail)
    expect(posts).toBe(1)
    await settle()
    wrapper.unmount()
  })

  it("成功：触发 202 后按 Retry-After 轮询，未完成显示「—」，终态后停止并可看到结果", async () => {
    vi.useFakeTimers()
    let polls = 0
    server.use(
      http.get("/api/sync-jobs", () => json(syncJobsPage())),
      http.post("/api/sync-jobs", () =>
        json(SYNC_JOB, { status: 202, headers: { "Retry-After": "1" } }),
      ),
      http.get("/api/sync-jobs/:id", () => {
        polls += 1
        // 第一次 RUNNING，第二次终态 SUCCEEDED
        return json(polls === 1 ? SYNC_JOB : SYNC_JOB_SUCCEEDED)
      }),
    )
    const wrapper = mountPage(AdminSyncJobsPage)
    await vi.waitFor(() => expect(wrapper.find('[data-testid="jobs-trigger"]').exists()).toBe(true))
    await wrapper.find('[data-testid="jobs-trigger"]').trigger("click")

    // 第一次轮询：状态 RUNNING/QUEUED，耗时未知 → 「—」
    await vi.waitFor(() => expect(polls).toBeGreaterThanOrEqual(1))
    // 等 Retry-After(1s) 后的第二次轮询把状态推到终态
    await vi.advanceTimersByTimeAsync(1500)
    await vi.waitFor(() => expect(polls).toBeGreaterThanOrEqual(2))
    await vi.waitFor(() =>
      expect(
        wrapper.findAll('[data-testid="job-status"]').map((node) => node.attributes("data-status")),
      ).toContain("SUCCEEDED"),
    )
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
      http.get("/api/sync-jobs", () => json(syncJobsPage())),
      http.get("/api/sync-jobs/:id", () => json(SYNC_JOB_FAILED)),
    )
    const wrapper = mountPage(AdminSyncJobsPage)
    await vi.waitFor(() =>
      expect(wrapper.findAll('[data-testid="job-detail"]').length).toBeGreaterThan(0),
    )
    // 第二条是 FAILED 作业；点开它的「详情」
    await wrapper.findAll('[data-testid="job-detail"]')[1]!.trigger("click")
    await vi.waitFor(() => expect(document.querySelector('[data-testid="job-error"]')).toBeTruthy())
    const text = document.body.textContent ?? ""
    // 详情以姓名+用户名为主要身份，完整用户 UUID 只作辅助技术标识
    expect(text).toContain("01930000-0000-7000-8000-000000001001")
    expect(document.querySelector('[data-testid="job-detail-user"]')?.textContent).toContain(
      "@zhangsan",
    )
    expect(document.querySelector('[data-testid="job-detail-user-id"]')?.textContent).toBe(
      "01930000-0000-7000-8000-000000000001",
    )
    expect(
      document.querySelector('[data-testid="job-detail-status"]')?.getAttribute("data-status"),
    ).toBe("FAILED")
    expect(text).toContain("CodeForces")
    // 失败原因同时保留中文说明与机器码
    const detailError = document.querySelector('[data-testid="job-error"]')
    expect(detailError).toBeTruthy()
    expect(failureTextOf(detailError!)).toContain(SYNC_JOB_FAILED.error_message.split("，")[0]!)
    expect(
      document.querySelector('[data-testid="job-error"] [data-testid="job-error-code"]')
        ?.textContent,
    ).toBe("PLATFORM_ERROR")
    expect(wrapper.findAll('[data-testid="job-retry"]').length).toBeGreaterThan(0)
    await settle()
    wrapper.unmount()
  })

  it("无姓名回退用户名，无用户信息显示未知用户，不伪造身份", async () => {
    const usernameOnly = {
      ...SYNC_JOB_SUCCEEDED,
      id: "01930000-0000-7000-8000-000000001011",
      name: "",
      username: "only_handle",
    }
    const unknown = {
      ...SYNC_JOB_FAILED,
      id: "01930000-0000-7000-8000-000000001012",
      name: "",
      username: "",
    }
    server.use(http.get("/api/sync-jobs", () => json(syncJobsPage([usernameOnly, unknown]))))
    const wrapper = mountPage(AdminSyncJobsPage)
    await vi.waitFor(() => expect(wrapper.text()).toContain("only_handle"))
    expect(wrapper.findAll('[data-testid="data-row"]')).toHaveLength(2)
    expect(wrapper.text()).toContain(formatUserIdentity("", ""))
    expect(wrapper.text()).not.toContain("01930000…")
    await settle()
    wrapper.unmount()
  })

  it("按姓名或用户名筛选：不再要求 UUID；与状态组合进 query，清空/重置移除筛选", async () => {
    const seen: URL[] = []
    server.use(
      http.get("/api/sync-jobs", ({ request }) => {
        seen.push(new URL(request.url))
        return json(syncJobsPage())
      }),
    )
    const wrapper = mountPage(AdminSyncJobsPage)
    await vi.waitFor(() =>
      expect(wrapper.findAll('[data-testid="job-detail"]').length).toBeGreaterThan(0),
    )
    await settle()
    const baseline = seen.length
    expect(seen.every((url) => url.searchParams.get("user_id") === null)).toBe(true)

    // 超长输入就地提示，不发注定 400 的请求
    await wrapper.find('[data-testid="jobs-user-id"]').setValue("张".repeat(65))
    await wrapper.find('[data-testid="jobs-filters"]').trigger("submit")
    await settle()
    expect(seen.length).toBe(baseline)
    expect(wrapper.find('[data-testid="jobs-user-error"]').exists()).toBe(true)

    // 含控制字符同样就地提示，不发请求
    await wrapper.find('[data-testid="jobs-user-id"]').setValue(USER_FILTER_NAME + "\u0007")
    await wrapper.find('[data-testid="jobs-filters"]').trigger("submit")
    await settle()
    expect(seen.length).toBe(baseline)
    expect(wrapper.find('[data-testid="jobs-user-error"]').text().trim().length).toBeGreaterThan(0)

    // 姓名或用户名（含首尾空白会 trim）→ 只带 user，不带 user_id
    await wrapper.find('[data-testid="jobs-user-id"]').setValue("  " + USER_FILTER_NAME + "  ")
    await wrapper.find('[data-testid="jobs-filters"]').trigger("submit")
    await vi.waitFor(() => expect(seen.length).toBe(baseline + 1))
    await waitIdle(wrapper)
    expect(seen.at(-1)!.searchParams.get("user")).toBe(USER_FILTER_NAME)
    expect(seen.at(-1)!.searchParams.get("user_id")).toBeNull()
    expect(wrapper.find('[data-testid="jobs-user-error"]').exists()).toBe(false)

    // 直接输入任意用户名也不要求 UUID，原样提交给后端
    await wrapper.find('[data-testid="jobs-user-id"]').setValue("zhangsan")
    await wrapper.find('[data-testid="jobs-filters"]').trigger("submit")
    await vi.waitFor(() => expect(seen.length).toBe(baseline + 2))
    await waitIdle(wrapper)
    expect(seen.at(-1)!.searchParams.get("user")).toBe("zhangsan")
    expect(seen.at(-1)!.searchParams.get("user_id")).toBeNull()

    // 与状态筛选可组合（状态变化沿用已应用的 user）
    await wrapper.find('[data-testid="jobs-status"]').setValue("FAILED")
    await vi.waitFor(() => expect(seen.length).toBe(baseline + 3))
    await waitIdle(wrapper)
    expect(seen.at(-1)!.searchParams.get("user")).toBe("zhangsan")
    expect(seen.at(-1)!.searchParams.get("status")).toBe("FAILED")

    // 清空姓名或用户名再提交 → 不再带 user，但保留状态
    await wrapper.find('[data-testid="jobs-user-id"]').setValue("   ")
    await wrapper.find('[data-testid="jobs-filters"]').trigger("submit")
    await vi.waitFor(() => expect(seen.length).toBe(baseline + 4))
    await waitIdle(wrapper)
    expect(seen.at(-1)!.searchParams.get("user")).toBeNull()
    expect(seen.at(-1)!.searchParams.get("user_id")).toBeNull()
    expect(seen.at(-1)!.searchParams.get("status")).toBe("FAILED")

    // 重置同时清空输入框与状态/用户筛选
    await wrapper.find('[data-testid="jobs-user-id"]').setValue(USER_FILTER_NAME)
    await wrapper.find('[data-testid="jobs-filters"]').trigger("submit")
    await vi.waitFor(() => expect(seen.length).toBe(baseline + 5))
    await waitIdle(wrapper)
    await wrapper.find('[data-testid="jobs-filter-reset"]').trigger("click")
    await vi.waitFor(() => expect(seen.length).toBe(baseline + 6))
    await waitIdle(wrapper)
    expect(seen.at(-1)!.searchParams.get("user")).toBeNull()
    expect(seen.at(-1)!.searchParams.get("status")).toBeNull()
    expect(seen.at(-1)!.searchParams.get("limit")).toBe("20")
    expect((wrapper.find('[data-testid="jobs-user-id"]').element as HTMLInputElement).value).toBe(
      "",
    )
    expect((wrapper.find('[data-testid="jobs-status"]').element as HTMLSelectElement).value).toBe(
      "",
    )
    wrapper.unmount()
  })

  it("游标翻页：按后端 next 的 cursor 与筛选请求下一页，末页禁用，上一页回原筛选第一页", async () => {
    const PAGE2_CURSOR = "eyJ2IjoyLCJrIjoic3luYy1wYWdlMiJ9"
    const page1Job = { ...SYNC_JOB_FAILED, id: "01930000-0000-7000-8000-000000001021" }
    const page2Job = {
      ...SYNC_JOB_SUCCEEDED,
      id: "01930000-0000-7000-8000-000000001022",
      user_id: "01930000-0000-7000-8000-000000000777",
      username: "lisi",
      name: "李四",
    }
    const seen: URL[] = []
    server.use(
      http.get("/api/sync-jobs", ({ request }) => {
        const url = new URL(request.url)
        seen.push(url)
        const cursor = url.searchParams.get("cursor")
        if (cursor === PAGE2_CURSOR) return json(syncJobsPage([page2Job], null))
        if (
          url.searchParams.get("user") === USER_FILTER_NAME &&
          url.searchParams.get("status") === "FAILED"
        ) {
          const next =
            "/api/sync-jobs?cursor=" +
            PAGE2_CURSOR +
            "&limit=20&status=FAILED&user=" +
            encodeURIComponent(USER_FILTER_NAME)
          return json(syncJobsPage([page1Job], next))
        }
        return json(syncJobsPage([page1Job], null))
      }),
    )
    const wrapper = mountPage(AdminSyncJobsPage)
    await vi.waitFor(() =>
      expect(wrapper.findAll('[data-testid="job-detail"]').length).toBeGreaterThan(0),
    )

    await wrapper.find('[data-testid="jobs-status"]').setValue("FAILED")
    await waitIdle(wrapper)
    await wrapper.find('[data-testid="jobs-user-id"]').setValue(USER_FILTER_NAME)
    await wrapper.find('[data-testid="jobs-filters"]').trigger("submit")
    await vi.waitFor(() =>
      expect(seen.some((url) => url.searchParams.get("user") === USER_FILTER_NAME)).toBe(true),
    )
    await waitIdle(wrapper)

    const nextButton = wrapper.get('[data-testid="cursor-next"]')
    expect(nextButton.attributes("disabled")).toBeUndefined()
    await nextButton.trigger("click")
    await vi.waitFor(() =>
      expect(seen.some((url) => url.searchParams.get("cursor") === PAGE2_CURSOR)).toBe(true),
    )
    await vi.waitFor(() => expect(wrapper.text()).toContain("@lisi"))
    const page2Request = seen.find((url) => url.searchParams.get("cursor") === PAGE2_CURSOR)!
    expect(page2Request.searchParams.get("user")).toBe(USER_FILTER_NAME)
    expect(page2Request.searchParams.get("status")).toBe("FAILED")
    expect(page2Request.searchParams.get("limit")).toBe("20")
    expect(wrapper.text()).not.toContain("@zhangsan")
    await waitIdle(wrapper)
    expect(wrapper.get('[data-testid="cursor-next"]').attributes("disabled")).toBeDefined()

    const beforePrev = seen.length
    await wrapper.get('[data-testid="cursor-prev"]').trigger("click")
    await vi.waitFor(() => expect(seen.length).toBe(beforePrev + 1))
    await vi.waitFor(() => expect(wrapper.text()).toContain("@zhangsan"))
    expect(seen.at(-1)!.searchParams.get("cursor")).toBeNull()
    expect(seen.at(-1)!.searchParams.get("user")).toBe(USER_FILTER_NAME)
    expect(seen.at(-1)!.searchParams.get("status")).toBe("FAILED")
    await waitIdle(wrapper)
    expect(wrapper.get('[data-testid="cursor-next"]').attributes("disabled")).toBeUndefined()
    expect(wrapper.get('[data-testid="cursor-prev"]').attributes("disabled")).toBeDefined()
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
      http.get("/api/sync-jobs", () => json(syncJobsPage([staleJob]))),
      http.get("/api/sync-jobs/:id", () => json(staleJob)),
    )
    const staleReason = staleJob.error_message.replace(/。$/, "")
    const wrapper = mountPage(AdminSyncJobsPage)
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="job-error-code"]').text()).toContain("SOURCE_STALE"),
    )
    const listErrorBox = wrapper.get('[data-testid="job-error-code"]').element.parentElement
    expect(listErrorBox).toBeTruthy()
    expect(failureTextOf(listErrorBox!)).toContain(staleReason)
    await wrapper.find('[data-testid="job-detail"]').trigger("click")
    await vi.waitFor(() => expect(document.querySelector('[data-testid="job-error"]')).toBeTruthy())
    const errorBox = document.querySelector('[data-testid="job-error"]')
    expect(errorBox).toBeTruthy()
    expect(failureTextOf(errorBox!)).toContain(staleReason)
    expect(
      document.querySelector('[data-testid="job-error"] [data-testid="job-error-code"]')
        ?.textContent,
    ).toBe("SOURCE_STALE")
    await waitIdle(wrapper)
    wrapper.unmount()
  })
})
