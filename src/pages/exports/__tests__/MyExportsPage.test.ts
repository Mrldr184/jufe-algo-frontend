/**
 * W5-11：我的导出页（空态 / 轮询 RUNNING→SUCCEEDED 出下载 / 下载 409 继续轮询 / 410 禁用）。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import { problemResponse } from "@/test/msw/handlers"
import MyExportsPage from "@/pages/exports/MyExportsPage.vue"
import type { ExportJob, ExportJobsPage } from "@/features/exports"

vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>()
  return {
    ...actual,
    useRouter: () => ({
      push: vi.fn(),
      replace: vi.fn(),
      currentRoute: { value: { path: "/me/exports", name: "MyExports" } },
    }),
    RouterLink: { template: "<a><slot /></a>" },
  }
})

const runningJob: ExportJob = {
  id: "01930000-0000-7000-8000-0000000e0001",
  target_type: "CLASS",
  target_id: "01930000-0000-7000-8000-000000000301",
  format: "CSV",
  package_format: "ZIP",
  status: "RUNNING",
  rows: 0,
  students: 0,
  bytes: 0,
  error_code: null,
  created_at: "2026-12-08T03:00:00Z",
  finished_at: null,
  expires_at: null,
  downloadable: false,
}

const succeededJob: ExportJob = {
  ...runningJob,
  status: "SUCCEEDED",
  rows: 128,
  students: 3,
  bytes: 2048,
  finished_at: "2026-12-08T03:00:10Z",
  expires_at: "2099-12-09T03:00:10Z",
  downloadable: true,
}

const pageOf = (items: ExportJob[]): ExportJobsPage => ({
  items,
  self: "/api/export-jobs?limit=20",
  first: "/api/export-jobs?limit=20",
  prev: null,
  next: null,
  last: "",
})

const mountPage = () =>
  mount(MyExportsPage, {
    attachTo: document.body,
    global: {
      stubs: {
        "font-awesome-icon": true,
      },
    },
  })

describe("我的导出页（W5-11）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it("空态：没有导出任务时给出原因和「新建导出」动作", async () => {
    server.use(http.get("/api/export-jobs", () => HttpResponse.json(pageOf([]))))
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.find('[data-testid="empty-new"]').exists()).toBe(true))
    expect(wrapper.find('[data-testid="exports-new"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="empty-new"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it("轮询：QUEUED/RUNNING 自动刷新，RUNNING→SUCCEEDED 后出现「下载」", async () => {
    vi.useFakeTimers()
    let polls = 0
    server.use(
      http.get("/api/export-jobs", () => HttpResponse.json(pageOf([runningJob]))),
      http.get("/api/export-jobs/:id", () => {
        polls += 1
        return HttpResponse.json(polls >= 2 ? succeededJob : runningJob)
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain("生成中"))
    await vi.advanceTimersByTimeAsync(3100)
    // 第一次轮询仍 RUNNING，再等一拍到 SUCCEEDED
    await vi.advanceTimersByTimeAsync(3100)
    await vi.waitFor(() => expect(wrapper.find('[data-testid="download"]').exists()).toBe(true), {
      timeout: 3000,
    })
    expect(polls).toBeGreaterThanOrEqual(2)
    expect(wrapper.text()).toContain("已完成")
    vi.useRealTimers()
    wrapper.unmount()
  })

  it("下载 409：提示「尚未完成」并继续轮询该作业", async () => {
    vi.useFakeTimers()
    let fileRequests = 0
    let jobPolls = 0
    server.use(
      http.get("/api/export-jobs", () => HttpResponse.json(pageOf([succeededJob]))),
      http.get("/api/export-jobs/:id", () => {
        jobPolls += 1
        // 服务端语义：文件还没真正落盘 → downloadable 仍是 false
        return HttpResponse.json({ ...succeededJob, downloadable: false })
      }),
      http.get("/api/export-jobs/:id/file", () => {
        fileRequests += 1
        return problemResponse(409, "FAILED_PRECONDITION", "导出文件尚未生成完成。")
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.find('[data-testid="download"]').exists()).toBe(true))
    await wrapper.find('[data-testid="download"]').trigger("click")
    await vi.waitFor(() => expect(document.body.textContent ?? "").toContain("尚未完成"))
    expect(fileRequests).toBe(1)
    await vi.advanceTimersByTimeAsync(3100)
    await vi.waitFor(() => expect(jobPolls).toBeGreaterThan(0))
    vi.useRealTimers()
    wrapper.unmount()
  })

  it("下载 410：提示已过期并禁用下载", async () => {
    server.use(
      http.get("/api/export-jobs", () => HttpResponse.json(pageOf([succeededJob]))),
      http.get("/api/export-jobs/:id/file", () =>
        problemResponse(410, "GONE", "导出文件已过期或已被清理，请重新创建导出。"),
      ),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.find('[data-testid="download"]').exists()).toBe(true))
    await wrapper.find('[data-testid="download"]').trigger("click")
    await vi.waitFor(() => expect(document.body.textContent ?? "").toContain("已过期，请重新导出"))
    const expired = wrapper.find('[data-testid="download-expired"]')
    expect(expired.exists()).toBe(true)
    expect(expired.attributes("disabled")).toBeDefined()
    wrapper.unmount()
  })

  it("下载 404：行级错误提示（任务不存在）", async () => {
    server.use(
      http.get("/api/export-jobs", () => HttpResponse.json(pageOf([succeededJob]))),
      http.get("/api/export-jobs/:id/file", () =>
        problemResponse(404, "NOT_FOUND", "导出任务不存在。"),
      ),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.find('[data-testid="download"]').exists()).toBe(true))
    await wrapper.find('[data-testid="download"]').trigger("click")
    await vi.waitFor(() =>
      expect(document.body.textContent ?? "").toContain("导出任务不存在或已删除"),
    )
    wrapper.unmount()
  })
})
