/**
 * W6-06：后台用户表格（不含学号/邮箱列、角色状态中文、操作事件、空态/错误重试）。
 */
import { describe, expect, it } from "vitest"
import { mount } from "@vue/test-utils"
import AdminUsersTable from "../AdminUsersTable.vue"
import { ADMIN_USER_ROW } from "@/test/msw/handlers"

const mountTable = (props: Record<string, unknown> = {}) =>
  mount(AdminUsersTable, { props: { rows: [ADMIN_USER_ROW], ...props } })

describe("后台用户表格（W6-06）", () => {
  it("渲染用户名/姓名/角色/状态/行政班，且没有学号与邮箱列", () => {
    const wrapper = mountTable()
    expect(wrapper.text()).toContain("s20230001")
    expect(wrapper.text()).toContain("张三")
    expect(wrapper.text()).toContain("学生")
    expect(wrapper.text()).toContain("正常")
    expect(wrapper.text()).toContain("2202 班")

    const headers = wrapper.findAll("th").map((th) => th.text())
    expect(headers.join("|")).not.toContain("学号")
    expect(headers.join("|")).not.toContain("邮箱")
    // fixture 里 student_id 有值，但 UI 不应把它渲染出来
    expect(wrapper.text()).not.toContain(ADMIN_USER_ROW.student_id)
  })

  it("点「设置」/「重置密码」把整行用户派发给父页面", async () => {
    const wrapper = mountTable()
    await wrapper.find("[data-testid='edit-user']").trigger("click")
    await wrapper.find("[data-testid='reset-password']").trigger("click")
    expect(wrapper.emitted("edit")?.[0]?.[0]).toMatchObject({ username: "s20230001" })
    expect(wrapper.emitted("reset")?.[0]?.[0]).toMatchObject({ id: ADMIN_USER_ROW.id })
  })

  it("空数据显示空态；加载失败时点重试派发 refresh", async () => {
    const empty = mountTable({ rows: [] })
    expect(empty.text()).toContain("没有匹配的用户")

    const failed = mountTable({ rows: [], error: "只有管理员可以查看用户列表。" })
    expect(failed.text()).toContain("只有管理员可以查看用户列表")
    const retry = failed.findAll("button").find((button) => button.text().includes("重试"))
    await retry!.trigger("click")
    expect(failed.emitted("refresh")).toHaveLength(1)
  })
})
