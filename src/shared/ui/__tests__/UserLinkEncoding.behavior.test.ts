/** UserLink（独立验证）：路径段编码、null/空白 id 不生成链接、头像可访问名回退。 */
import { describe, expect, it } from "vitest"
import { mount } from "@vue/test-utils"
import { createMemoryHistory, createRouter } from "vue-router"
import UserLink from "../UserLink.vue"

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

describe("UserLink · 路径与可访问名边界", () => {
  it("含斜杠/空格的 user id 作为单个路径段编码，不额外生成路径层级", async () => {
    const router = await buildRouter()
    const id = "a/b c"
    const wrapper = mount(UserLink, {
      props: { userId: id, name: "张三" },
      global: { plugins: [router] },
    })
    const link = wrapper.get("a")
    expect(link.attributes("href")).toBe("/users/" + encodeURIComponent(id))
    expect(link.attributes("href")).toBe("/users/a%2Fb%20c")
    expect(link.attributes("aria-label")).toBe("查看 张三 的主页")
    wrapper.unmount()
  })

  it("user id 为 null 或空白时保留展示但不生成链接；纯头像模式用 username 兜底可访问名", async () => {
    const router = await buildRouter()
    const noId = mount(UserLink, { props: { userId: null, name: "李四", username: "s2" } })
    expect(noId.find("a").exists()).toBe(false)
    expect(noId.text()).toContain("李四")
    noId.unmount()

    const avatarOnly = mount(UserLink, {
      props: {
        userId: "01930000-0000-7000-8000-000000000701",
        name: "  ",
        username: "s20230001",
        mode: "avatar",
      },
      global: { plugins: [router] },
    })
    const link = avatarOnly.get("a")
    expect(link.attributes("aria-label")).toBe("查看 s20230001 的主页")
    expect(link.text()).not.toContain("s20230001")
    avatarOnly.unmount()
  })
})
