/**
 * 我的资料页（成功/失败/校验 + must_change_password 提示）。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http } from "msw"
import { server } from "@/test/msw/server"
import ProfilePage from "@/pages/me/ProfilePage.vue"
import { USER_DETAIL, problemResponse, json, noContent } from "@/test/msw/handlers"
import { useAuthStore } from "@/shared/stores/auth"

const replace = vi.fn()
vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>()
  return {
    ...actual,
    useRouter: () => ({ push: vi.fn(), replace, currentRoute: { value: { name: "Profile" } } }),
    RouterLink: { template: "<a><slot /></a>" },
  }
})

const mountPage = () =>
  mount(ProfilePage, {
    global: {
      stubs: {
        RouterLink: { template: "<a><slot /></a>" },
        "font-awesome-icon": true,
        AppButton: { template: '<button v-bind="$attrs"><slot /></button>' },
      },
    },
  })

const seedUser = () => {
  const auth = useAuthStore()
  auth.setSession({
    user: {
      id: USER_DETAIL.id,
      username: USER_DETAIL.username,
      name: USER_DETAIL.name,
      role: "STUDENT",
      student_id: USER_DETAIL.student_id,
      avatar_url: "",
    },
    csrf_token: "a".repeat(64),
    must_change_password: false,
  })
  return auth
}

describe("我的资料页（W2-17）· P0 防锁死", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    replace.mockClear()
  })

  it("资料接口 403 FAILED_PRECONDITION 时：改密表单仍可见可用 + 资料区变引导态", async () => {
    seedUser()
    server.use(
      http.get("/api/users/:id", () =>
        problemResponse(403, "FAILED_PRECONDITION", "请先修改初始密码后再使用其它功能。"),
      ),
    )
    const wrapper = mountPage()

    // 改密表单必须存在（这是唯一出口，缺了就是永久锁死）
    await vi.waitFor(() => {
      expect(wrapper.find('[data-testid="change-password"]').exists()).toBe(true)
      expect(wrapper.find('input[name="current_password"]').exists()).toBe(true)
      expect(wrapper.find('input[name="new_password"]').exists()).toBe(true)
      expect(wrapper.find('input[name="confirm_password"]').exists()).toBe(true)
    })

    // 顶部给明确引导，且不渲染依赖资料的卡片（等 403 落地）
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="must-change-guide"]').exists()).toBe(true),
    )
    expect(wrapper.find('[data-testid="enrollment-admin"]').exists()).toBe(false)
    expect(wrapper.find('input[name="name"]').exists()).toBe(false)
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="loading-state"]').exists()).toBe(false),
    )
    wrapper.unmount()
  })

  it("资料加载中改密表单也可用（不依赖资料接口返回）", async () => {
    seedUser()
    server.use(http.get("/api/users/:id", () => json(USER_DETAIL)))
    const wrapper = mountPage()
    // 挂载瞬间资料请求还没落地：加载态下改密表单已经在（改密不依赖资料数据）
    expect(wrapper.find('[data-testid="loading-state"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="change-password"]').exists()).toBe(true)
    expect(wrapper.find('input[name="new_password"]').exists()).toBe(true)
    // 资料落地后加载态消失，改密表单仍在
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="loading-state"]').exists()).toBe(false),
    )
    expect(wrapper.find('input[name="new_password"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it("资料其它错误（如 500）不影响改密表单，仍走错误态 + 可重试", async () => {
    seedUser()
    server.use(http.get("/api/users/:id", () => problemResponse(500, "INTERNAL", "服务内部错误")))
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.find('[data-testid="error-state"]').exists()).toBe(true))
    expect(wrapper.find('input[name="new_password"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="error-retry"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it("改密成功后：登出并跳登录页（带 changed=1）", async () => {
    seedUser()
    server.use(
      http.get("/api/users/:id", () => json(USER_DETAIL)),
      http.patch("/api/auth/password", () => noContent()),
      http.delete("/api/auth/session", () => noContent()),
    )
    const wrapper = mountPage()
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="change-password"]').exists()).toBe(true),
    )
    await wrapper.find('input[name="current_password"]').setValue("old-password-123")
    await wrapper.find('input[name="new_password"]').setValue("new-password-456")
    await wrapper.find('input[name="confirm_password"]').setValue("new-password-456")
    await wrapper.find('[data-testid="change-password-form"]').trigger("submit")
    await vi.waitFor(() => expect(replace).toHaveBeenCalled())
    expect(replace.mock.calls[0]?.[0]).toMatchObject({ path: "/login", query: { changed: "1" } })
    wrapper.unmount()
  })
})

describe("我的资料页（W2-17）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    replace.mockClear()
  })

  it("成功：用户名可编辑、姓名只读、无邮箱；学籍班级空值暂无信息", async () => {
    seedUser()
    const wrapper = mountPage()
    await vi.waitFor(() =>
      expect(wrapper.get('[data-testid="enrollment-admin"]').text()).toBe(
        USER_DETAIL.admin_class!.name,
      ),
    )
    const usernameInput = wrapper.find('input[name="username"]')
    expect((usernameInput.element as HTMLInputElement).value).toBe(USER_DETAIL.username)
    expect(wrapper.text()).toContain(USER_DETAIL.name)
    expect(wrapper.find('input[name="name"]').exists()).toBe(false)
    expect(wrapper.find('input[name="email"]').exists()).toBe(false)
    const elective = wrapper.get('[data-testid="enrollment-elective"]')
    expect(elective.attributes("data-empty")).toBe("true")
    expect(elective.text().trim().length).toBeGreaterThan(0)
    expect(wrapper.get('[data-testid="enrollment-student-id"]').text()).toBe(USER_DETAIL.student_id)
    const status = wrapper.get('[data-testid="enrollment-status"]')
    expect(status.attributes("data-status")).toBe("ACTIVE")
    expect(status.text().trim().length).toBeGreaterThan(0)
    wrapper.unmount()
  })

  it("失败：资料加载 404 时渲染错误态并可重试", async () => {
    const auth = seedUser()
    auth.user = { ...auth.user!, id: "missing" }
    const missingDetail = "用户不存在。"
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.find('[data-testid="error-state"]').exists()).toBe(true))
    expect(wrapper.get('[data-testid="error-state"]').text()).toContain(missingDetail)
    wrapper.unmount()
  })

  it("校验：改密卡新密码过短就地拦截（不发请求）", async () => {
    seedUser()
    const wrapper = mountPage()
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="change-password"]').exists()).toBe(true),
    )
    await wrapper.get('[data-testid="password-current"]').setValue("old-password-123")
    await wrapper.get('[data-testid="password-new"]').setValue("short")
    await wrapper.get('[data-testid="password-confirm"]').setValue("short")
    await wrapper.find('[data-testid="change-password-form"]').trigger("submit")
    const passwordError = wrapper.get('[data-testid="password-new-error"]')
    expect(passwordError.text().trim().length).toBeGreaterThan(0)
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="loading-state"]').exists()).toBe(false),
    )
    wrapper.unmount()
  })

  it("must_change_password=true 时页面顶部提示先改密", async () => {
    const auth = seedUser()
    auth.mustChangePassword = true
    // 该态下资料区被隐藏（不渲染 LoadingState），"正在读取资料" 文字不再出现，
    // 所以用「请求已返回」的显式信号等待，避免卸载时还有 in-flight fetch。
    let fetched = false
    server.use(
      http.get("/api/users/:id", () => {
        fetched = true
        return json(USER_DETAIL)
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="must-change-guide"]').exists()).toBe(true),
    )
    await vi.waitFor(() => expect(fetched).toBe(true))
    await new Promise((resolve) => setTimeout(resolve, 10))
    expect(wrapper.find('input[name="new_password"]').exists()).toBe(true)
    wrapper.unmount()
  })
})
