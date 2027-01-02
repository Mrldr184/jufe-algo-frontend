/**
 * useExportJobs 游标加载 + 自动轮询（RUNNING→终态停 / 404 阻断）+ 2 分钟超时 + 隐藏暂停。
 */
import { defineComponent, h, onMounted } from "vue"
import { mount } from "@vue/test-utils"
import { describe, expect, it } from "vitest"
import { http } from "msw"
import { exportJob, exportJobsPage, json, problemResponse } from "@/test/msw/handlers"
import { server } from "@/test/msw/server"
import { useExportJobs } from "../useExportJobs"
import type { ExportJob } from "../api"

const baseJob: ExportJob = exportJob({
  id: "01930000-0000-7000-8000-00000000e101",
  status: "RUNNING",
})

const succeeded: ExportJob = {
  ...baseJob,
  status: "SUCCEEDED",
  rows: 12,
  students: 1,
  bytes: 256,
  finished_at: "2026-12-08T03:00:10Z",
  downloadable: true,
}

const secondJob: ExportJob = {
  ...succeeded,
  id: "01930000-0000-7000-8000-00000000e102",
}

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
      http.get("/api/export-jobs", () => json(exportJobsPage([baseJob]))),
      http.get("/api/export-jobs/:id", () => json(succeeded)),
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

  it("轮询遇到 404：标记行 blocked、提示仅保留 24 小时并停止该行轮询", async () => {
    let polls = 0
    server.use(
      http.get("/api/export-jobs", () => json(exportJobsPage([baseJob]))),
      http.get("/api/export-jobs/:id", () => {
        polls += 1
        return problemResponse(404, "NOT_FOUND", "导出记录不存在或已清理。")
      }),
    )
    const { wrapper, api } = mountProbe({ intervalMs: 20, maxPollMs: 5000 })
    await vi.waitFor(() => expect(api.blockedIds.value[baseJob.id]).toBe(true), { timeout: 2000 })
    const notice = api.notices.value[baseJob.id]?.text ?? ""
    expect(notice).toContain("不存在或已清理")
    expect(notice).toContain("保留 24 小时")
    await vi.waitFor(() => expect(api.polling.value).toBe(false))
    expect(api.activeCount.value).toBe(0)
    await new Promise((resolve) => setTimeout(resolve, 80))
    expect(polls).toBe(1)
    wrapper.unmount()
  })

  it("下载遇到 404：标记 blocked、提示 24 小时保留并禁用下载", async () => {
    server.use(
      http.get("/api/export-jobs", () => json(exportJobsPage([succeeded]))),
      http.get("/api/export-jobs/:id/file", () =>
        problemResponse(404, "NOT_FOUND", "导出记录不存在或已清理。"),
      ),
    )
    const { wrapper, api } = mountProbe({ intervalMs: 5000, maxPollMs: 10000 })
    await vi.waitFor(() => expect(api.rows.value.length).toBe(1))
    expect(api.canDownload(api.rows.value[0]!)).toBe(true)
    const started = await api.download(api.rows.value[0]!)
    expect(started).toBe(false)
    expect(api.blockedOf(api.rows.value[0]!)).toBe(true)
    expect(api.canDownload(api.rows.value[0]!)).toBe(false)
    const notice = api.notices.value[succeeded.id]?.text ?? ""
    expect(notice).toContain("不存在或已清理")
    expect(notice).toContain("保留 24 小时")
    wrapper.unmount()
  })

  it("页面隐藏时暂停轮询，恢复可见后继续", async () => {
    const originalVisibility = Object.getOwnPropertyDescriptor(document, "visibilityState")
    const setVisibility = (state: DocumentVisibilityState): void => {
      Object.defineProperty(document, "visibilityState", { value: state, configurable: true })
      document.dispatchEvent(new Event("visibilitychange"))
    }
    let polls = 0
    server.use(
      http.get("/api/export-jobs", () => json(exportJobsPage([baseJob]))),
      http.get("/api/export-jobs/:id", () => {
        polls += 1
        return json(baseJob)
      }),
    )
    const { wrapper, api } = mountProbe({ intervalMs: 300, maxPollMs: 5000 })
    try {
      await vi.waitFor(() => expect(api.polling.value).toBe(true))
      setVisibility("hidden")
      await vi.waitFor(() => expect(api.pausedByHidden.value).toBe(true))
      await new Promise((resolve) => setTimeout(resolve, 400))
      expect(polls).toBe(0)
      setVisibility("visible")
      await vi.waitFor(() => expect(polls).toBeGreaterThan(0), { timeout: 2000 })
    } finally {
      setVisibility("visible")
      wrapper.unmount()
      if (originalVisibility) {
        Object.defineProperty(document, "visibilityState", originalVisibility)
      } else {
        delete (document as unknown as { visibilityState?: DocumentVisibilityState })
          .visibilityState
      }
    }
  })

  it("持续未完成超过 maxPollMs → 停止并给 2 分钟超时提示", async () => {
    server.use(
      http.get("/api/export-jobs", () => json(exportJobsPage([baseJob]))),
      http.get("/api/export-jobs/:id", () => json(baseJob)),
    )
    const { wrapper, api } = mountProbe({ intervalMs: 10, maxPollMs: 40 })
    await vi.waitFor(() => expect(api.pollTimedOut.value).toBe(true), { timeout: 2000 })
    expect(api.polling.value).toBe(false)
    expect(api.pollError.value.trim().length).toBeGreaterThan(0)
    wrapper.unmount()
  })

  it("游标加载更多：第二页追加而不是替换", async () => {
    const cursors: Array<string | null> = []
    server.use(
      http.get("/api/export-jobs", ({ request }) => {
        const cursor = new URL(request.url).searchParams.get("cursor")
        cursors.push(cursor)
        if (cursor === null) {
          return json(
            exportJobsPage([succeeded], { next: "/api/export-jobs?limit=20&cursor=page2" }),
          )
        }
        return json(exportJobsPage([secondJob]))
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
