/**
 * W4-10：任务表单（新建校验 / 力扣禁选 / 粘贴 ≤20 行 / 成功创建）。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import TaskFormPage from "@/pages/tasks/TaskFormPage.vue"
import {
  ADMIN_CLASS,
  TASK_SESSION_USER_ID,
  USER_DETAIL,
  problemResponse,
  tasksPage,
} from "@/test/msw/handlers"
import { useAuthStore } from "@/shared/stores/auth"

const routerState = vi.hoisted(() => ({
  push: vi.fn(),
}))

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

const mountPage = () =>
  mount(TaskFormPage, {
    attachTo: document.body,
    global: {
      stubs: {
        "font-awesome-icon": true,
        AppButton: { template: '<button v-bind="$attrs"><slot /></button>' },
        RouterLink: { template: "<a><slot /></a>" },
      },
    },
  })

const seed = (role = "STUDENT"): void => {
  const auth = useAuthStore()
  auth.setSession({
    user: {
      id: TASK_SESSION_USER_ID,
      username: "dev_user",
      name: "开发用户",
      role: role as never,
      student_id: null,
      avatar_url: "",
    },
    csrf_token: "a".repeat(64),
    must_change_password: false,
  })
}

const fillTitle = async (wrapper: ReturnType<typeof mountPage>, value: string) => {
  await wrapper.find('[data-testid="task-title"]').setValue(value)
}

/** 助教只能布置本人选课班：班号取自 GET /api/users/{id} 的 elective_class */
const ELECTIVE_CLASS = {
  ...ADMIN_CLASS,
  id: "01930000-0000-7000-8000-000000000302",
  type: "ELECTIVE",
  name: "数据结构选课班",
  member_count: 1,
}

const classesResponse = (items: unknown[]) => ({
  items,
  self: "/api/classes?limit=100",
  first: "/api/classes?limit=100",
  prev: null,
  next: null,
  last: "/api/classes?limit=100",
})

const assistantDetail = (elective: { id: string; name: string } | null) => ({
  ...USER_DETAIL,
  id: TASK_SESSION_USER_ID,
  role: "ASSISTANT",
  admin_class: null,
  elective_class: elective,
})

describe("任务表单（W4-10）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    routerState.push.mockClear()
  })

  it("校验：标题为空/没有题项时就地拦截，不发 POST", async () => {
    seed()
    let posts = 0
    server.use(
      http.post("/api/tasks", () => {
        posts += 1
        return HttpResponse.json({ ...tasksPage().items?.[0], id: "new" }, { status: 201 })
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.find('[data-testid="task-title"]').exists()).toBe(true))
    await wrapper.find('[data-testid="task-save"]').trigger("click")
    await vi.waitFor(() => expect(wrapper.text()).toContain("请先修正表单中的校验问题再保存"))
    expect(wrapper.text()).toContain("任务标题不能为空")
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(posts).toBe(0)
    wrapper.unmount()
  })

  it("指定题平台：只提供 5 个白名单平台，力扣不在选项里", async () => {
    seed()
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.find('[data-testid="task-title"]').exists()).toBe(true))
    await wrapper.find('[data-testid="task-add-problem"]').trigger("click")
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="item-platform-0"]').exists()).toBe(true),
    )
    const options = wrapper
      .findAll('[data-testid="item-platform-0"] option')
      .map((option) => option.text())
    expect(options).toHaveLength(5)
    expect(options.join("|")).not.toContain("力扣")
    expect(options.join("|")).toContain("洛谷")
    wrapper.unmount()
  })

  it("粘贴解析：超过 20 行拦截且不发请求", async () => {
    seed()
    let resolves = 0
    server.use(
      http.post("/api/problems/resolve", () => {
        resolves += 1
        return HttpResponse.json({ items: [] })
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.find('[data-testid="task-title"]').exists()).toBe(true))
    const lines = Array.from(
      { length: 21 },
      (_, i) => "https://codeforces.com/problemset/problem/1/" + i,
    )
    await wrapper.find('[data-testid="paste-input"]').setValue(lines.join("\n"))
    await wrapper.find('[data-testid="paste-parse"]').trigger("click")
    await vi.waitFor(() => expect(wrapper.text()).toContain("一次最多解析 20 行"))
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(resolves).toBe(0)
    wrapper.unmount()
  })

  it("成功：默认给自己 + 计题数，POST 后跳转新任务详情", async () => {
    seed()
    let body: Record<string, unknown> | null = null
    server.use(
      http.post("/api/tasks", async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>
        return HttpResponse.json(
          { ...tasksPage().items?.[0], id: "01930000-0000-7000-8000-000000001299" },
          { status: 201, headers: { Location: "/api/tasks/01930000-0000-7000-8000-000000001299" } },
        )
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.find('[data-testid="task-title"]').exists()).toBe(true))
    await vi.waitFor(() => {
      const self = wrapper.find('[data-testid="target-self"]')
      expect(self.exists()).toBe(true)
      expect((self.element as HTMLInputElement).checked).toBe(true)
    })
    await fillTitle(wrapper, "第 13 周训练任务")
    await wrapper.find('[data-testid="task-add-count"]').trigger("click")
    await vi.waitFor(() => expect(wrapper.find('[data-testid="item-count-0"]').exists()).toBe(true))
    await wrapper.find('[data-testid="task-save"]').trigger("click")
    await vi.waitFor(() => expect(body).not.toBeNull())
    expect(body).toMatchObject({
      title: "第 13 周训练任务",
      targets: [{ type: "USER", target_id: TASK_SESSION_USER_ID }],
      items: [{ type: "COUNT", sort: 0, target_count: 10 }],
    })
    expect(typeof (body as Record<string, unknown>).start_at).toBe("string")
    expect(typeof (body as Record<string, unknown>).due_at).toBe("string")
    await vi.waitFor(() =>
      expect(routerState.push).toHaveBeenCalledWith("/tasks/01930000-0000-7000-8000-000000001299"),
    )
    wrapper.unmount()
  })

  it("助教：班级候选只留本人选课班，其余班级不再出现", async () => {
    seed("ASSISTANT")
    server.use(
      http.get("/api/users/:id", () =>
        HttpResponse.json(assistantDetail({ id: ELECTIVE_CLASS.id, name: ELECTIVE_CLASS.name })),
      ),
      http.get("/api/classes", () =>
        HttpResponse.json(classesResponse([ADMIN_CLASS, ELECTIVE_CLASS])),
      ),
    )
    const wrapper = mountPage()
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="target-class-' + ELECTIVE_CLASS.id + '"]').exists()).toBe(
        true,
      ),
    )
    expect(wrapper.find('[data-testid="target-class-' + ADMIN_CLASS.id + '"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="target-class-hint"]').text()).toContain("选课班")
    wrapper.unmount()
  })

  it("助教没有选课班：班级候选为空并给出提示，不回退成全量", async () => {
    seed("ASSISTANT")
    server.use(
      http.get("/api/users/:id", () => HttpResponse.json(assistantDetail(null))),
      http.get("/api/classes", () =>
        HttpResponse.json(classesResponse([ADMIN_CLASS, ELECTIVE_CLASS])),
      ),
    )
    const wrapper = mountPage()
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="target-class-hint"]').exists()).toBe(true),
    )
    expect(wrapper.find('[data-testid="target-class-hint"]').text()).toContain("选课班")
    expect(wrapper.find('[data-testid="target-class-' + ADMIN_CLASS.id + '"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="target-class-' + ELECTIVE_CLASS.id + '"]').exists()).toBe(
      false,
    )
    expect(wrapper.find('[data-testid="target-class-search"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it("保存仍以后端为准：后端 403 原样提示（前端过滤不是权限判据）", async () => {
    seed("ASSISTANT")
    server.use(
      http.get("/api/users/:id", () =>
        HttpResponse.json(assistantDetail({ id: ELECTIVE_CLASS.id, name: ELECTIVE_CLASS.name })),
      ),
      http.get("/api/classes", () =>
        HttpResponse.json(classesResponse([ADMIN_CLASS, ELECTIVE_CLASS])),
      ),
      http.post("/api/tasks", () =>
        problemResponse(403, "PERMISSION_DENIED", "助教只能给本人选课班布置任务。"),
      ),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.find('[data-testid="task-title"]').exists()).toBe(true))
    await fillTitle(wrapper, "助教任务")
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="target-class-' + ELECTIVE_CLASS.id + '"]').exists()).toBe(
        true,
      ),
    )
    await wrapper.find('[data-testid="target-class-' + ELECTIVE_CLASS.id + '"]').trigger("change")
    await wrapper.find('[data-testid="task-add-count"]').trigger("click")
    await wrapper.find('[data-testid="task-save"]').trigger("click")
    await vi.waitFor(() => expect(wrapper.text()).toContain("助教只能给本人选课班布置任务"))
    wrapper.unmount()
  })

  it("管理员回归：班级候选仍是全量，分组与搜索照旧可用", async () => {
    seed("ADMIN")
    server.use(
      http.get("/api/classes", () =>
        HttpResponse.json(classesResponse([ADMIN_CLASS, ELECTIVE_CLASS])),
      ),
    )
    const wrapper = mountPage()
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="target-class-' + ADMIN_CLASS.id + '"]').exists()).toBe(
        true,
      ),
    )
    expect(wrapper.find('[data-testid="target-class-' + ELECTIVE_CLASS.id + '"]').exists()).toBe(
      true,
    )
    expect(wrapper.find('[data-testid="target-class-group-ADMIN"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="target-class-group-ELECTIVE"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="target-class-hint"]').exists()).toBe(false)

    await wrapper.find('[data-testid="target-class-search"]').setValue("选课")
    expect(wrapper.find('[data-testid="target-class-' + ELECTIVE_CLASS.id + '"]').exists()).toBe(
      true,
    )
    expect(wrapper.find('[data-testid="target-class-' + ADMIN_CLASS.id + '"]').exists()).toBe(false)
    wrapper.unmount()
  })
})
