/**
 * 后台「用户与名单」：三页签按需懒加载、URL query 初始/外部切换、切回保留筛选且不重复请求。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { nextTick, reactive } from "vue"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import AdminUsersRosterPage from "@/pages/admin/users-roster/AdminUsersRosterPage.vue"
import { SESSION_PAYLOAD, rosterImportsPage, usersPage } from "@/test/msw/handlers"
import { useAuthStore } from "@/shared/stores/auth"

interface MockRoute {
  query: Record<string, unknown>
}

const routerMock = vi.hoisted(() => ({
  route: null as MockRoute | null,
  replace: vi.fn(),
  push: vi.fn(),
}))

vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>()
  return {
    ...actual,
    useRoute: () => routerMock.route,
    useRouter: () => ({ replace: routerMock.replace, push: routerMock.push }),
    RouterLink: { template: "<a><slot /></a>" },
  }
})

const mountPage = () =>
  mount(AdminUsersRosterPage, {
    attachTo: document.body,
    global: {
      stubs: {
        "font-awesome-icon": true,
        AppButton: {
          template: '<button v-bind="$attrs" @click="$emit(\'click\')"><slot /></button>',
        },
        RouterLink: { template: "<a><slot /></a>" },
        teleport: true,
      },
    },
  })

const seedAdmin = (): void => {
  useAuthStore().setSession({
    user: { ...SESSION_PAYLOAD.user, role: "ADMIN" },
    csrf_token: "a".repeat(64),
    must_change_password: false,
  })
}

const links = (path: string) => ({
  self: path,
  first: path,
  prev: null,
  next: null,
  last: path,
})

const ADMIN_CLASS = {
  id: "c-admin-2202",
  type: "ADMIN",
  name: "2202 班",
  college: "",
  major: "",
  status: "ACTIVE",
  member_count: 0,
  created_at: "2026-12-01T00:00:00Z",
  updated_at: "2026-12-01T00:00:00Z",
}

let hits: { users: number; imports: number; classes: number; students: number }
let importSearches: URLSearchParams[]
let userSearches: URLSearchParams[]

const serveApis = (): void => {
  server.use(
    http.get("/api/users", ({ request }) => {
      hits.users += 1
      userSearches.push(new URL(request.url).searchParams)
      return HttpResponse.json(usersPage(false))
    }),
    http.get("/api/roster-imports", ({ request }) => {
      hits.imports += 1
      importSearches.push(new URL(request.url).searchParams)
      return HttpResponse.json(rosterImportsPage([]))
    }),
    http.get("/api/classes", () => {
      hits.classes += 1
      return HttpResponse.json({ items: [ADMIN_CLASS], ...links("/api/classes?limit=100") })
    }),
    http.get("/api/roster-students", () => {
      hits.students += 1
      return HttpResponse.json({ items: [], ...links("/api/roster-students?limit=20") })
    }),
  )
}

describe("后台「用户与名单」：懒加载与路由 query", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    seedAdmin()
    hits = { users: 0, imports: 0, classes: 0, students: 0 }
    importSearches = []
    userSearches = []
    const route = reactive<MockRoute>({ query: {} })
    routerMock.route = route
    routerMock.replace.mockReset()
    routerMock.replace.mockImplementation(async (to: { query?: Record<string, unknown> }) => {
      if (to?.query) routerMock.route!.query = { ...to.query }
    })
    serveApis()
  })

  it("默认只加载用户管理；切到导入/学生名单才按需加载，切回不重复请求且保留用户筛选", async () => {
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain("s20230001"))
    expect(hits).toEqual({ users: 1, imports: 0, classes: 0, students: 0 })
    expect(wrapper.get('[data-testid="users-roster-tab-users"]').attributes("aria-selected")).toBe(
      "true",
    )

    await wrapper.get('[data-testid="filter-role-select"]').setValue("ADMIN")
    await vi.waitFor(() => expect(hits.users).toBe(2))
    expect(userSearches[1]?.get("role")).toBe("ADMIN")

    await wrapper.get('[data-testid="users-roster-tab-import"]').trigger("click")
    await vi.waitFor(() => expect(hits.imports).toBe(1))
    expect(hits).toEqual({ users: 2, imports: 1, classes: 0, students: 0 })
    expect(wrapper.get('[data-testid="users-roster-tab-import"]').attributes("aria-selected")).toBe(
      "true",
    )
    expect(
      (routerMock.replace.mock.calls.at(-1)?.[0] as { query?: Record<string, unknown> })?.query
        ?.tab,
    ).toBe("import")

    await wrapper.get('[data-testid="users-roster-tab-students"]').trigger("click")
    await vi.waitFor(() => expect(hits).toEqual({ users: 2, imports: 1, classes: 1, students: 1 }))
    expect(
      wrapper.get('[data-testid="users-roster-tab-students"]').attributes("aria-selected"),
    ).toBe("true")

    await wrapper.get('[data-testid="users-roster-tab-users"]').trigger("click")
    await nextTick()
    await vi.waitFor(() => expect(wrapper.text()).toContain("s20230001"))
    expect(hits).toEqual({ users: 2, imports: 1, classes: 1, students: 1 })
    expect(
      (wrapper.get('[data-testid="filter-role-select"]').element as HTMLSelectElement).value,
    ).toBe("ADMIN")
    wrapper.unmount()
  })

  it("直达 ?tab=students 只加载学生名单与班级；再切导入才请求日志", async () => {
    routerMock.route!.query = { tab: "students" }
    const wrapper = mountPage()
    await vi.waitFor(() => expect(hits).toEqual({ users: 0, imports: 0, classes: 1, students: 1 }))
    expect(
      wrapper.get('[data-testid="users-roster-tab-students"]').attributes("aria-selected"),
    ).toBe("true")

    await wrapper.get('[data-testid="users-roster-tab-import"]').trigger("click")
    await vi.waitFor(() => expect(hits).toEqual({ users: 0, imports: 1, classes: 1, students: 1 }))
    expect(importSearches[0]?.get("status")).toBeNull()
    wrapper.unmount()
  })

  it("直达 ?tab=import&status=FAILED：首屏只拉日志并保留失败筛选；非法 status 忽略", async () => {
    routerMock.route!.query = { tab: "import", status: "FAILED" }
    const first = mountPage()
    await vi.waitFor(() => expect(hits).toEqual({ users: 0, imports: 1, classes: 0, students: 0 }))
    expect(importSearches[0]?.get("status")).toBe("FAILED")
    expect(
      (first.get('[data-testid="roster-status-filter"]').element as HTMLSelectElement).value,
    ).toBe("FAILED")
    first.unmount()

    setActivePinia(createPinia())
    seedAdmin()
    hits = { users: 0, imports: 0, classes: 0, students: 0 }
    importSearches = []
    routerMock.route!.query = { tab: "import", status: "BOGUS" }
    const second = mountPage()
    await vi.waitFor(() => expect(hits).toEqual({ users: 0, imports: 1, classes: 0, students: 0 }))
    expect(importSearches[0]?.get("status")).toBeNull()
    second.unmount()
  })

  it("默认用户页携带 status 不提前请求日志，进入导入页签才生效", async () => {
    routerMock.route!.query = { status: "FAILED" }
    const wrapper = mountPage()
    await vi.waitFor(() => expect(hits).toEqual({ users: 1, imports: 0, classes: 0, students: 0 }))
    await wrapper.get('[data-testid="users-roster-tab-import"]').trigger("click")
    await vi.waitFor(() => expect(hits.imports).toBe(1))
    expect(importSearches[0]?.get("status")).toBe("FAILED")
    expect(hits).toEqual({ users: 1, imports: 1, classes: 0, students: 0 })
    wrapper.unmount()
  })

  it("外部改 query.tab（深链/前进后退）切换页签并按需加载", async () => {
    const wrapper = mountPage()
    await vi.waitFor(() => expect(hits.users).toBe(1))
    routerMock.route!.query = { tab: "import" }
    await nextTick()
    await vi.waitFor(() => expect(hits.imports).toBe(1))
    expect(wrapper.get('[data-testid="users-roster-tab-import"]').attributes("aria-selected")).toBe(
      "true",
    )

    routerMock.route!.query = { tab: "students" }
    await nextTick()
    await vi.waitFor(() => expect(hits).toEqual({ users: 1, imports: 1, classes: 1, students: 1 }))
    expect(
      wrapper.get('[data-testid="users-roster-tab-students"]').attributes("aria-selected"),
    ).toBe("true")
    wrapper.unmount()
  })
})
