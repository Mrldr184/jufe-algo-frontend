/**
 * W6-06：同步状态面板（进行中给轮询提示/停止按钮、失败给终态说明、加载与错误态）。
 */
import { beforeEach, describe, expect, it } from "vitest"
import { nextTick } from "vue"
import { mount } from "@vue/test-utils"
import SyncStatePanel from "../SyncStatePanel.vue"
import { PLATFORM_META } from "../../constants"
import { SYNC_STATE_FAILED, SYNC_STATE_RUNNING } from "@/test/msw/handlers"

const meta = PLATFORM_META[0]!

const mountPanel = (props: Record<string, unknown> = {}) =>
  mount(SyncStatePanel, {
    attachTo: document.body,
    props: {
      open: true,
      meta,
      state: SYNC_STATE_RUNNING,
      loading: false,
      polling: true,
      pausedByHidden: false,
      errorText: "",
      ...props,
    },
  })

describe("同步状态面板（W6-06）", () => {
  beforeEach(() => {
    document.body.style.overflow = ""
  })

  it("进行中：显示状态/模式/进度标记/待全量/抓取条数，并说明每 2 秒刷新", async () => {
    const wrapper = mountPanel()
    await nextTick()
    expect(document.body.textContent).toContain("同步中")
    expect(document.body.textContent).toContain("服务端抓取")
    expect(document.body.textContent).toContain("page-3")
    expect(document.body.textContent).toContain("否")
    expect(document.body.textContent).toContain("40")
    expect(document.body.textContent).toContain("每 2 秒自动刷新一次")
    const stop = document.querySelector("[data-testid='stop-polling']") as HTMLButtonElement
    expect(stop).toBeTruthy()
    stop.dispatchEvent(new MouseEvent("click", { bubbles: true }))
    await nextTick()
    expect(wrapper.emitted("stop")).toHaveLength(1)
    wrapper.unmount()
  })

  it("失败态：展示 last_error 与「不会自动重试」，不再显示自动刷新/停止按钮", async () => {
    const wrapper = mountPanel({ state: SYNC_STATE_FAILED, polling: false })
    await nextTick()
    expect(document.body.textContent).toContain("同步失败")
    expect(document.querySelector("[data-testid='sync-error']")?.textContent).toContain("人机验证")
    expect(document.body.textContent).toContain("不会自动重试")
    expect(document.body.textContent).not.toContain("每 2 秒自动刷新")
    expect(document.querySelector("[data-testid='stop-polling']")).toBeNull()
    wrapper.unmount()
  })

  it("页面隐藏时提示已暂停；加载中/错误态分别渲染占位与重试", async () => {
    const paused = mountPanel({ pausedByHidden: true })
    await nextTick()
    expect(document.querySelector("[data-testid='paused-hint']")?.textContent).toContain(
      "已暂停自动刷新",
    )
    paused.unmount()

    const loading = mountPanel({ state: null, loading: true })
    await nextTick()
    expect(document.body.textContent).toContain("正在读取同步状态")
    loading.unmount()
  })

  it("读取失败：给错误条，重试派发 refresh", async () => {
    const wrapper = mountPanel({ state: null, loading: false, errorText: "同步状态服务不可用" })
    await nextTick()
    expect(document.body.textContent).toContain("同步状态读取失败")
    expect(document.body.textContent).toContain("同步状态服务不可用")
    const retry = Array.from(document.querySelectorAll("button")).find((button) =>
      button.textContent?.includes("重试"),
    )
    expect(retry).toBeTruthy()
    retry!.dispatchEvent(new MouseEvent("click", { bubbles: true }))
    await nextTick()
    expect(wrapper.emitted("refresh")).toHaveLength(1)
    wrapper.unmount()
  })
})
