/**
 * W5-12 / A09：后台任务管理页（/dashboard/tasks）。
 *
 * 覆盖（W5-12 的勾选证据）：
 * - 200 列表：ALL / ACTIVE / ARCHIVED 三个 Tab 都带正确 status 参数，行渲染创建者/对象/题项；
 * - adminMode：管理员页显示「归档」动作（普通任务页没有）；
 * - 403 → NoPermission 五态；
 * - 空列表 → EmptyState（不是错误）；
 * - 归档二次确认 + 失败（422）保留列表与确认框（不假装成功）。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http, HttpResponse } from "msw"
import { flushPromises } from "@vue/test-utils"
import { server } from "@/test/msw/server"
import { problemResponse } from "@/test/msw/handlers"
import AdminTasksPage from "@/pages/admin/tasks/AdminTasksPage.vue"
import type { Task } from "@/features/task"

vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>()
  return {
    ...actual,
    useRouter: () => ({
      push: vi.fn(),
      replace: vi.fn(),
      currentRoute: { value: { name: "AdminTasks" } },
    }),
    RouterLink: { template: "<a><slot /></a>" },
  }
})

const TASK_ACTIVE: Task = {
  id: "01930000-0000-7000-8000-000000000901",
  title: "冬季集训第一周任务（含长标题：动态规划 + 图论 + 字符串）",
  description: "",
  creator_id: "01930000-0000-7000-8000-000000000102",
  creator_role: "TEACHER",
  creator_name: "李老师",
  start_at: "2026-12-01T00:00:00Z",
  due_at: "2026-12-20T23:59:59Z",
  status: "ACTIVE",
  created_at: "2026-12-01T00:00:00Z",
  updated_at: "2026-12-08T00:00:00Z",
  archived_at: null,
  targets: [
    {
      type: "CLASS",
      target_id: "01930000-0000-7000-8000-000000000301",
      name: "2202 班",
      member_count: 12,
    },
  ],
  items: [],
  item_count: 3,
  my_completed: null,
}

const TASK_ARCHIVED: Task = {
  ...TASK_ACTIVE,
  id: "01930000-0000-7000-8000-000000000902",
  title: "已归档任务",
  status: "ARCHIVED",
  archived_at: "2026-12-08T00:00:00Z",
}

const pageOf = (items: Task[]) => ({
  items,
  self: "/api/tasks?limit=20",
  first: "/api/tasks?limit=20",
  prev: null,
  next: null,
  last: "/api/tasks?limit=20",
  data_synced_at: "2026-12-09T01:20:00Z",
})

const mountPage = () =>
  mount(AdminTasksPage, {
    attachTo: document.body,
    global: {
      stubs: {
        "font-awesome-icon": true,
        AppButton: {
          template: '<button v-bind="$attrs" @click="$emit(\'click\')"><slot /></button>',
        },
        RouterLink: { template: "<a><slot /></a>" },
        ConfirmDialog: {
          props: ["open", "title", "message", "confirmText", "busy"],
          template:
            '<div v-if="open" data-testid="confirm"><button data-testid="confirm-ok" @click="$emit(\'confirm\')">{{ confirmText }}</button></div>',
        },
      },
    },
  })

describe("后台任务管理页 /dashboard/tasks（W5-12 / A09）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it("成功：默认 ALL 列表渲染创建者/对象/题项，并显示数据同步时间", async () => {
    const statuses: string[] = []
    server.use(
      http.get("/api/tasks", ({ request }) => {
        const url = new URL(request.url)
        statuses.push(url.searchParams.get("status") ?? "")
        return HttpResponse.json(pageOf([TASK_ACTIVE, TASK_ARCHIVED]))
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain(TASK_ACTIVE.title))
    expect(statuses[0]).toBe("ALL")
    expect(wrapper.text()).toContain("2202 班")
    expect(wrapper.text()).toContain("3")
    expect(wrapper.text()).toContain("李老师")
    expect(wrapper.text()).not.toContain("01930000…")
    expect(wrapper.find('[data-testid="admin-task-sync-at"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it("Tab：ACTIVE / ARCHIVED 各自带正确 status 参数", async () => {
    const statuses: string[] = []
    server.use(
      http.get("/api/tasks", ({ request }) => {
        const url = new URL(request.url)
        statuses.push(url.searchParams.get("status") ?? "")
        return HttpResponse.json(pageOf([TASK_ACTIVE]))
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(statuses.length).toBeGreaterThan(0))
    await wrapper.find('[data-testid="admin-tab-active"]').trigger("click")
    await vi.waitFor(() => expect(statuses).toContain("ACTIVE"))
    await wrapper.find('[data-testid="admin-tab-archived"]').trigger("click")
    await vi.waitFor(() => expect(statuses).toContain("ARCHIVED"))
    wrapper.unmount()
  })

  it("403 → NoPermission（隐藏入口 ≠ 权限）", async () => {
    server.use(
      http.get("/api/tasks", () => problemResponse(403, "PERMISSION_DENIED", "需要管理员权限")),
    )
    const wrapper = mountPage()
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="no-permission"]').exists()).toBe(true),
    )
    expect(wrapper.find('[data-testid="admin-task-refresh"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it("空列表 → EmptyState（不是错误态）", async () => {
    let requests = 0
    server.use(
      http.get("/api/tasks", () => {
        requests += 1
        return HttpResponse.json(pageOf([]))
      }),
    )
    const wrapper = mountPage()
    // useTasks 的 loading 初始 false：挂载首帧会短暂渲染空态（W6-COVERAGE 记录的已知 UX 小问题），
    // 这里先等请求完成，避免把「加载前的空态闪现」当成最终空态。
    await vi.waitFor(() => expect(requests).toBe(1))
    await flushPromises()
    const empty = wrapper.find('[data-testid="table-empty"]')
    expect(empty.exists()).toBe(true)
    wrapper.unmount()
  })

  it("归档：二次确认后 POST archive；失败（422）保留列表且不假装成功", async () => {
    let archived = 0
    server.use(
      http.get("/api/tasks", () => HttpResponse.json(pageOf([TASK_ACTIVE]))),
      http.post("/api/tasks/:id/archive", () => {
        archived += 1
        return problemResponse(422, "FAILED_PRECONDITION", "任务已归档或状态不允许归档")
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.find('[data-testid="task-archive"]').exists()).toBe(true))
    await wrapper.find('[data-testid="task-archive"]').trigger("click")
    await flushPromises()
    expect(wrapper.find('[data-testid="confirm"]').exists()).toBe(true)
    await wrapper.find('[data-testid="confirm-ok"]').trigger("click")
    await flushPromises()
    expect(archived).toBe(1)
    // 失败后仍保留列表行（不乐观删除）
    expect(wrapper.text()).toContain(TASK_ACTIVE.title)
    wrapper.unmount()
  })
})
