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
  it("EmptyState 渲染标题/描述/动作插槽", () => {
    const wrapper = mount(EmptyState, {
      props: { title: "暂无数据", description: "去绑定 OJ 后再来" },
      slots: { default: "<button>去绑定</button>" },
    })
    expect(wrapper.text()).toContain("暂无数据")
    expect(wrapper.text()).toContain("去绑定 OJ 后再来")
    expect(wrapper.find("button").exists()).toBe(true)
  })

  it("LoadingState 渲染占位高度（不整页遮罩）", () => {
    const wrapper = mount(LoadingState, { props: { title: "加载中", height: 120 } })
    expect(wrapper.text()).toContain("加载中")
    expect(wrapper.find(".load-b").attributes("style")).toContain("120px")
  })

  it("ErrorState 点击重试派发 retry 事件", async () => {
    const wrapper = mount(ErrorState, { props: { title: "加载失败", message: "网络错误" } })
    expect(wrapper.text()).toContain("网络错误")
    await wrapper.find("button").trigger("click")
    expect(wrapper.emitted("retry")).toHaveLength(1)
  })

  it("NoPermission 渲染 403 文案与两个出口（插槽）", () => {
    const wrapper = mount(NoPermission, {
      slots: { default: "<a>回首页</a><a>登录</a>" },
    })
    expect(wrapper.text()).toContain("没有访问权限")
    expect(wrapper.findAll("a")).toHaveLength(2)
  })

  it("LongText 单行省略并带 title", () => {
    const wrapper = mount(LongText, { props: { text: "一个很长很长的标题文本" } })
    expect(wrapper.attributes("title")).toBe("一个很长很长的标题文本")
    expect(wrapper.classes()).toContain("long-text")
  })
})

describe("AppButton / AppPagination / AppTable（F06）", () => {
  it("AppButton 支持 variant/size/disabled 且不显示为裸按钮", () => {
    const wrapper = mount(AppButton, {
      props: { variant: "primary", size: "sm", disabled: true },
      slots: { default: "保存" },
    })
    const cls = wrapper.classes()
    expect(cls).toContain("app-button")
    expect(cls).toContain("app-button-primary")
    expect(cls).toContain("app-button-sm")
    expect(wrapper.attributes("disabled")).toBeDefined()
  })

  it("AppPagination 边界禁用且只派发合法页码", async () => {
    const wrapper = mount(AppPagination, { props: { page: 1, totalPages: 3 } })
    const [prev, next] = wrapper.findAll("button")
    expect(prev?.attributes("disabled")).toBeDefined()
    await next?.trigger("click")
    expect(wrapper.emitted("update:page")?.[0]).toEqual([2])
  })

  it("AppTable 渲染列/行并支持数值列右对齐", () => {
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
    expect(wrapper.findAll("td")[1]?.classes()).toContain("num")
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
