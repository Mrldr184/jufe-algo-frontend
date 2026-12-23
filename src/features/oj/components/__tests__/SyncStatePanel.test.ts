/**
 * 同步状态面板：只呈现当前状态 / 上次成功 / 失败原因（人话），
 * 不解释轮询、自动刷新、页面隐藏暂停等实现细节。
 */
import { beforeEach, describe, expect, it } from "vitest"
import { nextTick } from "vue"
import { mount } from "@vue/test-utils"
import SyncStatePanel from "../SyncStatePanel.vue"
import { OJ_PLATFORM_CATALOG } from "@/shared/oj/catalog"
import { SYNC_STATE_FAILED, SYNC_STATE_RUNNING } from "@/test/msw/handlers"

const meta = OJ_PLATFORM_CATALOG[0]!

const mountPanel = (props: Record<string, unknown> = {}) =>
  mount(SyncStatePanel, {
    attachTo: document.body,
    props: {
      open: true,
      meta,
      state: SYNC_STATE_RUNNING,
      loading: false,
      errorText: "",
      ...props,
    },
  })

describe("同步状态面板", () => {
  beforeEach(() => {
    document.body.style.overflow = ""
  })

  it("进行中：显示状态、同步方式与上次成功，不解释轮询节奏", async () => {
    const wrapper = mountPanel()
    await nextTick()
    expect(document.body.textContent).toContain("同步中")
    expect(document.body.textContent).toContain("服务端抓取")
    expect(document.body.textContent).toContain("上次成功")
    expect(document.body.textContent).not.toContain("自动刷新")
    expect(document.body.textContent).not.toContain("轮询")
    expect(document.body.textContent).not.toContain("页面不可见")
    expect(document.querySelector("[data-testid='stop-polling']")).toBeNull()
    wrapper.unmount()
  })

  it("失败态：失败原因给人话，不出现「自动重试」与 HTTP 码", async () => {
    const wrapper = mountPanel({
      state: { ...SYNC_STATE_FAILED, last_error: "上游返回 HTTP 502，已停止自动重试。" },
    })
    await nextTick()
    expect(document.body.textContent).toContain("同步失败")
    const reason = document.querySelector("[data-testid='sync-error']")
    expect(reason?.textContent).toContain("失败原因")
    expect(reason?.textContent).toContain("请稍后重试")
    expect(reason?.textContent).not.toContain("HTTP")
    expect(reason?.textContent).not.toContain("502")
    expect(reason?.textContent).not.toContain("自动重试")
    expect(document.querySelector("[data-testid='stop-polling']")).toBeNull()
    wrapper.unmount()
  })

  it("失败态：插件同步的机器码转成中文，不直接露码", async () => {
    const wrapper = mountPanel({
      state: { ...SYNC_STATE_FAILED, last_error: "page_limit" },
    })
    await nextTick()
    const reason = document.querySelector("[data-testid='sync-error']")
    expect(reason?.textContent).toContain("页数超过上限")
    expect(reason?.textContent).not.toContain("page_limit")
    wrapper.unmount()
  })

  it("加载中/读取失败分别渲染占位与重试", async () => {
    const loading = mountPanel({ state: null, loading: true })
    await nextTick()
    expect(document.querySelector('[data-testid="loading-state"]')).toBeTruthy()
    loading.unmount()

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
