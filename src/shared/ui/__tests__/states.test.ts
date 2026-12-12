/**
 * F05：五态组件 + F06：AppButton/AppPagination/AppTable 的渲染测试。
 * 断言的是契约（文本/事件/禁用），不是内部实现。
 */
import { describe, expect, it } from "vitest"
import { mount } from "@vue/test-utils"
import EmptyState from "@/shared/ui/states/EmptyState.vue"
import LoadingState from "@/shared/ui/states/LoadingState.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import NoPermission from "@/shared/ui/states/NoPermission.vue"
import LongText from "@/shared/ui/states/LongText.vue"
import AppButton from "@/shared/ui/AppButton.vue"
import AppPagination from "@/shared/ui/AppPagination.vue"
import AppTable from "@/shared/ui/AppTable.vue"

describe("五态组件（F05）", () => {
  it("EmptyState 透传标题/描述/动作插槽", () => {
    const wrapper = mount(EmptyState, {
      props: { title: "T-1", description: "D-1" },
      slots: { default: "<button>下一步</button>" },
    })
    expect(wrapper.text()).toContain("T-1")
    expect(wrapper.text()).toContain("D-1")
    expect(wrapper.find("button").text()).toBe("下一步")
  })

  it("LoadingState 渲染加载中占位", () => {
    const wrapper = mount(LoadingState, { props: { title: "加载中", height: 120 } })
    expect(wrapper.text()).toContain("加载中")
  })

  it("ErrorState 点击重试派发 retry 事件", async () => {
    const wrapper = mount(ErrorState, { props: { title: "加载失败", message: "网络错误" } })
    expect(wrapper.text()).toContain("网络错误")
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
    const wrapper = mount(LongText, { props: { text: "一个很长很长的标题文本" } })
    expect(wrapper.attributes("title")).toBe("一个很长很长的标题文本")
  })
})

describe("AppButton / AppPagination / AppTable（F06）", () => {
  it("AppButton 透传文案并响应 disabled", () => {
    const wrapper = mount(AppButton, {
      props: { variant: "primary", size: "sm", disabled: true },
      slots: { default: "保存" },
    })
    expect(wrapper.text()).toBe("保存")
    expect(wrapper.attributes("disabled")).toBeDefined()
  })

  it("AppPagination 边界禁用且只派发合法页码", async () => {
    const wrapper = mount(AppPagination, { props: { page: 1, totalPages: 3 } })
    expect(wrapper.get('[data-testid="page-prev"]').attributes("disabled")).toBeDefined()
    await wrapper.get('[data-testid="page-next"]').trigger("click")
    expect(wrapper.emitted("update:page")?.[0]).toEqual([2])
  })

  it("AppTable 渲染列与行", () => {
    const wrapper = mount(AppTable, {
      props: {
        columns: [
          { key: "name", title: "姓名" },
          { key: "ac", title: "AC", align: "right" },
        ],
        rows: [{ name: "张三", ac: 100 }],
      },
    })
    expect(wrapper.text()).toContain("姓名")
    expect(wrapper.text()).toContain("张三")
  })

  it("AppTable 三态：loading / error / empty 都渲染在表内", () => {
    const loading = mount(AppTable, {
      props: { columns: [{ key: "a", title: "A" }], rows: [], loading: true },
    })
    expect(loading.text()).toContain("加载中")

    const error = mount(AppTable, {
      props: { columns: [{ key: "a", title: "A" }], rows: [], error: "boom" },
    })
    expect(error.text()).toContain("加载失败")

    const empty = mount(AppTable, {
      props: { columns: [{ key: "a", title: "A" }], rows: [], emptyTitle: "暂无数据" },
    })
    expect(empty.text()).toContain("暂无数据")
  })
})
