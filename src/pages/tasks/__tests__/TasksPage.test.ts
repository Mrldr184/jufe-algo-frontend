/**
 * 任务列表（筛选参数、空态、错误态、403、数据同步水位）。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import TasksPage from "@/pages/tasks/TasksPage.vue"
import {
  TASK_ACTIVE,
  TASK_ARCHIVED,
  TASK_SESSION_USER_ID,
  problemResponse,
  tasksPage,
} from "@/test/msw/handlers"
import { useAuthStore } from "@/shared/stores/auth"

vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>()
  return {
    ...actual,
    useRouter: () => ({
      push: vi.fn(),
      replace: vi.fn(),
      currentRoute: { value: { name: "Tasks" } },
    }),
    RouterLink: { template: "<a><slot /></a>" },
  }
})

const mountPage = () =>
  mount(TasksPage, {
    attachTo: document.body,
    global: {
      stubs: {
        "font-awesome-icon": true,
        AppButton: { template: '<button v-bind="$attrs"><slot /></button>' },
        RouterLink: { template: "<a><slot /></a>" },
      },
    },
  })

const seed = (role: "STUDENT" | "ASSISTANT" | "TEACHER" | "ADMIN" = "STUDENT"): void => {
  const auth = useAuthStore()
  auth.setSession({
    user: {
      id: TASK_SESSION_USER_ID,
      username: "dev_user",
      name: "开发用户",
      role,
      student_id: null,
      avatar_url: "",
    },
    csrf_token: "a".repeat(64),
    must_change_password: false,
  })
}

describe("任务列表（W4-10）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it("成功：进行中列表 + 数据同步至 + tabs 切换", async () => {
    seed()
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain(TASK_ACTIVE.title))
    expect(wrapper.find('[data-testid="task-sync-at"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="tab-active"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="tab-archived"]').exists()).toBe(true)

    await wrapper.find('[data-testid="tab-archived"]').trigger("click")
    await vi.waitFor(() => expect(wrapper.text()).toContain(TASK_ARCHIVED.title))
    wrapper.unmount()
  })

  it("学生：不渲染「新建任务」入口（路由守卫同样拦 403）", async () => {
    seed("STUDENT")
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain(TASK_ACTIVE.title))
    expect(wrapper.find('[data-testid="task-new"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it("助教 / 教师 / 管理员：保留「新建任务」入口（staff 能力不变）", async () => {
    for (const role of ["ASSISTANT", "TEACHER", "ADMIN"] as const) {
      setActivePinia(createPinia())
      seed(role)
      const wrapper = mountPage()
      await vi.waitFor(() => expect(wrapper.text()).toContain(TASK_ACTIVE.title))
      expect(wrapper.find('[data-testid="task-new"]').exists()).toBe(true)
      wrapper.unmount()
    }
  })

  it("筛选：个人 = target_type=USER & target_id=当前用户", async () => {
    seed()
    let lastUrl = ""
    server.use(
      http.get("/api/tasks", ({ request }) => {
        lastUrl = request.url
        return HttpResponse.json(tasksPage([TASK_ACTIVE]))
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain(TASK_ACTIVE.title))
    await wrapper.find('[data-testid="task-scope"]').setValue("personal")
    await vi.waitFor(() => expect(lastUrl).toContain("target_type=USER"))
    expect(lastUrl).toContain("target_id=" + TASK_SESSION_USER_ID)
    wrapper.unmount()
  })

  it("筛选：我创建的 = creator_id 当前用户", async () => {
    seed()
    let lastUrl = ""
    server.use(
      http.get("/api/tasks", ({ request }) => {
        lastUrl = request.url
        return HttpResponse.json(tasksPage([]))
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.find('[data-testid="task-scope"]').exists()).toBe(true))
    await wrapper.find('[data-testid="task-scope"]').setValue("created")
    await vi.waitFor(() => expect(lastUrl).toContain("creator_id=" + TASK_SESSION_USER_ID))
    wrapper.unmount()
  })

  it("空态：没有进行中任务", async () => {
    seed()
    server.use(http.get("/api/tasks", () => HttpResponse.json(tasksPage([]))))
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.find('[data-testid="empty-state"]').exists()).toBe(true))
    wrapper.unmount()
  })

  it("错误态：500 → 错误条 + 重试", async () => {
    seed()
    server.use(http.get("/api/tasks", () => problemResponse(500, "INTERNAL", "任务服务暂时不可用")))
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain("任务服务暂时不可用"))
    expect(wrapper.find('[data-testid="error-retry"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it("无权限：403 → NoPermission 五态", async () => {
    seed()
    server.use(http.get("/api/tasks", () => problemResponse(403, "FORBIDDEN", "没有权限。")))
    const wrapper = mountPage()
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="no-permission"]').exists()).toBe(true),
    )
    wrapper.unmount()
  })
})
