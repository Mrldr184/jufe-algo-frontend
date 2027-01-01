/** 个人主页身份头：姓名空回退、头像首字与坏图回落、staff 角色学号可见性。 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { flushPromises, mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http } from "msw"
import { server } from "@/test/msw/server"
import UserProfilePage from "@/pages/user-profile/UserProfilePage.vue"
import { USER_DETAIL, json } from "@/test/msw/handlers"
import { useAuthStore } from "@/shared/stores/auth"

const routerState = vi.hoisted(() => ({
  params: { id: "01930000-0000-7000-8000-000000000101" },
}))

vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>()
  return {
    ...actual,
    useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
    useRoute: () => ({ params: routerState.params, query: {} }),
    RouterLink: { props: ["to"], template: '<a :href="String(to)"><slot /></a>' },
  }
})

const stubs = {
  "font-awesome-icon": true,
  AppButton: { template: '<button v-bind="$attrs"><slot /></button>' },
  RouterLink: { props: ["to"], template: '<a :href="String(to)"><slot /></a>' },
}

const mountPage = () => mount(UserProfilePage, { attachTo: document.body, global: { stubs } })

const signIn = (role: "STUDENT" | "ASSISTANT" | "TEACHER" | "ADMIN", id: string): void => {
  useAuthStore().setSession({
    user: { id, username: "viewer", name: "查看者", role, student_id: null, avatar_url: "" },
    csrf_token: "a".repeat(64),
    must_change_password: false,
  })
}

const serveDetail = (detail: unknown): void => {
  server.use(http.get("/api/users/:id", () => json(detail)))
}

const waitForCard = async (wrapper: ReturnType<typeof mountPage>): Promise<void> => {
  await vi.waitFor(() =>
    expect(wrapper.find('[data-testid="user-profile-card"]').exists()).toBe(true),
  )
}

describe("个人主页身份头 · 边界与可访问性", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    routerState.params.id = USER_DETAIL.id
  })

  it("姓名为空时标题与身份头回退到用户名，装饰头像取用户名首字且对辅助技术隐藏", async () => {
    signIn("STUDENT", "01930000-0000-7000-8000-000000000102")
    serveDetail({ ...USER_DETAIL, name: "", username: "zhangsan" })
    const wrapper = mountPage()
    await waitForCard(wrapper)
    expect(wrapper.get('[data-testid="crumb-current"]').text()).toContain("zhangsan")
    expect(wrapper.get('[data-testid="user-profile-card"]').text()).toContain("@zhangsan")
    const avatar = wrapper.get('[data-testid="user-profile-card"] [aria-hidden="true"]')
    expect(avatar.text()).toBe("z")
    expect(avatar.find("img").exists()).toBe(false)
    wrapper.unmount()
  })

  it("有 avatar_url 时显示图片；图片加载失败后回落为姓名首字", async () => {
    signIn("STUDENT", "01930000-0000-7000-8000-000000000102")
    serveDetail({ ...USER_DETAIL, avatar_url: "https://example.test/broken.png" })
    const wrapper = mountPage()
    await waitForCard(wrapper)
    const card = wrapper.get('[data-testid="user-profile-card"]')
    const img = card.get('img[src="https://example.test/broken.png"]')
    expect(img.attributes("alt")).toBe("")
    await img.trigger("error")
    await flushPromises()
    expect(card.find("img").exists()).toBe(false)
    expect(card.get('[aria-hidden="true"]').text()).toBe(Array.from(USER_DETAIL.name)[0])
    wrapper.unmount()
  })

  it("助教、管理员、教师查看他人主页都按 staff 规则显示学号", async () => {
    for (const role of ["ASSISTANT", "ADMIN", "TEACHER"] as const) {
      signIn(role, "01930000-0000-7000-8000-000000000901")
      serveDetail(USER_DETAIL)
      const wrapper = mountPage()
      await waitForCard(wrapper)
      expect(
        wrapper.get('[data-testid="user-profile-card"]').text(),
        role + " should see student_id",
      ).toContain(USER_DETAIL.student_id)
      wrapper.unmount()
    }
  })
})
