/**
 * 五态组件 + AppButton/AppPagination/AppTable 的渲染测试。
 * 断言的是契约（文本/事件/禁用），不是内部实现。
 */
import { afterEach, describe, expect, it, vi } from "vitest"
import { nextTick } from "vue"
import { mount } from "@vue/test-utils"
import { LOADING_REVEAL_DELAY_MS } from "@/shared/composables/useDelayedLoading"
import EmptyState from "@/shared/ui/states/EmptyState.vue"
import LoadingState from "@/shared/ui/states/LoadingState.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import NoPermission from "@/shared/ui/states/NoPermission.vue"
import LongText from "@/shared/ui/states/LongText.vue"
import AppButton from "@/shared/ui/AppButton.vue"
import AppPagination from "@/shared/ui/AppPagination.vue"
import AppTable from "@/shared/ui/AppTable.vue"

/** happy-dom 不把内联 opacity 计入 getComputedStyle；这里读组件实际写出的样式值 */
const opacityOf = (element: Element): string => (element as HTMLElement).style.opacity

describe("五态组件（F05）", () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it("EmptyState 透传标题/描述/动作插槽", () => {
    const actionText = "下一步"
    const wrapper = mount(EmptyState, {
      props: { title: "T-1", description: "D-1" },
      slots: { default: `<button>${actionText}</button>` },
    })
    expect(wrapper.text()).toContain("T-1")
    expect(wrapper.text()).toContain("D-1")
    expect(wrapper.find("button").text()).toBe(actionText)
  })

  it("LoadingState 前 300ms 不可见（透明度 0、文本仍在 DOM），到点才揭示", async () => {
    vi.useFakeTimers()
    const title = "加载中"
    const wrapper = mount(LoadingState, { props: { title, height: 120 } })
    const root = wrapper.get('[data-testid="loading-state"]')
    expect(root.text()).toContain(title)
    expect(opacityOf(root.element)).toBe("0")

    await vi.advanceTimersByTimeAsync(LOADING_REVEAL_DELAY_MS - 1)
    await nextTick()
    expect(opacityOf(root.element)).toBe("0")

    await vi.advanceTimersByTimeAsync(1)
    await nextTick()
    expect(opacityOf(root.element)).toBe("1")
    wrapper.unmount()
  })

  it("LoadingState 在阈值内卸载：从未揭示，且定时器被清理", async () => {
    vi.useFakeTimers()
    const clearSpy = vi.spyOn(globalThis, "clearTimeout")
    const wrapper = mount(LoadingState, { props: { title: "加载中" } })
    await vi.advanceTimersByTimeAsync(100)
    await nextTick()
    expect(opacityOf(wrapper.get('[data-testid="loading-state"]').element)).toBe("0")
    wrapper.unmount()
    expect(clearSpy).toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(LOADING_REVEAL_DELAY_MS)
    expect(clearSpy).toHaveBeenCalledTimes(1)
  })

  it("ErrorState 点击重试派发 retry 事件", async () => {
    const message = "网络错误"
    const wrapper = mount(ErrorState, { props: { title: "加载失败", message } })
    expect(wrapper.text()).toContain(message)
    await wrapper.find("button").trigger("click")
    expect(wrapper.emitted("retry")).toHaveLength(1)
  })

  it("NoPermission 透传文案与两个出口（插槽）", () => {
    const wrapper = mount(NoPermission, {
      props: { title: "NP-1", description: "NP-D" },
      slots: {
        default: '<a data-testid="exit-back">出口一</a><a data-testid="exit-home">出口二</a>',
      },
    })
    expect(wrapper.text()).toContain("NP-1")
    expect(wrapper.text()).toContain("NP-D")
    // 两个出口都可点：一个返回、一个回首页（具体文案由调用方决定）
    expect(wrapper.get('[data-testid="exit-back"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="exit-home"]').exists()).toBe(true)
  })

  it("LongText 把完整文本放进 title", () => {
    const longText = "一个很长很长的标题文本"
    const wrapper = mount(LongText, { props: { text: longText } })
    expect(wrapper.attributes("title")).toBe(longText)
  })
})

describe("AppButton / AppPagination / AppTable（F06）", () => {
  it("AppButton 透传文案并响应 disabled", () => {
    const label = "保存"
    const wrapper = mount(AppButton, {
      props: { variant: "primary", size: "sm", disabled: true },
      slots: { default: label },
    })
    expect(wrapper.text()).toBe(label)
    expect(wrapper.attributes("disabled")).toBeDefined()
  })

  it("AppPagination 边界禁用且只派发合法页码", async () => {
    const wrapper = mount(AppPagination, { props: { page: 1, totalPages: 3 } })
    expect(wrapper.get('[data-testid="page-prev"]').attributes("disabled")).toBeDefined()
    await wrapper.get('[data-testid="page-next"]').trigger("click")
    expect(wrapper.emitted("update:page")?.[0]).toEqual([2])
  })

  it("AppTable 渲染列与行", () => {
    const columns = [
      { key: "name", title: "姓名" },
      { key: "ac", title: "AC", align: "right" as const },
    ]
    const rows = [{ name: "张三", ac: 100 }]
    const wrapper = mount(AppTable, {
      props: { columns, rows },
    })
    expect(wrapper.findAll('[data-testid="data-header"]').map((node) => node.text())).toEqual(
      columns.map((column) => column.title),
    )
    expect(wrapper.get('[data-testid="data-row"]').text()).toContain(rows[0]!.name)
  })

  it("AppTable 三态：loading / error / empty 都渲染在表内", () => {
    const loading = mount(AppTable, {
      props: { columns: [{ key: "a", title: "A" }], rows: [], loading: true },
    })
    expect(loading.find('[data-testid="loading-state"]').exists()).toBe(true)

    const error = mount(AppTable, {
      props: { columns: [{ key: "a", title: "A" }], rows: [], error: "boom" },
    })
    expect(error.find('[data-testid="error-state"]').exists()).toBe(true)
    expect(error.get('[data-testid="table-error"]').text()).toContain("boom")

    const empty = mount(AppTable, {
      props: { columns: [{ key: "a", title: "A" }], rows: [], emptyTitle: "暂无数据" },
    })
    expect(empty.find('[data-testid="table-empty"]').exists()).toBe(true)
    expect(empty.find('[data-testid="empty-state"]').exists()).toBe(true)
  })
})
