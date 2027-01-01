/**
 * AppTable 单元格口径（null/对象/自定义插槽/内嵌五态/重试）。
 * 断言用户可见文本与事件，不断言内部实现。
 */
import { describe, expect, it, vi } from "vitest"
import { h } from "vue"
import { mount } from "@vue/test-utils"
import AppTable from "@/shared/ui/AppTable.vue"

const COLUMNS = [
  { key: "name", title: "姓名" },
  { key: "ac", title: "AC", align: "right" as const },
]

describe("AppTable（W6-06）", () => {
  it("null/undefined 渲染成「—」，对象按 JSON 展开（不出现 null/undefined 字面量）", () => {
    const wrapper = mount(AppTable, {
      props: {
        columns: COLUMNS,
        rows: [
          { name: null, ac: undefined },
          { name: { solved: 3 }, ac: 10 },
        ],
      },
    })
    const cells = wrapper
      .findAll('[data-testid="data-row"]')
      .map((row) => row.findAll('[data-testid="data-cell"]').map((c) => c.text()))
    expect(cells[0]).toEqual(["—", "—"])
    expect(cells[1]?.[0]).toBe('{"solved":3}')
    expect(wrapper.text()).not.toContain("null")
    expect(wrapper.text()).not.toContain("undefined")
  })

  it("cell-<key> 插槽接管渲染（自定义内容优先于默认文本）", () => {
    const rowName = "张三"
    const suffix = "同学"
    const wrapper = mount(AppTable, {
      props: { columns: COLUMNS, rows: [{ name: rowName, ac: 100 }] },
      slots: {
        "cell-name": (params: { row: Record<string, unknown> }) =>
          h("strong", { "data-testid": "slot-name" }, String(params.row.name) + suffix),
      },
    })
    expect(wrapper.get('[data-testid="slot-name"]').text()).toBe(rowName + suffix)
    // 未提供插槽的列仍走默认格式化
    expect(wrapper.findAll('[data-testid="data-cell"]')[1]?.text()).toBe("100")
  })

  it("error 态在表内显示错误条，点重试派发 retry（不是整页 Toast）", async () => {
    const errorText = "统计服务暂时不可用"
    const wrapper = mount(AppTable, {
      props: { columns: COLUMNS, rows: [], error: errorText },
    })
    expect(wrapper.find('[data-testid="table-error"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="table-error"]').text()).toContain(errorText)
    const retry = wrapper.get('[data-testid="error-retry"]')
    await retry.trigger("click")
    expect(wrapper.emitted("retry")).toHaveLength(1)
  })

  it("loading 且已有数据：保留全部旧行并标记刷新中，不换成整表加载态", () => {
    const rowsData = [
      { name: "张三", ac: 1 },
      { name: "李四", ac: 2 },
    ]
    const wrapper = mount(AppTable, {
      props: {
        columns: COLUMNS,
        rows: rowsData,
        loading: true,
      },
    })
    const rows = wrapper.findAll('[data-testid="data-row"]')
    expect(rows).toHaveLength(2)
    expect(wrapper.text()).toContain(rowsData[0]!.name)
    expect(wrapper.text()).toContain(rowsData[1]!.name)
    expect(wrapper.find('[data-testid="loading-state"]').exists()).toBe(false)
    expect(wrapper.get('[role="region"]').attributes("aria-busy")).toBe("true")
  })

  it("loading 且无数据：显示加载态；加载结束的空表给默认空态", () => {
    const loading = mount(AppTable, {
      props: { columns: COLUMNS, rows: [], loading: true },
    })
    expect(loading.find('[data-testid="loading-state"]').exists()).toBe(true)
    expect(loading.get('[role="region"]').attributes("aria-busy")).toBe("true")

    const empty = mount(AppTable, { props: { columns: COLUMNS, rows: [] } })
    expect(empty.find('[data-testid="empty-state"]').exists()).toBe(true)
    expect(empty.find('[data-testid="table-empty"]').exists()).toBe(true)
    expect(empty.get('[role="region"]').attributes("aria-busy")).toBeUndefined()
  })

  it("刷新失败：loading 结束且带 error 时显示错误态，不残留旧行", () => {
    const errorText = "刷新失败，请稍后重试"
    const wrapper = mount(AppTable, {
      props: {
        columns: COLUMNS,
        rows: [{ name: "张三", ac: 1 }],
        loading: false,
        error: errorText,
      },
    })
    expect(wrapper.get('[data-testid="table-error"]').text()).toContain(errorText)
    expect(wrapper.findAll('[data-testid="data-row"]')).toHaveLength(0)
    expect(wrapper.find('[data-testid="loading-state"]').exists()).toBe(false)
    expect(wrapper.get('[role="region"]').attributes("aria-busy")).toBeUndefined()
  })

  it("默认空态只给标题，不渲染动作区", () => {
    const emptyTitle = "还没有数据"
    const wrapper = mount(AppTable, {
      props: { columns: COLUMNS, rows: [], emptyTitle },
    })
    const empty = wrapper.get('[data-testid="table-empty"]')
    expect(empty.text()).toContain(emptyTitle)
    // 默认空态只给一句话，不塞主操作（要操作就传 #empty 插槽）
    expect(empty.findAll("button")).toHaveLength(0)
  })

  it("#empty 插槽：渲染非紧凑空态，标题/说明保留，动作区放调用方按钮", async () => {
    const onCreate = vi.fn()
    const emptyTitle = "还没有团队"
    const emptyDescription = "换个关键词试试，或创建一个新团队"
    const wrapper = mount(AppTable, {
      props: {
        columns: COLUMNS,
        rows: [],
        emptyTitle,
        emptyDescription,
      },
      slots: {
        empty: () => h("button", { class: "empty-cta", onClick: onCreate }, "创建团队"),
      },
    })
    expect(wrapper.text()).toContain(emptyTitle)
    expect(wrapper.text()).toContain(emptyDescription)
    await wrapper.find("button.empty-cta").trigger("click")
    expect(onCreate).toHaveBeenCalledTimes(1)
  })
})
