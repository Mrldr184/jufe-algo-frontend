/**
 * 独立验证（t6）：任务永久删除的入口权限与确认后调用的接口。
 *
 * 依据：private.yaml#deleteTask（DELETE /api/tasks/{id}?confirm_title=… → 204；重复删/不存在 404；
 * 权限复用 task.update_archive = 创建者本人或 ADMIN）与 01b spec §8 的四条确认内容。
 *
 * 断言只写用户可观察的结果：谁能看到删除入口、确认框是否阻止误删、点完打到哪个接口、
 * 成功后去哪里（404 视为已删，不报失败）。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import TaskDetailPage from "@/pages/tasks/TaskDetailPage.vue"
import { TASK_ACTIVE, TASK_SESSION_USER_ID, problemResponse } from "@/test/msw/handlers"
import { useAuthStore } from "@/shared/stores/auth"
import { installAuthClientHooks } from "@/shared/stores/auth"

const routerState = vi.hoisted(() => ({ push: vi.fn() }))
const routeState = vi.hoisted(() => ({ id: "" }))

vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>()
  return {
    ...actual,
    useRoute: () => ({ params: { id: routeState.id }, query: {} }),
    useRouter: () => ({
      push: routerState.push,
      replace: vi.fn(),
      currentRoute: { value: { name: "TaskDetail" } },
    }),
    RouterLink: { template: "<a><slot /></a>" },
  }
})

const CSRF_TOKEN = "a".repeat(64)

const seed = (role: "STUDENT" | "ADMIN" | "ASSISTANT"): void => {
  useAuthStore().setSession({
    user: {
      id: TASK_SESSION_USER_ID,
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
  mount(TaskDetailPage, {
    attachTo: document.body,
    global: {
      stubs: {
        "font-awesome-icon": true,
        // AppModal 用 Teleport 到 body：测试里就地渲染，方便在 wrapper 上查元素
        teleport: true,
      },
    },
  })

/** 让当前会话成为任务创建者（canDelete 的 Self 分支）。 */
const taskOwnedBySessionUser = () => ({ ...TASK_ACTIVE, creator_id: TASK_SESSION_USER_ID })

const openDeleteDialog = async (wrapper: ReturnType<typeof mountPage>): Promise<void> => {
  await vi.waitFor(() => expect(wrapper.find('[data-testid="task-delete"]').exists()).toBe(true))
  await wrapper.get('[data-testid="task-delete"]').trigger("click")
  await vi.waitFor(() =>
    expect(wrapper.find('[data-testid="task-delete-confirm-title"]').exists()).toBe(true),
  )
}

describe("任务永久删除（qa：权限可见性 + 正确接口）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    routeState.id = TASK_ACTIVE.id
    routerState.push.mockClear()
  })

  it("创建者看得到删除入口；同任务的非创建者学生看不到", async () => {
    // 创建者视角
    seed("STUDENT")
    server.use(http.get("/api/tasks/:id", () => HttpResponse.json(taskOwnedBySessionUser())))
    let wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.find('[data-testid="task-delete"]').exists()).toBe(true))
    wrapper.unmount()

    // 同任务的普通成员（TASK_ACTIVE.my_completed=false → 参与但不是创建者）
    seed("STUDENT")
    server.use(http.get("/api/tasks/:id", () => HttpResponse.json(TASK_ACTIVE)))
    wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain(TASK_ACTIVE.title))
    expect(wrapper.find('[data-testid="task-delete"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it("ADMIN 可删任意任务（复用 task.update_archive 的 Any）", async () => {
    seed("ADMIN")
    server.use(http.get("/api/tasks/:id", () => HttpResponse.json(TASK_ACTIVE)))
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.find('[data-testid="task-delete"]').exists()).toBe(true))
    wrapper.unmount()
  })

  it("确认框写清删的是什么且必须输入标题：一致后只调用一次 DELETE", async () => {
    seed("STUDENT")
    const deletes: Array<{
      method: string
      path: string
      confirmTitle: string | null
      csrf: string | null
    }> = []
    server.use(
      http.get("/api/tasks/:id", () => HttpResponse.json(taskOwnedBySessionUser())),
      http.delete("/api/tasks/:id", ({ request }) => {
        const url = new URL(request.url)
        deletes.push({
          method: request.method,
          path: url.pathname,
          confirmTitle: url.searchParams.get("confirm_title"),
          csrf: request.headers.get("x-csrf-token"),
        })
        return new HttpResponse(null, { status: 204 })
      }),
    )

    const wrapper = mountPage()
    await openDeleteDialog(wrapper)

    // 01b §8：标题原文 + 不可恢复原话 + 影响对象/数量
    const dialogText = wrapper.text()
    expect(dialogText).toContain(taskOwnedBySessionUser().title)
    expect(dialogText).toContain("无法恢复")
    expect(dialogText).toContain("没有回收站")
    expect(dialogText).toContain("对象 1 个")

    const confirm = () => wrapper.get('[data-testid="task-delete-confirm"]')
    expect(confirm().attributes("disabled")).toBeDefined()
    await confirm().trigger("click")
    expect(deletes).toHaveLength(0)

    // 标题不一致：按钮仍禁用、点也不发请求（阻止误删）
    await wrapper.get('[data-testid="task-delete-confirm-title"]').setValue("第 12 周训练")
    expect(confirm().attributes("disabled")).toBeDefined()
    await confirm().trigger("click")
    expect(deletes).toHaveLength(0)
    expect(wrapper.text()).toContain("标题不一致")

    // 标题一致（两侧空白按 trim 比对）：发出 DELETE，query 带 confirm_title
    await wrapper
      .get('[data-testid="task-delete-confirm-title"]')
      .setValue("  " + TASK_ACTIVE.title + "  ")
    expect(confirm().attributes("disabled")).toBeUndefined()
    await confirm().trigger("click")

    await vi.waitFor(() => expect(deletes).toHaveLength(1))
    expect(deletes[0]).toEqual({
      method: "DELETE",
      path: "/api/tasks/" + TASK_ACTIVE.id,
      confirmTitle: TASK_ACTIVE.title,
      csrf: CSRF_TOKEN,
    })
    await vi.waitFor(() => expect(routerState.push).toHaveBeenCalledWith("/tasks"))
    wrapper.unmount()
  })

  it("404（已被别处删掉）：按「已删」处理并回列表，不报删除失败", async () => {
    seed("STUDENT")
    server.use(
      http.get("/api/tasks/:id", () => HttpResponse.json(taskOwnedBySessionUser())),
      http.delete("/api/tasks/:id", () => problemResponse(404, "NOT_FOUND", "任务不存在。")),
    )
    const wrapper = mountPage()
    await openDeleteDialog(wrapper)
    await wrapper.get('[data-testid="task-delete-confirm-title"]').setValue(TASK_ACTIVE.title)
    await wrapper.get('[data-testid="task-delete-confirm"]').trigger("click")

    await vi.waitFor(() => expect(routerState.push).toHaveBeenCalledWith("/tasks"))
    wrapper.unmount()
  })

  it("取消关闭确认框：不发删除请求", async () => {
    seed("STUDENT")
    let deletes = 0
    server.use(
      http.get("/api/tasks/:id", () => HttpResponse.json(taskOwnedBySessionUser())),
      http.delete("/api/tasks/:id", () => {
        deletes += 1
        return new HttpResponse(null, { status: 204 })
      }),
    )
    const wrapper = mountPage()
    await openDeleteDialog(wrapper)

    const cancel = wrapper.findAll("button").find((button) => button.text() === "取消")
    expect(cancel).toBeTruthy()
    await cancel!.trigger("click")
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="task-delete-confirm-title"]').exists()).toBe(false),
    )
    expect(deletes).toBe(0)
    wrapper.unmount()
  })
})
