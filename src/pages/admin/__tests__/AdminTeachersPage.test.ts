/**
 * 教师账号页（固定 role=TEACHER / 禁用启用走 PATCH / 403 无权限态）。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import AdminTeachersPage from "@/pages/admin/teachers/AdminTeachersPage.vue"
import { ADMIN_USER_ROW, problemResponse, usersPage } from "@/test/msw/handlers"

vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>()
  return {
    ...actual,
    useRouter: () => ({
      push: vi.fn(),
      replace: vi.fn(),
      currentRoute: { value: { name: "AdminTeachers" } },
    }),
    RouterLink: { template: "<a><slot /></a>" },
  }
})

const mountPage = () =>
  mount(AdminTeachersPage, {
    attachTo: document.body,
    global: {
      stubs: {
        "font-awesome-icon": true,
        AppButton: { template: '<button v-bind="$attrs"><slot /></button>' },
        RouterLink: { template: "<a><slot /></a>" },
      },
    },
  })

const TEACHER_ROW = { ...ADMIN_USER_ROW, username: "t20230001", name: "李老师", role: "TEACHER" }

describe("教师账号页（W2-18）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it("成功：固定 role=TEACHER 查询并渲染教师行", async () => {
    const queries: string[] = []
    server.use(
      http.get("/api/users", ({ request }) => {
        queries.push(new URL(request.url).search)
        return HttpResponse.json(usersPage(false))
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(queries.length).toBeGreaterThan(0))
    expect(queries[0]).toContain("role=TEACHER")
    wrapper.unmount()
  })

  it("成功：设置弹窗保存时 PATCH 只带 role/status，不带 student_id", async () => {
    let patchBody: Record<string, unknown> | null = null
    server.use(
      http.get("/api/users", () => HttpResponse.json(usersPage(false))),
      http.patch("/api/users/:id", async ({ request }) => {
        patchBody = (await request.json()) as Record<string, unknown>
        return HttpResponse.json(TEACHER_ROW)
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain("s20230001"))
    await wrapper.find('[data-testid="edit-user"]').trigger("click")
    await vi.waitFor(() => expect(document.querySelector('[data-testid="save-user"]')).toBeTruthy())
    ;(document.querySelector('[data-testid="save-user"]') as HTMLButtonElement).click()
    await vi.waitFor(() => expect(patchBody).not.toBeNull())
    expect(Object.keys(patchBody ?? {}).sort()).toEqual(["role", "status"])
    wrapper.unmount()
  })

  it("失败：403 时按无权限五态呈现", async () => {
    server.use(
      http.get("/api/users", () => problemResponse(403, "FORBIDDEN", "只有管理员可以查看。")),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain("只有管理员可以查看"))
    expect(wrapper.find('[data-testid="error-retry"]').exists()).toBe(true)
    wrapper.unmount()
  })
})
