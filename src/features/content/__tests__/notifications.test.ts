/**
 * 内容红点 composable（useUnreadCounts）。
 *
 * 断言：轮询只取私信未读数（群发已下线，响应里的 broadcasts 不计入展示）；
 * 60s 定时；document.hidden 期间暂停（不发请求），恢复可见立即刷新。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import { useUnreadCounts } from "../notifications"

/** 契约响应仍带 broadcasts/total（后端下线另做）；前端只认 messages */
const counts = (messages: number, broadcasts = 0) => ({
  messages,
  broadcasts,
  total: messages + broadcasts,
})

const setHidden = (hidden: boolean): void => {
  Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden })
  Object.defineProperty(document, "visibilityState", {
    configurable: true,
    get: () => (hidden ? "hidden" : "visible"),
  })
}

describe("useUnreadCounts（内容红点）", () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
    Reflect.deleteProperty(document, "hidden")
    Reflect.deleteProperty(document, "visibilityState")
  })

  it("每 60s 拉一次未读私信；群发计数不计入；隐藏暂停、恢复可见立即刷新", async () => {
    let requests = 0
    let payload = counts(2, 1)
    server.use(
      http.get("/api/content/unread-counts", () => {
        requests += 1
        return HttpResponse.json(payload)
      }),
    )

    const unread = useUnreadCounts()
    unread.start()
    await vi.advanceTimersByTimeAsync(10)

    expect(requests).toBe(1)
    expect(unread.messages.value).toBe(2)
    expect(unread.total.value).toBe(2)
    expect(unread.hasUnread.value).toBe(true)

    // 下一轮定时刷新：只有群发未读时，红点必须归零（已经没有页面能消费它）
    payload = counts(0, 4)
    await vi.advanceTimersByTimeAsync(60_000)
    expect(requests).toBe(2)
    expect(unread.messages.value).toBe(0)
    expect(unread.total.value).toBe(0)
    expect(unread.hasUnread.value).toBe(false)

    // 页面隐藏：下一轮不请求
    setHidden(true)
    await vi.advanceTimersByTimeAsync(60_000)
    expect(requests).toBe(2)
    expect(unread.pausedByHidden.value).toBe(true)

    // 恢复可见：visibilitychange 立即刷新
    setHidden(false)
    payload = counts(5, 0)
    document.dispatchEvent(new Event("visibilitychange"))
    await vi.advanceTimersByTimeAsync(10)
    expect(requests).toBe(3)
    expect(unread.total.value).toBe(5)
    expect(unread.pausedByHidden.value).toBe(false)

    unread.stop()
    await vi.advanceTimersByTimeAsync(120_000)
    expect(requests).toBe(3)
  })

  it("refresh() 可手动校正；失败时保留上一次计数并给出中文错误", async () => {
    let fail = false
    server.use(
      http.get("/api/content/unread-counts", () => {
        if (fail) {
          return HttpResponse.json(
            {
              type: "about:blank",
              title: "Internal",
              status: 500,
              detail: "红点服务暂时不可用。",
              code: "INTERNAL",
              trace_id: "trace-500",
            },
            { status: 500, headers: { "content-type": "application/problem+json" } },
          )
        }
        return HttpResponse.json(counts(1, 2))
      }),
    )

    const unread = useUnreadCounts({ autoStart: false })
    await unread.refresh()
    expect(unread.messages.value).toBe(1)
    expect(unread.total.value).toBe(1)

    fail = true
    await unread.refresh()
    expect(unread.total.value).toBe(1)
    expect(unread.errorText.value).toContain("红点服务暂时不可用")
  })
})
