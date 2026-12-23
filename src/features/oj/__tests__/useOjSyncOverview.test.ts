/**
 * 统一总览 composable：单一请求来源、请求序号、失败保留旧数据、仅活跃时轮询、
 * 页面隐藏暂停、轮询上限提示与动作命令（方法/路径/CSRF/成功后静默刷新）。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { createPinia, setActivePinia } from "pinia"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import { configureClient } from "@/shared/api/client"
import { ojOverview, problemResponse } from "@/test/msw/handlers"
import { POLL_LIMIT_NOTICE, useOjSyncOverview } from "../useOjSyncOverview"
const CSRF = "c".repeat(64)
const account = {
  id: "01930000-0000-7000-8000-000000000501",
  username: "tourist",
  bound_at: "2026-12-01T02:00:00Z",
}
const activeOverview = (status: "QUEUED" | "RUNNING" | "SUCCEEDED" | "FAILED") =>
  ojOverview({
    NOWCODER: {
      bound: true,
      binding_state: "BOUND",
      account: { ...account, id: "01930000-0000-7000-8000-000000000502" },
      sync: {
        status,
        last_success_at: "2026-12-08T02:00:00Z",
        last_attempt_at: "2026-12-09T01:00:00Z",
        last_finished_at: status === "SUCCEEDED" ? "2026-12-09T01:01:00Z" : null,
        pending_full_sync: false,
        needs_rebind: false,
      },
      submission_count: 8,
      actions: ["VIEW_SYNC", "REBIND_ACCOUNT", "UNBIND"],
    },
  })
const setVisibility = (state: "visible" | "hidden"): void => {
  Object.defineProperty(document, "visibilityState", { value: state, configurable: true })
  document.dispatchEvent(new Event("visibilitychange"))
}
describe("useOjSyncOverview：读取与错误态", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    configureClient({ getCsrfToken: () => CSRF, onUnauthenticated: () => {} })
  })
  afterEach(() => {
    setVisibility("visible")
  })
  it("首次只发一个 GET /api/oj/sync-overview，不请求旧 accounts / plugin-authorizations / statistics", async () => {
    const legacyCalls: string[] = []
    server.use(
      http.get("/api/oj-accounts", () => {
        legacyCalls.push("accounts")
        return HttpResponse.json({ items: [] })
      }),
      http.get("/api/plugin-authorizations", () => {
        legacyCalls.push("plugin-authorizations")
        return HttpResponse.json({ items: [] })
      }),
      http.get("/api/users/:id/statistics/platforms", () => {
        legacyCalls.push("platform-stats")
        return HttpResponse.json({ items: [] })
      }),
      http.get("/api/oj/sync-overview", () => HttpResponse.json(activeOverview("SUCCEEDED"))),
    )
    const flow = useOjSyncOverview({ intervalMs: 999_999 })
    await flow.refresh()
    flow.stop()
    expect(legacyCalls).toEqual([])
    expect(flow.loading.value).toBe(false)
    expect(flow.rows.value).toHaveLength(6)
    expect(flow.boundCount.value).toBe(1)
    expect(flow.totalCount.value).toBe(6)
    expect(flow.rows.value.map((row) => row.platform)).toEqual([
      "CODEFORCES",
      "ATCODER",
      "NOWCODER",
      "LUOGU",
      "QOJ",
      "LEETCODE",
    ])
  })
  it("403 → forbidden + problem 文案；普通 500 → errorText 且不设置 forbidden", async () => {
    server.use(
      http.get("/api/oj/sync-overview", () =>
        problemResponse(403, "FORBIDDEN", "教师不能绑定 OJ 账号。"),
      ),
    )
    const forbiddenFlow = useOjSyncOverview()
    await forbiddenFlow.refresh()
    expect(forbiddenFlow.forbidden.value).toBe(true)
    expect(forbiddenFlow.errorText.value).toBe("教师不能绑定 OJ 账号。")
    expect(forbiddenFlow.loading.value).toBe(false)
    server.use(
      http.get("/api/oj/sync-overview", () =>
        problemResponse(500, "INTERNAL", "总览服务暂时不可用"),
      ),
    )
    const errorFlow = useOjSyncOverview()
    await errorFlow.refresh()
    expect(errorFlow.forbidden.value).toBe(false)
    expect(errorFlow.errorText.value).toBe("总览服务暂时不可用")
    expect(errorFlow.overview.value).toBeNull()
  })
  it("已有数据刷新失败时保留旧行与计数，重新成功后再清错误", async () => {
    server.use(
      http.get("/api/oj/sync-overview", () => HttpResponse.json(activeOverview("SUCCEEDED"))),
    )
    const flow = useOjSyncOverview()
    await flow.refresh()
    expect(flow.boundCount.value).toBe(1)
    server.use(
      http.get("/api/oj/sync-overview", () =>
        problemResponse(503, "UNAVAILABLE", "暂时不可用，请稍后重试"),
      ),
    )
    await flow.refresh(true)
    expect(flow.errorText.value).toBe("暂时不可用，请稍后重试")
    expect(flow.boundCount.value).toBe(1)
    expect(flow.rows.value).toHaveLength(6)
    server.use(http.get("/api/oj/sync-overview", () => HttpResponse.json(ojOverview())))
    await flow.refresh()
    expect(flow.errorText.value).toBe("")
    expect(flow.boundCount.value).toBe(0)
    expect(flow.loading.value).toBe(false)
  })
  it("请求序号：后发先回时旧响应不能覆盖新数据", async () => {
    const resolvers: Array<(value: unknown) => void> = []
    server.use(
      http.get("/api/oj/sync-overview", async () => {
        const body = await new Promise<unknown>((resolve) => resolvers.push(resolve))
        return HttpResponse.json(body)
      }),
    )
    const flow = useOjSyncOverview({ intervalMs: 999_999 })
    const first = flow.refresh()
    const second = flow.refresh()
    await vi.waitFor(() => expect(resolvers).toHaveLength(2))
    resolvers[1]!(activeOverview("SUCCEEDED"))
    await second
    resolvers[0]!(ojOverview())
    await first
    expect(flow.boundCount.value).toBe(1)
    expect(flow.overview.value?.items.find((item) => item.platform === "NOWCODER")?.bound).toBe(
      true,
    )
    flow.stop()
  })
})
describe("useOjSyncOverview：轮询生命周期", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    configureClient({ getCsrfToken: () => CSRF, onUnauthenticated: () => {} })
    setVisibility("visible")
  })
  afterEach(() => {
    setVisibility("visible")
  })
  it("仅 QUEUED/RUNNING 时轮询，进入终态自动停止，stop 后不再请求", async () => {
    let calls = 0
    server.use(
      http.get("/api/oj/sync-overview", () => {
        calls += 1
        return HttpResponse.json(activeOverview(calls === 1 ? "RUNNING" : "SUCCEEDED"))
      }),
    )
    const flow = useOjSyncOverview({ intervalMs: 10 })
    await flow.refresh()
    expect(flow.polling.value).toBe(true)
    await vi.waitFor(() => expect(calls).toBe(2))
    await vi.waitFor(() => expect(flow.polling.value).toBe(false))
    expect(flow.rows.value.find((row) => row.platform === "NOWCODER")?.syncLine).toBe(
      "上次同步 12-08 10:00",
    )
    const settled = calls
    await new Promise((resolve) => setTimeout(resolve, 40))
    expect(calls).toBe(settled)
  })
  it("隐藏暂停、回到前台继续；stop 取消轮询", async () => {
    let calls = 0
    server.use(
      http.get("/api/oj/sync-overview", () => {
        calls += 1
        return HttpResponse.json(activeOverview("RUNNING"))
      }),
    )
    const flow = useOjSyncOverview({ intervalMs: 10 })
    await flow.refresh()
    expect(flow.polling.value).toBe(true)
    await vi.waitFor(() => expect(calls).toBeGreaterThanOrEqual(2))
    setVisibility("hidden")
    await vi.waitFor(() => expect(flow.pausedByHidden.value).toBe(true))
    const hiddenCalls = calls
    await new Promise((resolve) => setTimeout(resolve, 40))
    expect(calls).toBe(hiddenCalls)
    setVisibility("visible")
    await vi.waitFor(() => expect(calls).toBeGreaterThan(hiddenCalls))
    expect(flow.pausedByHidden.value).toBe(false)
    flow.stop()
    const stopped = calls
    await new Promise((resolve) => setTimeout(resolve, 40))
    expect(calls).toBe(stopped)
    expect(flow.polling.value).toBe(false)
  })
  it("每段活跃最多轮询 maxAttempts 次，然后停止并提示可手动刷新", async () => {
    let calls = 0
    server.use(
      http.get("/api/oj/sync-overview", () => {
        calls += 1
        return HttpResponse.json(activeOverview("RUNNING"))
      }),
    )
    const flow = useOjSyncOverview({ intervalMs: 5, maxAttempts: 3 })
    await flow.refresh()
    await vi.waitFor(() => expect(flow.noticeText.value).toBe(POLL_LIMIT_NOTICE))
    expect(flow.polling.value).toBe(false)
    expect(calls).toBe(4)
    await new Promise((resolve) => setTimeout(resolve, 40))
    expect(calls).toBe(4)
    // 手动刷新开启新的活跃段（仍进行中时重新计数并继续轮询）
    await flow.refresh()
    await vi.waitFor(() => expect(calls).toBeGreaterThan(4))
    flow.stop()
  })
})
describe("useOjSyncOverview：动作命令", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    configureClient({ getCsrfToken: () => CSRF, onUnauthenticated: () => {} })
  })
  it("bind / rebind / unbind / revoke 命中契约方法、路径、CSRF 并在成功后刷新总览", async () => {
    const seen: string[] = []
    let overviewCalls = 0
    server.use(
      http.get("/api/oj/sync-overview", () => {
        overviewCalls += 1
        return HttpResponse.json(ojOverview())
      }),
      http.post("/api/oj-accounts", async ({ request }) => {
        seen.push("POST /api/oj-accounts " + request.headers.get("x-csrf-token"))
        expect(await request.json()).toEqual({ platform: "CODEFORCES", username: "new_handle" })
        return HttpResponse.json({}, { status: 201 })
      }),
      http.patch("/api/oj-accounts/:id", async ({ request, params }) => {
        seen.push(
          "PATCH /api/oj-accounts/" + String(params.id) + " " + request.headers.get("x-csrf-token"),
        )
        expect(await request.json()).toEqual({ username: "renamed" })
        return HttpResponse.json({})
      }),
      http.delete("/api/oj/bindings/:platform", async ({ request, params }) => {
        seen.push(
          "DELETE /api/oj/bindings/" +
            String(params.platform) +
            " " +
            request.headers.get("x-csrf-token"),
        )
        return new HttpResponse(null, { status: 204 })
      }),
      http.delete("/api/plugin-authorizations/:id", async ({ request, params }) => {
        seen.push(
          "DELETE /api/plugin-authorizations/" +
            String(params.id) +
            " " +
            request.headers.get("x-csrf-token"),
        )
        return new HttpResponse(null, { status: 204 })
      }),
    )
    const flow = useOjSyncOverview({ intervalMs: 999_999 })
    await flow.refresh()
    expect(await flow.bindAccount("CODEFORCES", "new_handle")).toBe("")
    expect(await flow.rebindAccount("acc-1", "renamed")).toBe("")
    expect(await flow.unbindPlatform("ATCODER")).toBe("")
    expect(await flow.revokeAuthorization("auth-1")).toBe("")
    expect(seen).toEqual([
      "POST /api/oj-accounts " + CSRF,
      "PATCH /api/oj-accounts/acc-1 " + CSRF,
      "DELETE /api/oj/bindings/ATCODER " + CSRF,
      "DELETE /api/plugin-authorizations/auth-1 " + CSRF,
    ])
    expect(overviewCalls).toBe(5)
  })
  it("动作失败返回 problem 文案，并在失败后也静默刷新总览", async () => {
    let overviewCalls = 0
    server.use(
      http.get("/api/oj/sync-overview", () => {
        overviewCalls += 1
        return HttpResponse.json(ojOverview())
      }),
      http.post("/api/oj-accounts", () =>
        problemResponse(409, "ALREADY_EXISTS", "该用户名已被其他账号绑定。"),
      ),
    )
    const flow = useOjSyncOverview({ intervalMs: 999_999 })
    await flow.refresh()
    const before = overviewCalls
    expect(await flow.bindAccount("CODEFORCES", "taken")).toBe("该用户名已被其他账号绑定。")
    expect(overviewCalls).toBe(before + 1)
    expect(flow.errorText.value).toBe("")
  })
})
