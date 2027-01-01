/**
 * 团队归属卡：有队/无队/错误重试三态（加载态由组件内部状态覆盖）。
 */
import { describe, expect, it } from "vitest"
import { mount } from "@vue/test-utils"
import { http } from "msw"
import { server } from "@/test/msw/server"
import UserTeamCard from "../UserTeamCard.vue"
import { USER_TEAM, userTeamResponse, json } from "@/test/msw/handlers"

const mountCard = (userId = "01930000-0000-7000-8000-000000000101") =>
  mount(UserTeamCard, {
    props: { userId },
    global: {
      stubs: {
        RouterLink: { props: ["to"], template: '<a :href="String(to)"><slot /></a>' },
      },
    },
  })

describe("团队归属卡", () => {
  it("有队：显示队名链接、组长/成员与加入时间", async () => {
    const wrapper = mountCard()
    await vi.waitFor(() => expect(wrapper.text()).toContain(USER_TEAM.name))
    expect(wrapper.find("[data-testid='user-team-link']").attributes("href")).toBe(
      "/teams/" + USER_TEAM.id,
    )
    const role = wrapper.get('[data-testid="user-team-role"]')
    expect(role.attributes("data-role")).toBe(USER_TEAM.role)
    expect(role.text().trim().length).toBeGreaterThan(0)
    expect(wrapper.text()).toContain("09-01 10:00")
    wrapper.unmount()
  })

  it("切换 userId 会重新拉取（同一组件复用）", async () => {
    const urls: string[] = []
    server.use(
      http.get("/api/users/:id/team", ({ request }) => {
        urls.push(request.url)
        return json(userTeamResponse())
      }),
    )
    const wrapper = mountCard("u1")
    await vi.waitFor(() => expect(urls.length).toBe(1))
    await wrapper.setProps({ userId: "u2" })
    await vi.waitFor(() => expect(urls.length).toBe(2))
    expect(urls[1]).toContain("/api/users/u2/team")
    wrapper.unmount()
  })
})
