/**
 * 首页测试用的真实 KeepAlive 宿主：切换到 other 再切回 cached 会驱动 onActivated。
 * 不依赖 DOM 结构，只用作激活/停用的驱动器。
 */
import { defineComponent, h, KeepAlive, nextTick, ref, type Component, type Ref } from "vue"
import { mount } from "@vue/test-utils"

export type ActivationKey = "cached" | "other"

export const switchTo = async (show: Ref<ActivationKey>, next: ActivationKey): Promise<void> => {
  show.value = next
  await nextTick()
}

export const leaveAndReturn = async (show: Ref<ActivationKey>): Promise<void> => {
  await switchTo(show, "other")
  await switchTo(show, "cached")
}

const OtherProbe: Component = defineComponent({
  name: "OtherProbe",
  setup: () => () => h("div", "other"),
})

export const mountWithKeepAlive = (
  cached: Component,
  options: { initial?: ActivationKey; stubs?: Record<string, boolean | Component> } = {},
) => {
  const show = ref<ActivationKey>(options.initial ?? "cached")
  const Host = defineComponent({
    name: "HomeKeepAliveHost",
    setup() {
      return () =>
        h(KeepAlive, null, {
          default: () => h(show.value === "cached" ? cached : OtherProbe),
        })
    },
  })
  const wrapper = mount(Host, options.stubs ? { global: { stubs: options.stubs } } : {})
  return { show, wrapper }
}
