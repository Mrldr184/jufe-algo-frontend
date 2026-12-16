/**
 * 任务详情同路由参数切换（/tasks/A → /tasks/B）：重新按新 id 请求、旧数据立即清空、
 * 晚到的旧响应不能覆盖当前任务。只断言可见数据语义，不锁 DOM 结构。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { nextTick } from "vue"
import { createPinia, setActivePinia } from "pinia"
import { createMemoryHistory, createRouter } from "vue-router"
import { delay, http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import TaskDetailPage from "@/pages/tasks/TaskDetailPage.vue"
import {
  TASK_ACTIVE,
  TASK_PROGRESS_ACTIVE,
  TASK_SESSION_USER_ID,
  problemResponse,
} from "@/test/msw/handlers"
import { useAuthStore } from "@/shared/stores/auth"

const TASK_A = {
  ...TASK_ACTIVE,
  id: "01930000-0000-7000-8000-000000001211",
  title: "任务 A：图论入门",
}
const TASK_B = {
  ...TASK_ACTIVE,
  id: "01930000-0000-7000-8000-000000001212",
  title: "任务 B：动态规划",
}

const buildRouter = async (path: string) => {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/tasks", component: { template: "<div />" } },
      { path: "/tasks/:id", component: { template: "<div />" } },
    ],
  })
  await router.push(path)
  await router.isReady()
  return router
}

const signIn = (): void => {
  useAuthStore().setSession({
    user: {
      id: TASK_SESSION_USER_ID,
      username: "dev_user",
      name: "开发用户",
      role: "STUDENT",
      student_id: null,
      avatar_url: "",
    },
    csrf_token: "a".repeat(64),
    must_change_password: false,
  })
}

const mountPage = (router: Awaited<ReturnType<typeof buildRouter>>) =>
  mount(TaskDetailPage, {
    attachTo: document.body,
    global: {
      plugins: [router],
      stubs: {
        "font-awesome-icon": true,
        AppButton: { template: '<button v-bind="$attrs"><slot /></button>' },
      },
    },
  })

const serveTasks = (options: { aDelay?: number; bDelay?: number } = {}): string[] => {
  const seen: string[] = []
  server.use(
    http.get("/api/tasks/:id", async ({ params }) => {
      const id = String(params.id)
      seen.push(id)
      if (id === TASK_A.id) {
        if (options.aDelay) await delay(options.aDelay)
        return HttpResponse.json(TASK_A)
      }
      if (id === TASK_B.id) {
        if (options.bDelay) await delay(options.bDelay)
        return HttpResponse.json(TASK_B)
      }
      return problemResponse(404, "NOT_FOUND", "任务不存在。")
    }),
    http.get("/api/tasks/:id/progress", ({ params }) =>
      HttpResponse.json({ ...TASK_PROGRESS_ACTIVE, task_id: String(params.id) }),
    ),
  )
  return seen
}

describe("任务详情：同路由参数切换", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    signIn()
  })

  it("A→B：切换瞬间旧任务立即消失，重新请求 B 并只显示 B", async () => {
    const seen = serveTasks({ bDelay: 60 })
    const router = await buildRouter("/tasks/" + TASK_A.id)
    const wrapper = mountPage(router)
    await vi.waitFor(() => expect(wrapper.text()).toContain(TASK_A.title))
    expect(wrapper.text()).not.toContain(TASK_B.title)

    await router.push("/tasks/" + TASK_B.id)
    await nextTick()
    expect(wrapper.text()).not.toContain(TASK_A.title)

    await vi.waitFor(() => expect(wrapper.text()).toContain(TASK_B.title))
    expect(wrapper.text()).not.toContain(TASK_A.title)
    await new Promise((resolve) => setTimeout(resolve, 120))
    expect(wrapper.text()).toContain(TASK_B.title)
    expect(wrapper.text()).not.toContain(TASK_A.title)
    expect(seen).toEqual([TASK_A.id, TASK_B.id])
    wrapper.unmount()
  })

  it("A 先发后回：B 已显示后，晚到的 A 响应被丢弃", async () => {
    const seen = serveTasks({ aDelay: 140, bDelay: 10 })
    const router = await buildRouter("/tasks/" + TASK_A.id)
    const wrapper = mountPage(router)
    await vi.waitFor(() => expect(seen).toContain(TASK_A.id))

    await router.push("/tasks/" + TASK_B.id)
    await vi.waitFor(() => expect(wrapper.text()).toContain(TASK_B.title))
    expect(wrapper.text()).not.toContain(TASK_A.title)

    await new Promise((resolve) => setTimeout(resolve, 200))
    expect(wrapper.text()).toContain(TASK_B.title)
    expect(wrapper.text()).not.toContain(TASK_A.title)
    expect(seen).toEqual([TASK_A.id, TASK_B.id])
    wrapper.unmount()
  })

  it("切到不存在的任务：显示 404 空态，不保留上一任务", async () => {
    serveTasks()
    const router = await buildRouter("/tasks/" + TASK_A.id)
    const wrapper = mountPage(router)
    await vi.waitFor(() => expect(wrapper.text()).toContain(TASK_A.title))

    await router.push("/tasks/missing")
    await vi.waitFor(() => expect(wrapper.find('[data-testid="empty-state"]').exists()).toBe(true))
    expect(wrapper.text()).not.toContain(TASK_A.title)
    wrapper.unmount()
  })
})
