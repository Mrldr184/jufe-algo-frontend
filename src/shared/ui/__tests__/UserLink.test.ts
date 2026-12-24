/** UserLink：有 id 才能进主页、路径段编码、可访问名与键盘焦点。 */
import { describe, expect, it } from "vitest"
import { flushPromises, mount } from "@vue/test-utils"
import { createMemoryHistory, createRouter } from "vue-router"
import UserLink from "../UserLink.vue"

const USER_ID = "01930000-0000-7000-8000-000000000701"

const buildRouter = async () => {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/", component: { template: "<div />" } },
      { path: "/users/:id", name: "UserProfile", component: { template: "<div />" } },
    ],
  })
  await router.push("/")
  await router.isReady()
  return router
}

describe("UserLink", () => {
  it("有 user id 时渲染可读名称的主页链接，可键盘聚焦并点击进入主页", async () => {
    const router = await buildRouter()
    const wrapper = mount(UserLink, {
      props: { userId: USER_ID, name: "张三", username: "s20230001" },
      attachTo: document.body,
      global: { plugins: [router] },
    })
    const link = wrapper.get('a[href="/users/' + USER_ID + '"]')
    expect(link.attributes("aria-label")).toBe("查看 张三 的主页")
    expect(link.text()).toContain("张三")

    link.element.focus()
    expect(document.activeElement).toBe(link.element)
    await link.trigger("click")
    await flushPromises()
    expect(router.currentRoute.value.path).toBe("/users/" + USER_ID)
    wrapper.unmount()
  })

  it("id 缺失或为空白时保留姓名但不生成链接", () => {
    const wrapper = mount(UserLink, {
      props: { userId: "   ", name: "李四", username: "s20230002" },
    })
    expect(wrapper.find("a").exists()).toBe(false)
    expect(wrapper.text()).toContain("李四")
    wrapper.unmount()
  })

  it("仅头像模式仍提供包含姓名的可访问名称", async () => {
    const router = await buildRouter()
    const wrapper = mount(UserLink, {
      props: { userId: USER_ID, name: "张三", mode: "avatar", size: "sm" },
      global: { plugins: [router] },
    })
    const link = wrapper.get("a")
    expect(link.attributes("href")).toBe("/users/" + USER_ID)
    expect(link.attributes("aria-label")).toBe("查看 张三 的主页")
    expect(link.text()).not.toContain("张三")
    wrapper.unmount()
  })

  it("姓名缺失时以用户名作为展示名与可访问名", async () => {
    const router = await buildRouter()
    const wrapper = mount(UserLink, {
      props: { userId: USER_ID, name: "  ", username: "s20230001" },
      global: { plugins: [router] },
    })
    expect(wrapper.get("a").attributes("aria-label")).toBe("查看 s20230001 的主页")
    expect(wrapper.get("a").text()).toContain("s20230001")
    wrapper.unmount()
  })
})
