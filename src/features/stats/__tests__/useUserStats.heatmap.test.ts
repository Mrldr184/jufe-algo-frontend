/** 训练页 / 成员主页共用的热力图状态：快速切换提交与 AC 时只认最后一次请求。 */
import { describe, expect, it, vi } from "vitest"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import { problemResponse } from "@/test/msw/handlers"
import { useUserStats } from "../useUserStats"

const USER_ID = "01930000-0000-7000-8000-000000000101"

interface PendingHeatmap {
  mode: string
  release: (ok: boolean) => void
}

const deferred = <T>() => {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

const heatmapOf = (mode: string) => ({
  from: "2026-01-01",
  to: "2026-12-08",
  mode,
  days: [
    {
      date: "2026-12-07",
      submits: 5,
      ac: mode === "AC" ? 3 : null,
    },
  ],
  totals: { submits: 5, ac: mode === "AC" ? 3 : null },
  availability: {
    submit_history_available: true,
    ac_detail_available: mode === "AC",
    excluded_platforms: [],
  },
})

const installPendingHeatmap = (): PendingHeatmap[] => {
  const pending: PendingHeatmap[] = []
  server.use(
    http.get("/api/users/:id/statistics/heatmap", async ({ request }) => {
      const mode = new URL(request.url).searchParams.get("mode") ?? "SUBMIT"
      const gate = deferred<boolean>()
      pending.push({ mode, release: gate.resolve })
      const ok = await gate.promise
      if (!ok) return problemResponse(500, "INTERNAL", "热力图服务暂时不可用")
      return HttpResponse.json(heatmapOf(mode))
    }),
  )
  return pending
}

describe("useUserStats 热力图请求序号", () => {
  it("先发 AC 后发 SUBMIT：晚到的 AC 成功响应不覆盖已确认的 SUBMIT 数据与模式", async () => {
    const pending = installPendingHeatmap()
    const stats = useUserStats(() => USER_ID)
    const staleAc = stats.loadHeatmap("AC")
    const latestSubmit = stats.loadHeatmap("SUBMIT")
    await vi.waitFor(() => expect(pending.map((item) => item.mode)).toEqual(["AC", "SUBMIT"]))
    expect(stats.heatmapMode.value).toBe("SUBMIT")
    expect(stats.heatmapLoading.value).toBe(true)

    pending[1].release(true)
    await latestSubmit
    expect(stats.heatmapLoading.value).toBe(false)
    expect(stats.heatmap.value?.mode).toBe("SUBMIT")
    expect(stats.heatmap.value?.days[0].ac).toBeNull()

    pending[0].release(true)
    await staleAc
    expect(stats.heatmap.value?.mode).toBe("SUBMIT")
    expect(stats.heatmap.value?.days[0].ac).toBeNull()
    expect(stats.heatmapMode.value).toBe("SUBMIT")
    expect(stats.heatmapLoading.value).toBe(false)
    expect(stats.heatmapError.value).toBe("")
  })

  it("旧请求先返回时不能提前结束加载或先把旧数据写进状态", async () => {
    const pending = installPendingHeatmap()
    const stats = useUserStats(() => USER_ID)
    const staleAc = stats.loadHeatmap("AC")
    const latestSubmit = stats.loadHeatmap("SUBMIT")
    await vi.waitFor(() => expect(pending).toHaveLength(2))

    pending[0].release(true)
    await staleAc
    expect(stats.heatmap.value).toBeNull()
    expect(stats.heatmapLoading.value).toBe(true)

    pending[1].release(true)
    await latestSubmit
    expect(stats.heatmap.value?.mode).toBe("SUBMIT")
    expect(stats.heatmapLoading.value).toBe(false)
  })

  it("晚到的旧请求失败不覆盖新请求的成功结果", async () => {
    const pending = installPendingHeatmap()
    const stats = useUserStats(() => USER_ID)
    const staleAc = stats.loadHeatmap("AC")
    const latestSubmit = stats.loadHeatmap("SUBMIT")
    await vi.waitFor(() => expect(pending).toHaveLength(2))

    pending[1].release(true)
    await latestSubmit
    pending[0].release(false)
    await staleAc
    expect(stats.heatmap.value?.mode).toBe("SUBMIT")
    expect(stats.heatmapError.value).toBe("")
    expect(stats.heatmapLoading.value).toBe(false)
  })
})
