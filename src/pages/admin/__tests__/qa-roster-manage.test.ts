/**
 * 独立验证（t6）：名单管理的删除入口、二次确认与成功后刷新。
 *
 * 依据：《班级与名单》「单行删除」（删名单行、账号保留、只清班级归属；不存在/重复 404）
 * 与前端名单页口径（删除=高危：必须输入学号；403 整页无权限）。
 *
 * 断言只写用户可观察的结果：谁能看到删除入口、确认前会不会误删、点完打到哪个接口、
 * 成功后列表是否刷新。不断言布局/class/尺寸。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import AdminRosterPage from "@/pages/admin/users-roster/AdminUsersRosterPage.vue"
import { problemResponse, rosterImportsPage } from "@/test/msw/handlers"
import { useAuthStore } from "@/shared/stores/auth"
import { installAuthClientHooks } from "@/shared/stores/auth"

const routerState = vi.hoisted(() => ({
  replace: vi.fn(),
  push: vi.fn(),
  query: {} as Record<string, string>,
}))

vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>()
  return {
    ...actual,
    useRoute: () => ({ params: {}, query: routerState.query }),
    useRouter: () => ({
      push: routerState.push,
      replace: routerState.replace,
      currentRoute: { value: { name: "AdminRoster" } },
    }),
    RouterLink: { template: "<a><slot /></a>" },
  }
})

const CSRF_TOKEN = "a".repeat(64)

const seed = (role: "ADMIN" | "ASSISTANT" | "STUDENT"): void => {
  useAuthStore().setSession({
    user: {
      id: "01930000-0000-7000-8000-000000000001",
      username: "dev_user",
      name: "开发用户",
      role,
      student_id: null,
      avatar_url: "",
    },
    csrf_token: CSRF_TOKEN,
    must_change_password: false,
  })
  // 真 app 由 main.ts 注入；单测里手动接一次，写请求才会带双提交 token。
  installAuthClientHooks(vi.fn())
}

const mountPage = () =>
  mount(AdminRosterPage, {
    attachTo: document.body,
    global: {
      stubs: {
        "font-awesome-icon": true,
        // AppModal 用 Teleport 到 body：测试里就地渲染，方便在 wrapper 上查元素
        teleport: true,
      },
    },
  })

const classRow = (id: string, type: "ADMIN" | "ELECTIVE", name: string) => ({
  id,
  type,
  name,
  college: "",
  major: "",
  status: "ACTIVE",
  member_count: 0,
  created_at: "2026-12-01T00:00:00Z",
  updated_at: "2026-12-01T00:00:00Z",
})

const ADMIN_CLASS = classRow("c-admin-2202", "ADMIN", "2202 班")
const ELECTIVE_CLASS = classRow("c-elective-ds", "ELECTIVE", "数据结构选课班")

const classesResponse = (items: unknown[]) => ({
  items,
  self: "/api/classes?limit=100",
  first: "/api/classes?limit=100",
  prev: null,
  next: null,
  last: "/api/classes?limit=100",
})

const student = (studentId: string, name: string, claimed = false) => ({
  student_id: studentId,
  name,
  college: "信息管理学院",
  major: "计算机科学与技术",
  admin_class: { id: ADMIN_CLASS.id, name: ADMIN_CLASS.name },
  elective_class: null,
  claimed,
  account: claimed
    ? { id: "01930000-0000-7000-8000-0000000000a1", username: "s" + studentId }
    : null,
  created_at: "2026-12-01T00:00:00Z",
  updated_at: "2026-12-01T00:00:00Z",
})

const STUDENT_A = student("2205910001", "甲一", true)
const STUDENT_B = student("2205910002", "乙二")

const studentsResponse = (items: unknown[]) => ({
  items,
  self: "/api/roster-students?limit=20",
  first: "/api/roster-students?limit=20",
  prev: null,
  next: null,
  last: "/api/roster-students?limit=20",
})

/** 默认 happy path：导入日志空页 + 两个班 + 两行名单。 */
const serveRoster = (rows: unknown[] = [STUDENT_A, STUDENT_B]) => {
  server.use(
    http.get("/api/roster-imports", () => HttpResponse.json(rosterImportsPage([]))),
    http.get("/api/classes", () =>
      HttpResponse.json(classesResponse([ADMIN_CLASS, ELECTIVE_CLASS])),
    ),
    http.get("/api/roster-students", () => HttpResponse.json(studentsResponse(rows))),
  )
}

describe("名单管理（qa：删除入口 / 二次确认 / 刷新）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    routerState.query = { tab: "students" }
    routerState.replace.mockClear()
    routerState.push.mockClear()
  })

  it("无权限（403 PERMISSION_DENIED）：整页无权限，不出现任何删除/清空入口", async () => {
    seed("ASSISTANT")
    server.use(
      http.get("/api/roster-imports", () => HttpResponse.json(rosterImportsPage([]))),
      http.get("/api/classes", () => HttpResponse.json(classesResponse([ADMIN_CLASS]))),
      http.get("/api/roster-students", () =>
        problemResponse(403, "PERMISSION_DENIED", "当前账号不是管理员，无法管理名单。"),
      ),
    )
    const wrapper = mountPage()
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="no-permission"]').exists()).toBe(true),
    )

    expect(wrapper.find('[data-testid="roster-student-table"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="roster-clear-open"]').exists()).toBe(false)
    expect(wrapper.findAll('[data-testid^="roster-student-delete-"]')).toHaveLength(0)
    wrapper.unmount()
  })

  it("有权限：每行都有删除入口，且有一处批量清空入口", async () => {
    seed("ADMIN")
    serveRoster()
    const wrapper = mountPage()
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="roster-student-delete-2205910001"]').exists()).toBe(true),
    )

    expect(wrapper.findAll('[data-testid^="roster-student-delete-"]')).toHaveLength(2)
    expect(wrapper.find('[data-testid="roster-clear-open"]').exists()).toBe(true)
    // 账号列断的是「有没有认领」这一状态：已认领给账号名，未认领明确标记
    const claimed = wrapper.get('[data-testid="roster-student-claim-2205910001"]')
    expect(claimed.attributes("data-claimed")).toBe("true")
    expect(claimed.text()).toBe("s2205910001")

    const unclaimed = wrapper.get('[data-testid="roster-student-claim-2205910002"]')
    expect(unclaimed.attributes("data-claimed")).toBe("false")
    wrapper.unmount()
  })

  it("二次确认阻止误删：学号不一致不发请求；一致后调用 DELETE 并刷新列表", async () => {
    seed("ADMIN")
    const deletes: Array<{ method: string; path: string; csrf: string | null }> = []
    let gets = 0
    let deleted = false
    server.use(
      http.get("/api/roster-imports", () => HttpResponse.json(rosterImportsPage([]))),
      http.get("/api/classes", () =>
        HttpResponse.json(classesResponse([ADMIN_CLASS, ELECTIVE_CLASS])),
      ),
      http.get("/api/roster-students", () => {
        gets += 1
        return HttpResponse.json(studentsResponse(deleted ? [STUDENT_B] : [STUDENT_A, STUDENT_B]))
      }),
      http.delete("/api/roster-students/:studentId", ({ request, params }) => {
        deletes.push({
          method: request.method,
          path: new URL(request.url).pathname,
          csrf: request.headers.get("x-csrf-token"),
        })
        if (params.studentId !== STUDENT_A.student_id) {
          return problemResponse(404, "NOT_FOUND", "名单中未找到该学号。")
        }
        deleted = true
        return new HttpResponse(null, { status: 204 })
      }),
    )

    const wrapper = mountPage()
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="roster-student-delete-2205910001"]').exists()).toBe(true),
    )
    expect(gets).toBe(1)

    await wrapper.find('[data-testid="roster-student-delete-2205910001"]').trigger("click")
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="roster-delete-confirm-id"]').exists()).toBe(true),
    )
    // 确认框必须写清删除的是什么、账号会怎样（规则性文字）
    const dialog = wrapper.text()
    expect(dialog).toContain("无法恢复")
    expect(dialog).toContain("账号保留")

    const confirm = () => wrapper.get('[data-testid="roster-delete-confirm"]')
    expect(confirm().attributes("disabled")).toBeDefined()
    await confirm().trigger("click")
    expect(deletes).toHaveLength(0)

    // 输入错学号：按钮仍禁用，点也不发请求
    await wrapper.get('[data-testid="roster-delete-confirm-id"]').setValue("2205919999")
    expect(confirm().attributes("disabled")).toBeDefined()
    await confirm().trigger("click")
    expect(deletes).toHaveLength(0)
    expect(wrapper.text()).toContain("学号不一致")

    // 输入正确学号后才允许提交，且只调用一次 DELETE
    await wrapper.get('[data-testid="roster-delete-confirm-id"]').setValue(STUDENT_A.student_id)
    expect(confirm().attributes("disabled")).toBeUndefined()
    await confirm().trigger("click")

    await vi.waitFor(() => expect(deletes).toHaveLength(1))
    expect(deletes[0]).toEqual({
      method: "DELETE",
      path: "/api/roster-students/" + STUDENT_A.student_id,
      csrf: CSRF_TOKEN,
    })
    // 成功后刷新列表：再取一次名单，被删的那行连同删除入口一起消失
    await vi.waitFor(() => expect(gets).toBe(2))
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="roster-student-delete-2205910001"]').exists()).toBe(false),
    )
    expect(wrapper.find('[data-testid="roster-student-delete-2205910002"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="roster-delete-confirm-id"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it("取消关闭确认框：不发任何删除请求", async () => {
    seed("ADMIN")
    let deletes = 0
    server.use(
      http.get("/api/roster-imports", () => HttpResponse.json(rosterImportsPage([]))),
      http.get("/api/classes", () => HttpResponse.json(classesResponse([ADMIN_CLASS]))),
      http.get("/api/roster-students", () => HttpResponse.json(studentsResponse([STUDENT_A]))),
      http.delete("/api/roster-students/:studentId", () => {
        deletes += 1
        return new HttpResponse(null, { status: 204 })
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="roster-student-delete-2205910001"]').exists()).toBe(true),
    )
    await wrapper.find('[data-testid="roster-student-delete-2205910001"]').trigger("click")
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="roster-delete-confirm-id"]').exists()).toBe(true),
    )

    await wrapper.get('[data-testid="confirm-cancel"]').trigger("click")
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="roster-delete-confirm-id"]').exists()).toBe(false),
    )
    expect(deletes).toBe(0)
    wrapper.unmount()
  })
})
