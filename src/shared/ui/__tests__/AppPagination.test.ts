/**
 * W6-06：AppPagination 边界（只有一页时不显示、首尾禁用、受控事件、整体 disabled）。
 */
import { describe, expect, it } from "vitest"
import { mount } from "@vue/test-utils"
import AppPagination from "@/shared/ui/AppPagination.vue"

describe("AppPagination（W6-06）", () => {
  it("只有一页时不渲染导航（不占位、不出现无效按钮）", () => {
    const wrapper = mount(AppPagination, { props: { page: 1, totalPages: 1 } })
    expect(wrapper.find("nav[aria-label='分页']").exists()).toBe(false)
    expect(wrapper.text()).toBe("")
  })

  it("中间页：上一页/下一页都能点，派发 update:page 的目标页码", async () => {
    const wrapper = mount(AppPagination, { props: { page: 2, totalPages: 4 } })
    expect(wrapper.text()).toContain("2 / 4")
    const prev = wrapper.get('[data-testid="page-prev"]')
    const next = wrapper.get('[data-testid="page-next"]')
    expect(prev.attributes("disabled")).toBeUndefined()
    expect(next.attributes("disabled")).toBeUndefined()
    await prev.trigger("click")
    await next.trigger("click")
    expect(wrapper.emitted("update:page")?.map((args) => args[0])).toEqual([1, 3])
  })

  it("首尾页：上一页/下一页分别禁用，点了也不发事件", async () => {
    const first = mount(AppPagination, { props: { page: 1, totalPages: 3 } })
    const firstPrev = first.get('[data-testid="page-prev"]')
    const firstNext = first.get('[data-testid="page-next"]')
    expect(firstPrev.attributes("disabled")).toBeDefined()
    expect(firstNext.attributes("disabled")).toBeUndefined()
    await firstPrev.trigger("click")
    expect(first.emitted("update:page")).toBeUndefined()

    const last = mount(AppPagination, { props: { page: 3, totalPages: 3 } })
    const lastPrev = last.get('[data-testid="page-prev"]')
    const lastNext = last.get('[data-testid="page-next"]')
    expect(lastPrev.attributes("disabled")).toBeUndefined()
    expect(lastNext.attributes("disabled")).toBeDefined()
    await lastNext.trigger("click")
    expect(last.emitted("update:page")).toBeUndefined()
  })

  it("disabled 时两个按钮都禁用（加载中不允许翻页）", () => {
    const wrapper = mount(AppPagination, { props: { page: 2, totalPages: 5, disabled: true } })
    expect(wrapper.get('[data-testid="page-prev"]').attributes("disabled")).toBeDefined()
    expect(wrapper.get('[data-testid="page-next"]').attributes("disabled")).toBeDefined()
  })
})
