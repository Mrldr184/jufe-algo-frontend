/**
 * W6-06：CursorPager（游标分页，不显示总页数）的可用性与事件。
 */
import { describe, expect, it } from "vitest"
import { mount } from "@vue/test-utils"
import CursorPager from "@/shared/ui/CursorPager.vue"

describe("CursorPager（W6-06）", () => {
  it("没有上一页也没有下一页时整个控件不渲染", () => {
    const wrapper = mount(CursorPager, { props: { hasPrev: false, hasNext: false, depth: 1 } })
    expect(wrapper.find("nav[aria-label='游标分页']").exists()).toBe(false)
    expect(wrapper.text()).toBe("")
  })

  it("首屏（只有下一页）时上一页禁用、下一页可点，并说明不显示总页数", async () => {
    const wrapper = mount(CursorPager, { props: { hasPrev: false, hasNext: true, depth: 1 } })
    const [prev, next] = wrapper.findAll("button")
    expect(prev?.attributes("disabled")).toBeDefined()
    expect(next?.attributes("disabled")).toBeUndefined()
    expect(wrapper.text()).toContain("第 1 页")
    expect(wrapper.text()).toContain("游标分页：不显示总页数")
    await next!.trigger("click")
    expect(wrapper.emitted("next")).toHaveLength(1)
    expect(wrapper.emitted("prev")).toBeUndefined()
  })

  it("末页：上一页可点、下一页禁用；disabled 时两个按钮都不可用", async () => {
    const wrapper = mount(CursorPager, { props: { hasPrev: true, hasNext: false, depth: 3 } })
    const [prev, next] = wrapper.findAll("button")
    expect(prev?.attributes("disabled")).toBeUndefined()
    expect(next?.attributes("disabled")).toBeDefined()
    await prev!.trigger("click")
    expect(wrapper.emitted("prev")).toHaveLength(1)

    const disabled = mount(CursorPager, {
      props: { hasPrev: true, hasNext: true, depth: 2, disabled: true },
    })
    for (const button of disabled.findAll("button")) {
      expect(button.attributes("disabled")).toBeDefined()
    }
  })
})
