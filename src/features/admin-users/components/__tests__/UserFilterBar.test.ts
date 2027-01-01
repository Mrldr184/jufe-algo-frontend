/**
 * 后台用户筛选条（固定角色隐藏下拉、下拉即时生效、关键词回车/失焦才发请求）。
 */
import { describe, expect, it } from "vitest"
import { mount } from "@vue/test-utils"
import UserFilterBar from "../UserFilterBar.vue"

const mountBar = (props: Record<string, unknown> = {}) =>
  mount(UserFilterBar, { props: { filters: {}, ...props } })

describe("用户筛选条（W6-06）", () => {
  it("fixedRole 时隐藏角色下拉，只保留状态/关键词", () => {
    const wrapper = mountBar({ fixedRole: "TEACHER" })
    expect(wrapper.find('[data-testid="filter-role-select"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="filter-status-select"]').exists()).toBe(true)
    expect(wrapper.findAll("select")).toHaveLength(1)
  })

  it("状态下拉即时生效：选中/清空都派发 update:filters", async () => {
    const wrapper = mountBar()
    const statusSelect = wrapper.find('[data-testid="filter-status-select"]')
    await statusSelect.setValue("DISABLED")
    expect(wrapper.emitted("update:filters")?.[0]).toEqual([{ status: "DISABLED" }])
    await statusSelect.setValue("")
    expect(wrapper.emitted("update:filters")?.[1]).toEqual([{ status: undefined }])
  })

  it("关键词在回车时提交并 trim；刷新/重置筛选各自派发事件", async () => {
    const keyword = "张三"
    const wrapper = mountBar({ filters: { keyword: "" } })
    const input = wrapper.get('[data-testid="filter-keyword"]')
    await input.setValue("  " + keyword + "  ")
    await input.trigger("keyup.enter")
    expect(wrapper.emitted("update:filters")?.[0]).toEqual([{ keyword }])

    await wrapper.get('[data-testid="filter-refresh"]').trigger("click")
    await wrapper.get('[data-testid="filter-reset"]').trigger("click")
    expect(wrapper.emitted("refresh")).toHaveLength(1)
    expect(wrapper.emitted("reset")).toHaveLength(1)
  })
})
