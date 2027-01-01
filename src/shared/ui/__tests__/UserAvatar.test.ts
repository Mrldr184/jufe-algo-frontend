/** UserAvatar：姓名首字回退、可选图片与坏图回落。 */
import { describe, expect, it } from "vitest"
import { mount } from "@vue/test-utils"
import UserAvatar from "../UserAvatar.vue"

describe("UserAvatar", () => {
  it("没有图片时显示姓名首字，姓名空时回退用户名", () => {
    const name = "张三"
    const byName = mount(UserAvatar, { props: { name, username: "zhangsan" } })
    expect(byName.text()).toBe(Array.from(name)[0])
    byName.unmount()

    const username = "zhangsan"
    const byUsername = mount(UserAvatar, { props: { name: "  ", username } })
    expect(byUsername.text()).toBe(username[0])
    byUsername.unmount()
  })

  it("有可用图片时渲染装饰性图片，坏图后回落首字", async () => {
    const name = "张三"
    const wrapper = mount(UserAvatar, {
      props: { name, src: "https://example.test/avatar.png" },
    })
    const img = wrapper.get("img")
    expect(img.attributes("src")).toBe("https://example.test/avatar.png")
    expect(img.attributes("alt")).toBe("")
    expect(wrapper.text()).toBe("")

    await img.trigger("error")
    expect(wrapper.find("img").exists()).toBe(false)
    expect(wrapper.text()).toBe(Array.from(name)[0])
    wrapper.unmount()
  })
})
