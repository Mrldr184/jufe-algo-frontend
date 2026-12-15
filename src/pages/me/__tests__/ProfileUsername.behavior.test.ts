/**
 * 我的资料页 · 用户名保存（独立验证，页面级 MSW）。
 *
 * 期望来自 《代码怎么组织》 与 private.yaml patchUser：
 * - PATCH 只带 username；保存成功后页面与 auth store 同步新用户名；
 * - 409/422 时保留输入、不动 store；
 * - 姓名只读、页面无邮箱；班级空值显示「暂无信息」；本人能看到学号。
 * 只锁请求、状态与数据，不锁 DOM 结构 / 样式 / 说明文案。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import ProfilePage from "@/pages/me/ProfilePage.vue"
import { USER_DETAIL, problemResponse } from "@/test/msw/handlers"
import { useAuthStore } from "@/shared/stores/auth"

vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>()
  return {
    ...actual,
    useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
    RouterLink: { template: "<a><slot /></a>" },
  }
})

const mountPage = () =>
  mount(ProfilePage, {
    global: {
      stubs: {
        "font-awesome-icon": true,
        RouterLink: { template: "<a><slot /></a>" },
        AppButton: { template: '<button v-bind="$attrs"><slot /></button>' },
      },
    },
  })

const seedSelf = (): ReturnType<typeof useAuthStore> => {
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

const waitForProfile = async (wrapper: ReturnType<typeof mountPage>): Promise<void> => {
  await vi.waitFor(() => expect(wrapper.find("input[name='username']").exists()).toBe(true))
}

describe("我的资料页 · 用户名保存", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it("保存成功：PATCH 只带 username，页面与 auth store 同步新用户名", async () => {
    const auth = seedSelf()
    let body: Record<string, unknown> | null = null
    const toasts: string[] = []
    const onToast = (event: Event): void => {
      const detail = (event as CustomEvent<{ message: string }>).detail
      if (detail?.message) toasts.push(detail.message)
    }
    window.addEventListener("show-toast", onToast)
    server.use(
      http.get("/api/users/:id", () => HttpResponse.json(USER_DETAIL)),
      http.patch("/api/users/:id", async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>
        return HttpResponse.json({ ...USER_DETAIL, username: "new_name" })
      }),
    )
    const wrapper = mountPage()
    await waitForProfile(wrapper)

    await wrapper.find("input[name='username']").setValue("new_name")
    await wrapper.find("[data-testid='profile-form']").trigger("submit")

    await vi.waitFor(() => expect(body).toEqual({ username: "new_name" }))
    expect(Object.keys(body ?? {})).toEqual(["username"])
    expect(auth.user?.username).toBe("new_name")
    await vi.waitFor(() =>
      expect((wrapper.find("input[name='username']").element as HTMLInputElement).value).toBe(
        "new_name",
      ),
    )
    expect(toasts.join(" ")).toContain("用户名已更新")
    window.removeEventListener("show-toast", onToast)
    wrapper.unmount()
  })

  it("409 占用：保留输入、错误码可见，auth store 不变", async () => {
    const auth = seedSelf()
    server.use(
      http.get("/api/users/:id", () => HttpResponse.json(USER_DETAIL)),
      http.patch("/api/users/:id", () =>
        problemResponse(409, "ALREADY_EXISTS", "该用户名已被占用。"),
      ),
    )
    const wrapper = mountPage()
    await waitForProfile(wrapper)

    await wrapper.find("input[name='username']").setValue("taken")
    await wrapper.find("[data-testid='profile-form']").trigger("submit")

    await vi.waitFor(() =>
      expect(wrapper.find("[data-testid='error-state']").text()).toContain("该用户名已被占用"),
    )
    expect(auth.user?.username).toBe(USER_DETAIL.username)
    expect((wrapper.find("input[name='username']").element as HTMLInputElement).value).toBe("taken")
    wrapper.unmount()
  })

  it("姓名只读、无邮箱输入；本人能看到学号", async () => {
    seedSelf()
    server.use(http.get("/api/users/:id", () => HttpResponse.json(USER_DETAIL)))
    const wrapper = mountPage()
    await waitForProfile(wrapper)

    expect(wrapper.find("input[name='name']").exists()).toBe(false)
    expect(wrapper.find("input[name='email']").exists()).toBe(false)
    expect(wrapper.text()).toContain(USER_DETAIL.student_id)
    wrapper.unmount()
  })

  it("班级为空：学籍卡显示「暂无信息」（不是错误）", async () => {
    seedSelf()
    server.use(
      http.get("/api/users/:id", () =>
        HttpResponse.json({ ...USER_DETAIL, admin_class: null, elective_class: null }),
      ),
    )
    const wrapper = mountPage()
    await waitForProfile(wrapper)

    expect(wrapper.text().match(/暂无信息/g)?.length).toBeGreaterThanOrEqual(2)
    wrapper.unmount()
  })
})
