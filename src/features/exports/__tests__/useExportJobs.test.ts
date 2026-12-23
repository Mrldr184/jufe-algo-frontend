/**
 * W5-11：useExportJobs 游标加载 + 自动轮询（RUNNING→终态停）+ 2 分钟超时。
 */
import { defineComponent, h, onMounted } from "vue"
import { mount } from "@vue/test-utils"
import { describe, expect, it } from "vitest"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import { useExportJobs } from "../useExportJobs"
import type { ExportJob, ExportJobsPage } from "../api"

const baseJob: ExportJob = {
  id: "01930000-0000-7000-8000-00000000e101",
  target_type: "USER",
  target_id: null,
  format: "CSV",
  package_format: "SINGLE_FILE",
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

const succeeded: ExportJob = {
  ...baseJob,
  status: "SUCCEEDED",
  rows: 12,
  students: 1,
  bytes: 256,
  finished_at: "2026-12-08T03:00:10Z",
  expires_at: "2026-12-09T03:00:10Z",
  downloadable: true,
}

const secondJob: ExportJob = {
  ...succeeded,
  id: "01930000-0000-7000-8000-00000000e102",
}

const pageOf = (items: ExportJob[], next: string | null = null): ExportJobsPage => ({
  items,
  self: "/api/export-jobs?limit=20",
  first: "/api/export-jobs?limit=20",
  prev: null,
  next,
  last: "",
})

const mountProbe = (options: Parameters<typeof useExportJobs>[0]) => {
  let api: ReturnType<typeof useExportJobs> | null = null
  const Probe = defineComponent({
    setup() {
      api = useExportJobs(options)
      onMounted(() => {
        void api?.refresh()
      })
      return () => h("div")
    },
  })
  const wrapper = mount(Probe)
  return { wrapper, api: api as unknown as ReturnType<typeof useExportJobs> }
}

describe("useExportJobs（W5-11）", () => {
  it("轮询把 RUNNING 推到 SUCCEEDED，终态后停止", async () => {
    server.use(
      http.get("/api/export-jobs", () => HttpResponse.json(pageOf([baseJob]))),
      http.get("/api/export-jobs/:id", () => HttpResponse.json(succeeded)),
    )
    const { wrapper, api } = mountProbe({ intervalMs: 20, maxPollMs: 5000 })
    await vi.waitFor(() => expect(api.polling.value).toBe(true))
    await vi.waitFor(() => expect(api.rows.value[0]?.status).toBe("SUCCEEDED"), {
      timeout: 2000,
    })
    await vi.waitFor(() => expect(api.polling.value).toBe(false))
    expect(api.activeCount.value).toBe(0)
    wrapper.unmount()
  })

  it("持续未完成超过 maxPollMs → 停止并给 2 分钟超时提示", async () => {
    server.use(
      http.get("/api/export-jobs", () => HttpResponse.json(pageOf([baseJob]))),
      http.get("/api/export-jobs/:id", () => HttpResponse.json(baseJob)),
    )
    const { wrapper, api } = mountProbe({ intervalMs: 10, maxPollMs: 40 })
    await vi.waitFor(() => expect(api.pollTimedOut.value).toBe(true), { timeout: 2000 })
    expect(api.polling.value).toBe(false)
    expect(api.pollError.value).toContain("2 分钟")
    wrapper.unmount()
  })

  it("游标加载更多：第二页追加而不是替换", async () => {
    const cursors: Array<string | null> = []
    server.use(
      http.get("/api/export-jobs", ({ request }) => {
        const cursor = new URL(request.url).searchParams.get("cursor")
        cursors.push(cursor)
        if (cursor === null) {
          return HttpResponse.json(pageOf([succeeded], "/api/export-jobs?limit=20&cursor=page2"))
        }
        return HttpResponse.json(pageOf([secondJob]))
      }),
    )
    const { wrapper, api } = mountProbe({ intervalMs: 5000, maxPollMs: 10000 })
    await vi.waitFor(() => expect(api.rows.value.length).toBe(1))
    expect(api.hasMore.value).toBe(true)
    await api.loadMore()
    await vi.waitFor(() => expect(api.rows.value.length).toBe(2))
    expect(api.rows.value.map((item) => item.id)).toEqual([succeeded.id, secondJob.id])
    expect(api.hasMore.value).toBe(false)
    expect(cursors).toEqual([null, "page2"])
    wrapper.unmount()
  })
})
