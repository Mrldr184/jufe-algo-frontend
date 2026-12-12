/**
 * 独立验证（t6）：任务表单的「布置对象」——行政班/选课班分组 + 提交的 payload 与契约一致。
 *
 * 依据：components/task.yaml#TaskTargetInput 只有 type + target_id（additionalProperties:false），
 * 展示名 name 只属于读取投影（TaskTarget）；TaskCreateRequest 必填 title/start_at/due_at/targets/items。
 * 断言只写用户可观察的结果：分组里有哪些班、选中后提交到后端的 body 形状。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import TaskFormPage from "@/pages/tasks/TaskFormPage.vue"
import { TEAMS_PAGE } from "@/test/msw/handlers"
import { useAuthStore } from "@/shared/stores/auth"
import { installAuthClientHooks } from "@/shared/stores/auth"

const routerState = vi.hoisted(() => ({ push: vi.fn() }))

vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>()
  return {
    ...actual,
    useRoute: () => ({ params: {} }),
    useRouter: () => ({
      push: routerState.push,
      replace: vi.fn(),
      currentRoute: { value: { name: "TaskNew" } },
    }),
    RouterLink: { template: "<a><slot /></a>" },
  }
})

const CSRF_TOKEN = "a".repeat(64)

const seed = (role: "ADMIN" | "TEACHER"): void => {
  useAuthStore().setSession({
    user: {
      id: "01930000-0000-7000-8000-000000000001",
      username: "dev_admin",
      name: "管理员",
      role,
      student_id: null,
      avatar_url: "",
    },
    csrf_token: CSRF_TOKEN,
    must_change_password: false,
  })
  installAuthClientHooks(vi.fn())
}

const mountPage = () =>
  mount(TaskFormPage, {
    attachTo: document.body,
    global: { stubs: { "font-awesome-icon": true } },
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
const ADMIN_CLASS_2 = classRow("c-admin-2203", "ADMIN", "2203 班")
const ELECTIVE_CLASS = classRow("c-elective-ds", "ELECTIVE", "数据结构选课班")

const classesResponse = (items: unknown[]) => ({
  items,
  self: "/api/classes?limit=100",
  first: "/api/classes?limit=100",
  prev: null,
  next: null,
  last: "/api/classes?limit=100",
})

/** 后端两个班都有：行政班在前、选课班在后（段内沿用后端顺序）。 */
const serveTargets = () => {
  server.use(
    http.get("/api/classes", () =>
      HttpResponse.json(classesResponse([ADMIN_CLASS, ELECTIVE_CLASS, ADMIN_CLASS_2])),
    ),
    http.get("/api/teams", () => HttpResponse.json(TEAMS_PAGE)),
  )
}

describe("任务表单（qa：班级分组 + payload 契约）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    routerState.push.mockClear()
  })

  it("班级候选分成行政班 / 选课班两段，每段只放本类班级且顺序固定", async () => {
    seed("ADMIN")
    serveTargets()
    const wrapper = mountPage()
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="target-class-c-admin-2202"]').exists()).toBe(true),
    )

    const groups = wrapper.findAll('[data-testid^="target-class-group-"]')
    // 行政班在前、选课班在后；每个分组只放本类型的班（段内沿用后端顺序）
    expect(groups.map((group) => group.attributes("data-class-type"))).toEqual([
      "ADMIN",
      "ELECTIVE",
    ])

    const adminOptions = wrapper
      .get('[data-testid="target-class-group-ADMIN"]')
      .findAll('[data-testid^="target-class-"]')
      .map((option) => option.attributes("data-testid"))
    expect(adminOptions).toEqual([
      "target-class-" + ADMIN_CLASS.id,
      "target-class-" + ADMIN_CLASS_2.id,
    ])

    const electiveOptions = wrapper
      .get('[data-testid="target-class-group-ELECTIVE"]')
      .findAll('[data-testid^="target-class-"]')
      .map((option) => option.attributes("data-testid"))
    expect(electiveOptions).toEqual(["target-class-" + ELECTIVE_CLASS.id])
    // 班级名来自接口数据（不是前端硬编码）
    expect(wrapper.get('[data-testid="target-class-group-ADMIN"]').text()).toContain(
      ADMIN_CLASS.name,
    )
    wrapper.unmount()
  })

  it("选中两段各一个班后提交：targets 只带 type + target_id（不带展示名 name）", async () => {
    seed("ADMIN")
    serveTargets()
    let body: Record<string, unknown> | null = null
    let csrf: string | null = null
    let method = ""
    server.use(
      http.post("/api/tasks", async ({ request }) => {
        method = request.method
        csrf = request.headers.get("x-csrf-token")
        body = (await request.json()) as Record<string, unknown>
        return HttpResponse.json(
          {
            id: "01930000-0000-7000-8000-000000001299",
            title: "第 13 周训练任务",
            description: "",
            creator_id: "01930000-0000-7000-8000-000000000001",
            creator_role: "ADMIN",
            start_at: "2026-12-08T00:00:00Z",
            due_at: "2026-12-15T00:00:00Z",
            status: "ACTIVE",
            created_at: "2026-12-08T00:00:00Z",
            updated_at: "2026-12-08T00:00:00Z",
            archived_at: null,
            targets: [],
            items: [],
            item_count: 0,
            my_completed: null,
          },
          { status: 201, headers: { Location: "/api/tasks/01930000-0000-7000-8000-000000001299" } },
        )
      }),
    )

    const wrapper = mountPage()
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="target-class-c-admin-2202"]').exists()).toBe(true),
    )
    await wrapper.get('[data-testid="target-class-c-admin-2202"]').trigger("change")
    await wrapper.get('[data-testid="target-class-c-elective-ds"]').trigger("change")
    await vi.waitFor(() =>
      expect(wrapper.get('[data-testid="target-selected-count"]').attributes("data-count")).toBe(
        "2",
      ),
    )

    await wrapper.get('[data-testid="task-title"]').setValue("第 13 周训练任务")
    await wrapper.get('[data-testid="task-add-count"]').trigger("click")
    await vi.waitFor(() => expect(wrapper.find('[data-testid="item-count-0"]').exists()).toBe(true))
    await wrapper.get('[data-testid="task-save"]').trigger("click")

    await vi.waitFor(() => expect(body).not.toBeNull())
    expect(method).toBe("POST")
    expect(csrf).toBe(CSRF_TOKEN)

    const requestBody = body as unknown as Record<string, unknown>
    // 契约：TaskCreateRequest 只有这些成员（additionalProperties:false）
    expect(Object.keys(requestBody).sort()).toEqual([
      "description",
      "due_at",
      "items",
      "start_at",
      "targets",
      "title",
    ])
    expect(requestBody.title).toBe("第 13 周训练任务")

    const targets = requestBody.targets as Array<Record<string, unknown>>
    expect(targets).toEqual([
      { type: "CLASS", target_id: ADMIN_CLASS.id },
      { type: "CLASS", target_id: ELECTIVE_CLASS.id },
    ])
    for (const target of targets) {
      // 展示名只属于读取投影；提交时带上 name 会被后端当未知字段 400
      expect(Object.keys(target).sort()).toEqual(["target_id", "type"])
    }

    expect(requestBody.items).toEqual([{ type: "COUNT", sort: 0, target_count: 10 }])
    await vi.waitFor(() =>
      expect(routerState.push).toHaveBeenCalledWith("/tasks/01930000-0000-7000-8000-000000001299"),
    )
    wrapper.unmount()
  })

  it("一个对象都没选：就地拦截并不发 POST（至少 1 个布置对象）", async () => {
    seed("ADMIN")
    serveTargets()
    let posts = 0
    server.use(
      http.post("/api/tasks", () => {
        posts += 1
        return HttpResponse.json({ id: "x" }, { status: 201 })
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="target-class-c-admin-2202"]').exists()).toBe(true),
    )
    await wrapper.get('[data-testid="task-title"]').setValue("没有对象的任务")
    await wrapper.get('[data-testid="task-add-count"]').trigger("click")
    await wrapper.get('[data-testid="task-save"]').trigger("click")

    await vi.waitFor(() => expect(wrapper.text()).toContain("至少选择 1 个布置对象"))
    expect(posts).toBe(0)
    wrapper.unmount()
  })
})
