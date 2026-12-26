/**
 * 团队成员表：姓名后的站内主页入口（可访问名 / 目标 / 键盘聚焦 / 缺失标识降级）。
 */
import { describe, expect, it } from "vitest"
import { flushPromises, mount } from "@vue/test-utils"
import { createMemoryHistory, createRouter } from "vue-router"
import TeamMemberTable from "../TeamMemberTable.vue"
import type { TeamMember } from "../../api"

const TEAM_ID = "01930000-0000-7000-8000-000000000801"

const LEADER: TeamMember = {
  user_id: "01930000-0000-7000-8000-000000000701",
  username: "s20230001",
  name: "张三",
  role: "LEADER",
  joined_at: "2026-12-01T02:00:00Z",
}

const MEMBER: TeamMember = {
  user_id: "01930000-0000-7000-8000-000000000705",
  username: "s20230002",
  name: "李四",
  role: "MEMBER",
  joined_at: "2026-12-02T02:00:00Z",
}

const buildRouter = async () => {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/teams/:id", component: { template: "<div />" } },
      { path: "/users/:id", name: "UserProfile", component: { template: "<div />" } },
    ],
  })
  await router.push("/teams/" + TEAM_ID)
  await router.isReady()
  return router
}

const mountTable = async (rows: TeamMember[] = [LEADER, MEMBER]) => {
  const router = await buildRouter()
  const wrapper = mount(TeamMemberTable, {
    props: { rows },
    attachTo: document.body,
    global: { plugins: [router] },
  })
  return { router, wrapper }
}

describe("团队成员主页入口", () => {
  it("每个成员的姓名就是主页链接，并有可读名称", async () => {
    const { wrapper } = await mountTable()
    const leaderLink = wrapper.get('a[aria-label="查看 张三 的主页"]')
    const memberLink = wrapper.get('a[aria-label="查看 李四 的主页"]')
    expect(leaderLink.attributes("href")).toBe("/users/" + LEADER.user_id)
    expect(memberLink.attributes("href")).toBe("/users/" + MEMBER.user_id)
    expect(leaderLink.text()).toContain("张三")
    expect(memberLink.text()).toContain("李四")

    const rows = wrapper.findAll('[data-testid="data-row"]')
    const leaderText = rows[0]!.text()
    expect(leaderText).toContain("张三")
    expect(leaderText).toContain("@s20230001")
    // 同一成员只有一个进入主页的 tab stop（不再保留下方「主页」文本链接）
    expect(wrapper.findAll('a[href="/users/' + LEADER.user_id + '"]')).toHaveLength(1)
    wrapper.unmount()
  })

  it("点击主页链接进入该成员主页，链接可键盘聚焦", async () => {
    const { router, wrapper } = await mountTable()
    const link = wrapper.get('a[aria-label="查看 李四 的主页"]').element as HTMLElement
    link.focus()
    expect(document.activeElement).toBe(link)

    await wrapper.get('a[aria-label="查看 李四 的主页"]').trigger("click")
    await flushPromises()
    expect(router.currentRoute.value.name).toBe("UserProfile")
    expect(router.currentRoute.value.path).toBe("/users/" + MEMBER.user_id)
    wrapper.unmount()
  })

  it("成员缺少 user_id 时仍显示资料但不生成主页链接", async () => {
    const { wrapper } = await mountTable([{ ...MEMBER, user_id: "   " }])
    expect(wrapper.text()).toContain("李四")
    expect(wrapper.text()).toContain("@s20230002")
    expect(wrapper.findAll("a")).toHaveLength(0)
    wrapper.unmount()
  })

  it("user_id 作为单个路径段编码，不会偏离成员主页路由", async () => {
    const oddId = "a/b c?"
    const { wrapper } = await mountTable([{ ...MEMBER, user_id: oddId }])
    const link = wrapper.get('a[aria-label="查看 李四 的主页"]')
    expect(link.attributes("href")).toBe("/users/" + encodeURIComponent(oddId))
    wrapper.unmount()
  })
})
