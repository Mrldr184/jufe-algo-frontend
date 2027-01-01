/**
 * 团队归属卡：有队 / 无队 / 错误重试 / 加载四态。
 *
 * 期望来自 private.yaml getUserTeam 与 《代码怎么组织》：
 * - 无队（team:null）显示空态，不显示链接；
 * - 404/500 都进错误态并可重试，不伪装成「暂无团队」；
 * - 有队显示队名链接、组长/成员与加入时间。
 * 只锁状态与数据，不锁卡片布局与说明文案。
 */
import { describe, expect, it } from "vitest"
import { mount } from "@vue/test-utils"
import { http } from "msw"
import { server } from "@/test/msw/server"
import UserTeamCard from "../UserTeamCard.vue"
import { USER_TEAM, problemResponse, userTeamResponse, json } from "@/test/msw/handlers"
import { formatMonthDayTime } from "@/shared/utils/datetime"

const USER_ID = "01930000-0000-7000-8000-000000000101"

const mountCard = () =>
  mount(UserTeamCard, {
    props: { userId: USER_ID },
    global: {
      stubs: {
        RouterLink: { props: ["to"], template: '<a :href="String(to)"><slot /></a>' },
      },
    },
  })

describe("团队归属卡", () => {
  it("有队：队名链接、角色与加入时间都来自接口数据", async () => {
    server.use(http.get("/api/users/:id/team", () => json(userTeamResponse())))
    const wrapper = mountCard()

    await vi.waitFor(() =>
      expect(wrapper.find("[data-testid='user-team-link']").exists()).toBe(true),
    )
    const link = wrapper.get("[data-testid='user-team-link']")
    expect(link.attributes("href")).toBe("/teams/" + USER_TEAM.id)
    expect(link.text()).toBe(USER_TEAM.name)
    const role = wrapper.get('[data-testid="user-team-role"]')
    expect(role.attributes("data-role")).toBe(USER_TEAM.role)
    expect(role.text().trim().length).toBeGreaterThan(0)
    expect(wrapper.text()).toContain(formatMonthDayTime(USER_TEAM.joined_at))
    wrapper.unmount()
  })

  it("成员角色显示「成员」", async () => {
    server.use(
      http.get("/api/users/:id/team", () => json({ team: { ...USER_TEAM, role: "MEMBER" } })),
    )
    const wrapper = mountCard()
    await vi.waitFor(() =>
      expect(wrapper.find("[data-testid='user-team-link']").exists()).toBe(true),
    )
    const role = wrapper.get('[data-testid="user-team-role"]')
    expect(role.attributes("data-role")).toBe("MEMBER")
    expect(role.text().trim().length).toBeGreaterThan(0)
    wrapper.unmount()
  })

  it("无队：显示空态，没有队名链接", async () => {
    let calls = 0
    server.use(
      http.get("/api/users/:id/team", () => {
        calls += 1
        return json({ team: null })
      }),
    )
    const wrapper = mountCard()

    // 请求返回前应是加载态，不能先闪「暂无团队」
    expect(wrapper.find("[data-testid='user-team-empty']").exists()).toBe(false)
    await vi.waitFor(() => expect(calls).toBe(1))
    await new Promise((resolve) => setTimeout(resolve, 10))
    expect(wrapper.find("[data-testid='user-team-empty']").exists()).toBe(true)
    expect(wrapper.find("[data-testid='user-team-link']").exists()).toBe(false)
    wrapper.unmount()
  })

  it("500：错误态可重试，重试成功后显示队伍", async () => {
    let calls = 0
    const failureDetail = "团队服务暂时不可用"
    server.use(
      http.get("/api/users/:id/team", () => {
        calls += 1
        if (calls === 1) return problemResponse(500, "INTERNAL", failureDetail)
        return json(userTeamResponse())
      }),
    )
    const wrapper = mountCard()
    await vi.waitFor(() =>
      expect(wrapper.find("[data-testid='error-state']").text()).toContain(failureDetail),
    )
    expect(wrapper.find("[data-testid='user-team-empty']").exists()).toBe(false)

    await wrapper.find("[data-testid='error-retry']").trigger("click")
    await vi.waitFor(() =>
      expect(wrapper.find("[data-testid='user-team-link']").exists()).toBe(true),
    )
    expect(calls).toBeGreaterThan(1)
    wrapper.unmount()
  })

  it("404：按错误展示，不显示「暂无团队」", async () => {
    server.use(
      http.get("/api/users/:id/team", () =>
        problemResponse(404, "NOT_FOUND", "用户不存在或已被删除。"),
      ),
    )
    const wrapper = mountCard()
    await vi.waitFor(() => expect(wrapper.find("[data-testid='error-state']").exists()).toBe(true))
    expect(wrapper.find("[data-testid='user-team-empty']").exists()).toBe(false)
    wrapper.unmount()
  })

  it("加载中：先显示加载态，响应后替换为队伍", async () => {
    let release: (() => void) | null = null
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    server.use(
      http.get("/api/users/:id/team", async () => {
        await gate
        return json(userTeamResponse())
      }),
    )
    const wrapper = mountCard()
    await vi.waitFor(() =>
      expect(wrapper.find("[data-testid='loading-state']").exists()).toBe(true),
    )
    expect(wrapper.find("[data-testid='user-team-empty']").exists()).toBe(false)
    release!()
    await vi.waitFor(() =>
      expect(wrapper.find("[data-testid='user-team-link']").exists()).toBe(true),
    )
    wrapper.unmount()
  })
})
