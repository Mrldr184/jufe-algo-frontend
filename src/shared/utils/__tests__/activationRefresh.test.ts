/**
 * useActivationRefresh：KeepAlive 缓存组件再次激活时的刷新钩子。
 *
 * 用真实 KeepAlive + 动态组件切换驱动 onActivated，断言刷新次数、interval 节流、
 * 异常吞噬、首次挂载不重复与卸载后不再触发；不断言 DOM 结构。
 */
import { afterEach, describe, expect, it, vi } from "vitest"
import { defineComponent, h, KeepAlive, nextTick, ref, type Component, type Ref } from "vue"
import { mount } from "@vue/test-utils"
import { useActivationRefresh } from "@/shared/utils/activationRefresh"

type ShowKey = "cached" | "other"

const OtherProbe: Component = defineComponent({
  name: "OtherProbe",
  setup: () => () => h("div", "other"),
})

const cachedProbe = (refresh: () => void | Promise<unknown>, intervalMs?: number): Component =>
  defineComponent({
    name: "CachedProbe",
    setup() {
      useActivationRefresh(refresh, intervalMs)
      return () => h("div", "cached")
    },
  })

interface KeepAliveHostOptions {
  initial?: ShowKey
  errorHandler?: (error: unknown) => void
}

/** 真实 KeepAlive 宿主：cached 组件被缓存，切到 other 再切回来会重新激活 */
const mountWithKeepAlive = (cached: Component, options: KeepAliveHostOptions = {}) => {
  const show = ref<ShowKey>(options.initial ?? "cached")
  const Host = defineComponent({
    name: "KeepAliveHost",
    setup() {
      return () =>
        h(KeepAlive, null, {
          default: () => h(show.value === "cached" ? cached : OtherProbe),
        })
    },
  })
  const wrapper = mount(
    Host,
    options.errorHandler ? { global: { config: { errorHandler: options.errorHandler } } } : {},
  )
  return { show, wrapper }
}

const switchTo = async (show: Ref<ShowKey>, next: ShowKey): Promise<void> => {
  show.value = next
  await nextTick()
}

const leaveAndReturn = async (show: Ref<ShowKey>): Promise<void> => {
  await switchTo(show, "other")
  await switchTo(show, "cached")
}

describe("useActivationRefresh", () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it("首次挂载激活不调用 refresh；此后每次从其他页面返回调用一次", async () => {
    const refresh = vi.fn()
    const { show, wrapper } = mountWithKeepAlive(cachedProbe(refresh))
    await nextTick()
    // KeepAlive 首次挂载会触发 onActivated，但首屏数据由 onMounted 负责，必须跳过
    expect(refresh).not.toHaveBeenCalled()

    await leaveAndReturn(show)
    expect(refresh).toHaveBeenCalledTimes(1)

    await leaveAndReturn(show)
    expect(refresh).toHaveBeenCalledTimes(2)
    wrapper.unmount()
  })

  it("未包裹 KeepAlive 的普通挂载不会触发 refresh", async () => {
    const refresh = vi.fn()
    const wrapper = mount(cachedProbe(refresh))
    await nextTick()
    expect(refresh).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it("intervalMs 节流：距上次刷新不足间隔不调用，达到间隔后调用一次", async () => {
    const now = vi.spyOn(Date, "now").mockReturnValue(10_000)
    const refresh = vi.fn()
    const { show, wrapper } = mountWithKeepAlive(cachedProbe(refresh, 1000))
    await nextTick()

    // 首次激活于 10_000 跳过，作为节流起点
    now.mockReturnValue(10_500)
    await leaveAndReturn(show)
    expect(refresh).not.toHaveBeenCalled()

    now.mockReturnValue(10_999)
    await leaveAndReturn(show)
    expect(refresh).not.toHaveBeenCalled()

    now.mockReturnValue(11_000)
    await leaveAndReturn(show)
    expect(refresh).toHaveBeenCalledTimes(1)

    now.mockReturnValue(11_500)
    await leaveAndReturn(show)
    expect(refresh).toHaveBeenCalledTimes(1)

    now.mockReturnValue(12_000)
    await leaveAndReturn(show)
    expect(refresh).toHaveBeenCalledTimes(2)
    wrapper.unmount()
  })

  it("refresh 同步抛错或返回 rejected promise 都被吞掉，不打断后续激活", async () => {
    const errors: unknown[] = []
    const unhandled: unknown[] = []
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason)
    }
    process.on("unhandledRejection", onUnhandled)
    try {
      let mode: "throw" | "reject" = "throw"
      const refresh = vi.fn(() => {
        if (mode === "throw") throw new Error("sync failure")
        return Promise.reject(new Error("async failure"))
      })
      const { show, wrapper } = mountWithKeepAlive(cachedProbe(refresh), {
        errorHandler: (error) => errors.push(error),
      })
      await nextTick()
      expect(refresh).not.toHaveBeenCalled()

      const syncErrorReason = "同步抛错不应冒泡到 Vue errorHandler"
      const asyncErrorReason = "异步拒绝不应冒泡到 Vue errorHandler"
      const rejectionReason = "异步拒绝不应成为 unhandledRejection"
      await leaveAndReturn(show)
      expect(refresh).toHaveBeenCalledTimes(1)
      expect(errors, syncErrorReason).toEqual([])

      mode = "reject"
      await leaveAndReturn(show)
      expect(refresh).toHaveBeenCalledTimes(2)
      await new Promise((resolve) => setTimeout(resolve, 0))
      expect(errors, asyncErrorReason).toEqual([])
      expect(unhandled, rejectionReason).toEqual([])
      wrapper.unmount()
    } finally {
      process.off("unhandledRejection", onUnhandled)
    }
  })

  it("卸载后不再触发 refresh", async () => {
    const refresh = vi.fn()
    const { show, wrapper } = mountWithKeepAlive(cachedProbe(refresh))
    await nextTick()
    expect(refresh).not.toHaveBeenCalled()
    wrapper.unmount()

    show.value = "other"
    await nextTick()
    show.value = "cached"
    await nextTick()
    expect(refresh).not.toHaveBeenCalled()
  })

  it("KeepAlive 缓存父组件时，内部子组件的激活刷新同样生效（首页卡片场景）", async () => {
    const refresh = vi.fn()
    const Child = cachedProbe(refresh)
    const Parent: Component = defineComponent({
      name: "ParentProbe",
      setup: () => () => h("section", [h(Child)]),
    })
    const { show, wrapper } = mountWithKeepAlive(Parent)
    await nextTick()
    expect(refresh).not.toHaveBeenCalled()

    await leaveAndReturn(show)
    expect(refresh).toHaveBeenCalledTimes(1)
    await leaveAndReturn(show)
    expect(refresh).toHaveBeenCalledTimes(2)
    wrapper.unmount()
  })
})
