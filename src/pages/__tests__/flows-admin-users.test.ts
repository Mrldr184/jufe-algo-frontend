/**
 * 页面级 MSW 流程：后台用户改角色/状态、教师禁用→启用（PATCH 后列表刷新）。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http } from "msw"
import { server } from "@/test/msw/server"
import AdminUsersPage from "@/pages/admin/users-roster/AdminUsersRosterPage.vue"
import AdminTeachersPage from "@/pages/admin/teachers/AdminTeachersPage.vue"
import { ADMIN_USER_ROW, SESSION_PAYLOAD, usersPage, json } from "@/test/msw/handlers"
import { useAuthStore } from "@/shared/stores/auth"

vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>()
  return {
    ...actual,
    RouterLink: { props: ["to"], template: '<a :href="String(to)"><slot /></a>' },
    useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
    useRoute: () => ({ query: {} }),
  }
})

const mountPage = (component: unknown) =>
  mount(component as never, {
    attachTo: document.body,
    global: {
      stubs: {
        "font-awesome-icon": true,
        AppButton: { template: '<button v-bind="$attrs"><slot /></button>' },
        RouterLink: { props: ["to"], template: '<a :href="String(to)"><slot /></a>' },
      },
    },
  })

const seedAdmin = (): void => {
  const auth = useAuthStore()
  auth.setSession({
    user: { ...SESSION_PAYLOAD.user, role: "ADMIN" },
    csrf_token: "a".repeat(64),
    must_change_password: false,
  })
}

const pick = async (testid: string, value: string): Promise<void> => {
  const select = document.querySelector("[data-testid='" + testid + "']") as HTMLSelectElement
  expect(select).toBeTruthy()
  select.value = value
  select.dispatchEvent(new Event("change"))
  await new Promise((resolve) => setTimeout(resolve, 0))
}

const click = (testid: string): void => {
  const element = document.querySelector("[data-testid='" + testid + "']") as HTMLElement
  expect(element).toBeTruthy()
  element.dispatchEvent(new MouseEvent("click", { bubbles: true }))
}

describe("后台用户改状态（页面级 MSW，W6-06）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    document.body.style.overflow = ""
  })

  it("把学生改为助教并禁用：PATCH 只带 role/status，刷新后表格显示新角色与状态", async () => {
    seedAdmin()
    let role = "STUDENT"
    let status = "ACTIVE"
    let body: Record<string, unknown> | null = null
    const page = () => ({
      ...usersPage(false),
      items: [{ ...ADMIN_USER_ROW, role, status }],
    })
    server.use(
      http.get("/api/users", () => json(page())),
      http.patch("/api/users/:id", async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>
        role = String(body.role ?? role)
        status = String(body.status ?? status)
        return json({ ...ADMIN_USER_ROW, role, status })
      }),
    )
    const wrapper = mountPage(AdminUsersPage)
    await vi.waitFor(() => expect(wrapper.text()).toContain("s20230001"))

    await wrapper.find("[data-testid='edit-user']").trigger("click")
    await vi.waitFor(() => expect(document.querySelector("[data-testid='save-user']")).toBeTruthy())
    await pick("role-select", "ASSISTANT")
    await pick("status-select", "DISABLED")
    click("save-user")

    await vi.waitFor(() => expect(body).toEqual({ role: "ASSISTANT", status: "DISABLED" }))
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="user-role"]').attributes("data-role")).toBe("ASSISTANT"),
    )
    expect(wrapper.find('[data-testid="user-status"]').attributes("data-status")).toBe("DISABLED")
    wrapper.unmount()
  })
})

describe("教师禁用/启用（页面级 MSW，W6-06）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    document.body.style.overflow = ""
  })

  it("禁用后再启用：两次 PATCH 都固定 role=TEACHER，列表状态随之切换", async () => {
    seedAdmin()
    let status = "ACTIVE"
    const bodies: Record<string, unknown>[] = []
    const queries: string[] = []
    const row = () => ({
      ...ADMIN_USER_ROW,
      username: "t20230001",
      name: "李老师",
      role: "TEACHER",
      status,
    })
    server.use(
      http.get("/api/users", ({ request }) => {
        queries.push(new URL(request.url).search)
        return json({ ...usersPage(false), items: [row()] })
      }),
      http.patch("/api/users/:id", async ({ request }) => {
        const body = (await request.json()) as Record<string, unknown>
        bodies.push(body)
        status = String(body.status ?? status)
        return json(row())
      }),
    )
    const wrapper = mountPage(AdminTeachersPage)
    await vi.waitFor(() => expect(wrapper.text()).toContain("t20230001"))
    expect(queries[0]).toContain("role=TEACHER")

    await wrapper.find("[data-testid='edit-user']").trigger("click")
    await vi.waitFor(() => expect(document.querySelector("[data-testid='save-user']")).toBeTruthy())
    await pick("status-select", "DISABLED")
    click("save-user")
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="user-status"]').attributes("data-status")).toBe(
        "DISABLED",
      ),
    )
    // 等弹窗离场动画结束（避免第二次打开时抓到正在移除的旧节点）
    await vi.waitFor(() => expect(document.querySelector("[data-testid='save-user']")).toBeNull())

    await wrapper.find("[data-testid='edit-user']").trigger("click")
    await vi.waitFor(() => {
      const select = document.querySelector("[data-testid='status-select']") as HTMLSelectElement
      expect(select?.value).toBe("DISABLED")
    })
    await pick("status-select", "ACTIVE")
    click("save-user")
    await vi.waitFor(() => expect(bodies).toHaveLength(2))
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="user-status"]').attributes("data-status")).toBe("ACTIVE"),
    )

    expect(bodies).toEqual([
      { role: "TEACHER", status: "DISABLED" },
      { role: "TEACHER", status: "ACTIVE" },
    ])
    wrapper.unmount()
  })
})
