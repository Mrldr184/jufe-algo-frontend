/** 入队申请审批表：申请人姓名是通往个人主页的入口。 */
import { describe, expect, it } from "vitest"
import { mount } from "@vue/test-utils"
import TeamApplicationsTable from "../TeamApplicationsTable.vue"
import { APPLICATION_PENDING } from "@/test/msw/teamHandlers"

const mountTable = (rows = [APPLICATION_PENDING]) =>
  mount(TeamApplicationsTable, {
    props: { rows, mode: "review" },
    global: {
      stubs: {
        RouterLink: { props: ["to"], template: '<a :href="String(to)"><slot /></a>' },
      },
    },
  })

describe("入队申请审批表：主页入口", () => {
  it("申请人姓名与头像链接到其个人主页，并有可读名称", () => {
    const wrapper = mountTable()
    const link = wrapper.get('a[href="/users/' + APPLICATION_PENDING.user.id + '"]')
    expect(link.attributes("aria-label")).toContain(APPLICATION_PENDING.user.name)
    expect(link.text()).toContain(APPLICATION_PENDING.user.name)
    expect(wrapper.text()).toContain("@" + APPLICATION_PENDING.user.username)
    wrapper.unmount()
  })

  it("申请人缺少 id 时仍显示姓名，但不生成链接", () => {
    const row = {
      ...APPLICATION_PENDING,
      user: { ...APPLICATION_PENDING.user, id: "   " },
    }
    const wrapper = mountTable([row])
    expect(wrapper.findAll("a[href^='/users/']")).toHaveLength(0)
    expect(wrapper.text()).toContain(row.user.name)
    wrapper.unmount()
  })
})
