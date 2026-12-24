/**
 * 后台用户页（独立验证）：改角色/状态只带对应字段；页面不展示邮箱、学号与行政班列。
 *
 * 期望来自 private.yaml User/UserPatchRequest（User 列表无 email、无班级扁平字段）与 《代码怎么组织》：
 * - PATCH 只允许 role/status（姓名只读，后台无姓名/用户名编辑入口）；
 * - 列表项只渲染用户名/姓名/角色/状态，不渲染学号与邮箱。
 * 只锁请求、状态与数据，不锁 DOM 结构与说明文案。
 */
import { beforeEach, describe, expect, it } from "vitest"
import { nextTick } from "vue"
import { mount } from "@vue/test-utils"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import AdminUsersTable from "../components/AdminUsersTable.vue"
import UserEditDialog from "../components/UserEditDialog.vue"
import { ADMIN_USER_ROW, problemResponse, usersPage } from "@/test/msw/handlers"
import { listUsers, patchUser } from "../api"

describe("后台用户传输层", () => {
  it("改角色/状态：PATCH 只带 role/status", async () => {
    let body: Record<string, unknown> | null = null
    server.use(
      http.patch("/api/users/:id", async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>
        return HttpResponse.json({ ...ADMIN_USER_ROW, role: "ASSISTANT", status: "DISABLED" })
      }),
    )
    const result = await patchUser(ADMIN_USER_ROW.id, { role: "ASSISTANT", status: "DISABLED" })

    expect(body).toEqual({ role: "ASSISTANT", status: "DISABLED" })
    expect(Object.keys(body ?? {}).sort()).toEqual(["role", "status"])
    expect(result.problem).toBeNull()
    expect(result.data?.role).toBe("ASSISTANT")
  })

  it("只传 status 时请求体不带 role", async () => {
    let body: Record<string, unknown> | null = null
    server.use(
      http.patch("/api/users/:id", async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>
        return HttpResponse.json({ ...ADMIN_USER_ROW, status: "LEFT" })
      }),
    )
    await patchUser(ADMIN_USER_ROW.id, { status: "LEFT" })
    expect(body).toEqual({ status: "LEFT" })
  })

  it("403 改其他管理员：problem 原样返回", async () => {
    server.use(
      http.patch("/api/users/:id", () =>
        problemResponse(403, "PERMISSION_DENIED", "不能修改其他管理员的角色或状态。"),
      ),
    )
    const result = await patchUser(ADMIN_USER_ROW.id, { role: "STUDENT" })
    expect(result.data).toBeNull()
    expect(result.problem?.status).toBe(403)
    expect(result.problem?.code).toBe("PERMISSION_DENIED")
  })

  it("列表查询：role/status/class_id/keyword/limit 进查询参数", async () => {
    let captured = ""
    server.use(
      http.get("/api/users", ({ request }) => {
        captured = request.url
        return HttpResponse.json(usersPage(false))
      }),
    )
    await listUsers({ limit: 20, role: "STUDENT", status: "ACTIVE", class_id: "c1", keyword: "张" })

    const params = new URL(captured).searchParams
    expect(params.get("limit")).toBe("20")
    expect(params.get("role")).toBe("STUDENT")
    expect(params.get("status")).toBe("ACTIVE")
    expect(params.get("class_id")).toBe("c1")
    expect(params.get("keyword")).toBe("张")
  })
})

describe("后台用户表格：不展示邮箱 / 学号 / 行政班", () => {
  it("表头没有这三列；行内不渲染学号", () => {
    const wrapper = mount(AdminUsersTable, {
      props: { rows: [ADMIN_USER_ROW] },
      global: {
        stubs: {
          RouterLink: { props: ["to"], template: '<a :href="String(to)"><slot /></a>' },
        },
      },
    })
    const headers = wrapper.findAll('[data-testid="data-header"]').map((th) => th.text())
    expect(headers.join("|")).not.toContain("邮箱")
    expect(headers.join("|")).not.toContain("学号")
    expect(headers.join("|")).not.toContain("行政班")
    expect(wrapper.text()).toContain(ADMIN_USER_ROW.name)
    expect(wrapper.text()).not.toContain(ADMIN_USER_ROW.student_id)
    wrapper.unmount()
  })

  it("设置弹窗只有角色/状态，没有姓名或用户名输入", async () => {
    document.body.style.overflow = ""
    const wrapper = mount(UserEditDialog, {
      attachTo: document.body,
      props: { open: true, user: ADMIN_USER_ROW },
    })
    await nextTick()

    expect(document.querySelector("input[name='name']")).toBeNull()
    expect(document.querySelector("input[name='username']")).toBeNull()
    expect(document.querySelector("[data-testid='role-select']")).toBeTruthy()
    expect(document.querySelector("[data-testid='status-select']")).toBeTruthy()
    expect(document.body.textContent ?? "").toContain(ADMIN_USER_ROW.name)
    wrapper.unmount()
  })
})
