import { describe, expect, it } from "vitest"
import { mount } from "@vue/test-utils"
import MeBadge from "@/shared/ui/MeBadge.vue"

describe("MeBadge", () => {
  it("固定呈现「我」，使用共享 me-tag 胶囊视觉", () => {
    const wrapper = mount(MeBadge)
    expect(wrapper.text()).toBe("我")
    expect(wrapper.element.tagName).toBe("SPAN")
    expect(wrapper.classes()).toContain("me-tag")
  })

  it("允许调用方按语义覆盖容器元素", () => {
    const wrapper = mount(MeBadge, { props: { as: "strong" } })
    expect(wrapper.element.tagName).toBe("STRONG")
    expect(wrapper.text()).toBe("我")
  })
})
