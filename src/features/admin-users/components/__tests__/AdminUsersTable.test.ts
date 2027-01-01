/**
 * 后台用户表格（不含学号/邮箱列、角色状态中文、操作事件、空态/错误重试）。
 */
import { describe, expect, it } from "vitest"
import { mount } from "@vue/test-utils"
import AdminUsersTable from "../AdminUsersTable.vue"
import { ADMIN_USER_ROW } from "@/test/msw/handlers"

const mountTable = (props: Record<string, unknown> = {}) =>
  mount(AdminUsersTable, {
    props: { rows: [ADMIN_USER_ROW], ...props },
    global: {
      stubs: {
        RouterLink: { props: ["to"], template: '<a :href="String(to)"><slot /></a>' },
      },
    },
  })

describe("后台用户表格（W6-06）", () => {
  it("渲染用户名/姓名/角色/状态，且没有学号、邮箱与行政班列", () => {
    const wrapper = mountTable()
    expect(wrapper.text()).toContain(ADMIN_USER_ROW.username)
    expect(wrapper.text()).toContain(ADMIN_USER_ROW.name)
    const role = wrapper.get('[data-testid="user-role"]')
    expect(role.attributes("data-role")).toBe(ADMIN_USER_ROW.role)
    expect(role.text().trim().length).toBeGreaterThan(0)
    const status = wrapper.get('[data-testid="user-status"]')
    expect(status.attributes("data-status")).toBe(ADMIN_USER_ROW.status)
    expect(status.text().trim().length).toBeGreaterThan(0)

    const headers = wrapper.findAll('[data-testid="data-header"]')
    expect(headers.map((th) => th.attributes("data-column-key"))).toEqual([
      "username",
      "name",
      "role",
      "status",
      "actions",
    ])
    // fixture 里 student_id 有值，但 UI 不应把它渲染出来
    expect(wrapper.text()).not.toContain(ADMIN_USER_ROW.student_id)
  })

  it("用户名旁的头像入口进入该用户主页；有 avatar_url 时显示图片", () => {
    const wrapper = mountTable()
    const link = wrapper.get('a[href="/users/' + ADMIN_USER_ROW.id + '"]')
    expect(link.attributes("aria-label")).toContain(ADMIN_USER_ROW.name)
    expect(link.attributes("aria-label")?.length).toBeGreaterThan(ADMIN_USER_ROW.name.length)
    expect(wrapper.text()).toContain("s20230001")
    expect(wrapper.find('a[href="' + "/users/" + ADMIN_USER_ROW.id + '"] img').exists()).toBe(false)
    wrapper.unmount()

    const withAvatar = mountTable({
      rows: [{ ...ADMIN_USER_ROW, avatar_url: "https://example.test/avatar.png" }],
    })
    expect(withAvatar.find('img[src="https://example.test/avatar.png"]').exists()).toBe(true)
    withAvatar.unmount()
  })

  it("用户 id 缺失时仍显示资料但不生成主页链接", () => {
    const wrapper = mountTable({ rows: [{ ...ADMIN_USER_ROW, id: "   " }] })
    expect(wrapper.findAll('a[href^="/users/"]')).toHaveLength(0)
    expect(wrapper.text()).toContain("s20230001")
    wrapper.unmount()
  })

  it("点「设置」/「重置密码」把整行用户派发给父页面", async () => {
    const wrapper = mountTable()
    await wrapper.find("[data-testid='edit-user']").trigger("click")
    await wrapper.find("[data-testid='reset-password']").trigger("click")
    expect(wrapper.emitted("edit")?.[0]?.[0]).toMatchObject({ username: "s20230001" })
    expect(wrapper.emitted("reset")?.[0]?.[0]).toMatchObject({ id: ADMIN_USER_ROW.id })
  })

  it("删除按钮：仅 canDelete=true 且目标不是 ADMIN 时出现，点击派发 delete", async () => {
    const teacherView = mountTable()
    expect(teacherView.find("[data-testid='delete-user']").exists()).toBe(false)

    const adminView = mountTable({ canDelete: true })
    expect(adminView.find("[data-testid='delete-user']").exists()).toBe(true)
    await adminView.find("[data-testid='delete-user']").trigger("click")
    expect(adminView.emitted("delete")?.[0]?.[0]).toMatchObject({ id: ADMIN_USER_ROW.id })

    // 后端 403（不能删其他 ADMIN / 自己）：不给必然失败的入口
    const otherAdmin = mountTable({ rows: [{ ...ADMIN_USER_ROW, role: "ADMIN" }], canDelete: true })
    expect(otherAdmin.find("[data-testid='delete-user']").exists()).toBe(false)
  })

  it("空数据显示空态；加载失败时点重试派发 refresh", async () => {
    const empty = mountTable({ rows: [] })
    expect(empty.find('[data-testid="table-empty"]').exists()).toBe(true)

    const failureDetail = "只有管理员可以查看用户列表。"
    const failed = mountTable({ rows: [], error: failureDetail })
    expect(failed.get('[data-testid="table-error"]').text()).toContain(failureDetail)
    const retry = failed.find('[data-testid="error-retry"]')
    await retry!.trigger("click")
    expect(failed.emitted("refresh")).toHaveLength(1)
  })
})
