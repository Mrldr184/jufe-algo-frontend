/**
 * W2-18：用户管理页（成功 / 失败 403 → 无权限五态 / 重置密码一次性展示 / 权限隐藏）。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import AdminUsersPage from "@/pages/admin/users-roster/AdminUsersRosterPage.vue"
import { ADMIN_USER_ROW, SESSION_PAYLOAD, problemResponse, usersPage } from "@/test/msw/handlers"
import { useAuthStore } from "@/shared/stores/auth"

const replace = vi.fn()
vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>()
  return {
    ...actual,
    useRouter: () => ({ push: vi.fn(), replace, currentRoute: { value: { name: "AdminUsers" } } }),
    useRoute: () => ({ query: {} }),
    RouterLink: { template: "<a><slot /></a>" },
  }
})

const mountPage = () =>
  mount(AdminUsersPage, {
    attachTo: document.body,
    global: {
      stubs: {
        RouterLink: { template: "<a><slot /></a>" },
        "font-awesome-icon": true,
        AppButton: { template: '<button v-bind="$attrs"><slot /></button>' },
        ConfirmDialog: {
          props: ["open", "title", "message", "confirmText", "danger", "busy"],
          emits: ["confirm", "cancel"],
          template:
            '<div v-if="open" data-testid="delete-confirm"><span data-testid="delete-message">{{ message }}</span><button data-testid="confirm-ok" @click="$emit(\'confirm\')">确认</button></div>',
        },
      },
    },
  })

const seed = (role: "ADMIN" | "TEACHER" = "ADMIN") => {
  const auth = useAuthStore()
  auth.setSession({
    user: { ...SESSION_PAYLOAD.user, role },
    csrf_token: "a".repeat(64),
    must_change_password: false,
  })
  return auth
}

const flush = async () => {
  for (let i = 0; i < 4; i++) await Promise.resolve()
  await new Promise((resolve) => setTimeout(resolve, 0))
}

describe("后台用户管理页（W2-18）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    replace.mockClear()
  })

  it("成功：渲染用户行，且不展示学号/邮箱列（《权限与可见性》）", async () => {
    seed()
    server.use(http.get("/api/users", () => HttpResponse.json(usersPage(false))))
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain("s20230001"))
    expect(wrapper.text()).toContain("张三")
    expect(wrapper.text()).not.toContain("邮箱")
    expect(wrapper.text()).not.toContain("2202506853")
    wrapper.unmount()
  })

  it("失败 403：按「无权限」五态呈现（不静默回首页）", async () => {
    seed("TEACHER")
    server.use(
      http.get("/api/users", () =>
        problemResponse(403, "FORBIDDEN", "只有管理员可以查看用户列表。"),
      ),
    )
    const wrapper = mountPage()
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="no-permission"]').exists()).toBe(true),
    )
    expect(replace).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it("重置密码：临时密码只在弹窗展示，关闭后清除", async () => {
    seed()
    server.use(
      http.get("/api/users", () => HttpResponse.json(usersPage(false))),
      http.post(
        "/api/users/:id/password-resets",
        () =>
          // 测试替身，不是真实密码
          HttpResponse.json({ temporary_password: "changeme" }), // gitleaks:allow
      ),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain("s20230001"))

    const resetButtons = wrapper.findAll('[data-testid="reset-password"]')
    expect(resetButtons.length).toBeGreaterThan(0)
    await resetButtons[0]!.trigger("click")

    await vi.waitFor(() => {
      expect(document.body.textContent ?? "").toContain("changeme")
    })
    expect(document.querySelector('[data-testid="temp-password"]')).toBeTruthy()

    const closeButton = Array.from(document.querySelectorAll("button")).find(
      (button) => button.textContent?.trim() === "我已保存",
    )
    expect(closeButton).toBeTruthy()
    closeButton?.dispatchEvent(new MouseEvent("click", { bubbles: true }))
    await flush()
    expect(document.body.textContent ?? "").not.toContain("changeme")
    wrapper.unmount()
  })

  it("校验：筛选条件变化时带 role/status 参数请求（换筛选回到第一页）", async () => {
    seed()
    const seen: string[] = []
    server.use(
      http.get("/api/users", ({ request }) => {
        seen.push(new URL(request.url).search)
        return HttpResponse.json(usersPage(false))
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(seen.length).toBeGreaterThan(0))

    await wrapper.find('[data-testid="filter-role-select"]').setValue("ADMIN")
    await flush()
    expect(seen.some((search) => search.includes("role=ADMIN"))).toBe(true)

    await wrapper.find('[data-testid="filter-status-select"]').setValue("DISABLED")
    await flush()
    expect(seen.some((search) => search.includes("status=DISABLED"))).toBe(true)
    wrapper.unmount()
  })

  it("后台入口只对管理员显示（隐藏 ≠ 权限）", async () => {
    // 用真实 App 侧栏没挂载，这里直接验证页面级权限：teacher 打开被 403 五态拦
    const auth = seed("TEACHER")
    expect(auth.isAdmin).toBe(false)
    server.use(http.get("/api/users", () => problemResponse(403, "FORBIDDEN", "无权限。")))
    const wrapper = mountPage()
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="no-permission"]').exists()).toBe(true),
    )
    wrapper.unmount()
  })

  it("删除入口只对 ADMIN 显示：教师看到同一列表但没有删除按钮", async () => {
    seed("TEACHER")
    server.use(http.get("/api/users", () => HttpResponse.json(usersPage(false))))
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain("s20230001"))
    expect(wrapper.find("[data-testid='delete-user']").exists()).toBe(false)
    wrapper.unmount()
  })

  it("删除用户：二次确认写明不可逆，204 后刷新列表并提示成功", async () => {
    seed()
    const dispatched = vi.spyOn(window, "dispatchEvent")
    const deleted: string[] = []
    let listCalls = 0
    server.use(
      http.get("/api/users", () => {
        listCalls += 1
        return HttpResponse.json(usersPage(false))
      }),
      http.delete("/api/users/:id", ({ request }) => {
        deleted.push(new URL(request.url).pathname)
        return new HttpResponse(null, { status: 204 })
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain("s20230001"))

    await wrapper.find("[data-testid='delete-user']").trigger("click")
    await vi.waitFor(() =>
      expect(wrapper.find("[data-testid='delete-confirm']").exists()).toBe(true),
    )
    const message = wrapper.find("[data-testid='delete-message']").text()
    expect(message).toContain("张三")

    await wrapper.find("[data-testid='confirm-ok']").trigger("click")
    await vi.waitFor(() => expect(deleted).toEqual(["/api/users/" + ADMIN_USER_ROW.id]))
    await vi.waitFor(() => expect(listCalls).toBe(2))
    await vi.waitFor(() =>
      expect(wrapper.find("[data-testid='delete-confirm']").exists()).toBe(false),
    )
    const toasts = dispatched.mock.calls.map(
      ([event]) => (event as CustomEvent<{ message?: string }>).detail?.message ?? "",
    )
    expect(toasts).toContain("已删除用户")
    wrapper.unmount()
  })

  it("删除失败 403：Dialog 保留并用 problem.detail 提示（不刷新、不误伤整页）", async () => {
    seed()
    const dispatched = vi.spyOn(window, "dispatchEvent")
    server.use(
      http.get("/api/users", () => HttpResponse.json(usersPage(false))),
      http.delete("/api/users/:id", () =>
        problemResponse(403, "FORBIDDEN", "不能删除自己或其他管理员账号。"),
      ),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain("s20230001"))

    await wrapper.find("[data-testid='delete-user']").trigger("click")
    await vi.waitFor(() =>
      expect(wrapper.find("[data-testid='delete-confirm']").exists()).toBe(true),
    )
    await wrapper.find("[data-testid='confirm-ok']").trigger("click")

    await vi.waitFor(() => {
      const toasts = dispatched.mock.calls.map(
        ([event]) => (event as CustomEvent<{ message?: string }>).detail?.message ?? "",
      )
      expect(toasts).toContain("不能删除自己或其他管理员账号。")
    })
    expect(wrapper.find("[data-testid='delete-confirm']").exists()).toBe(true)
    expect(wrapper.text()).toContain("s20230001")
    wrapper.unmount()
  })

  it("删除 404：提示账号不存在并刷新列表去掉陈旧行", async () => {
    seed()
    const dispatched = vi.spyOn(window, "dispatchEvent")
    let listCalls = 0
    server.use(
      http.get("/api/users", () => {
        listCalls += 1
        return HttpResponse.json(usersPage(false))
      }),
      http.delete("/api/users/:id", () =>
        problemResponse(404, "NOT_FOUND", "用户不存在或已被删除。"),
      ),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain("s20230001"))

    await wrapper.find("[data-testid='delete-user']").trigger("click")
    await vi.waitFor(() =>
      expect(wrapper.find("[data-testid='delete-confirm']").exists()).toBe(true),
    )
    await wrapper.find("[data-testid='confirm-ok']").trigger("click")

    await vi.waitFor(() => {
      const toasts = dispatched.mock.calls.map(
        ([event]) => (event as CustomEvent<{ message?: string }>).detail?.message ?? "",
      )
      expect(toasts).toContain("用户不存在或已被删除。")
    })
    await vi.waitFor(() => expect(listCalls).toBe(2))
    wrapper.unmount()
  })
})
