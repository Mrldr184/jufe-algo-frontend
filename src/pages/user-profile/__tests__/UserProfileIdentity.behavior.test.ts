/**
 * 用户主页身份头：头像/姓名/用户名/角色状态/班级/学号可见性。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http } from "msw"
import { server } from "@/test/msw/server"
import UserProfilePage from "@/pages/user-profile/UserProfilePage.vue"
import { USER_DETAIL, json, userDetail } from "@/test/msw/handlers"
import { useAuthStore } from "@/shared/stores/auth"
import { formatMonthDayTime } from "@/shared/utils/datetime"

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

const signIn = (role: "STUDENT" | "TEACHER" | "ADMIN", id: string): void => {
  useAuthStore().setSession({
    user: { id, username: "viewer", name: "查看者", role, student_id: null, avatar_url: "" },
    csrf_token: "a".repeat(64),
    must_change_password: false,
  })
}

const serveDetail = (detail: unknown): void => {
  server.use(http.get("/api/users/:id", () => json(detail)))
}

const waitForProfileText = async (wrapper: ReturnType<typeof mountPage>, text: string) => {
  await vi.waitFor(() => expect(wrapper.text()).toContain(text))
}

describe("用户主页身份头", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    routerState.params = { id: USER_DETAIL.id }
  })

  it("展示头像、姓名、用户名、角色状态、班级链接与加入时间", async () => {
    signIn("STUDENT", "01930000-0000-7000-8000-000000000102")
    const electiveClass = {
      id: "01930000-0000-7000-8000-000000000355",
      name: "算法选课班",
    }
    serveDetail({
      ...USER_DETAIL,
      avatar_url: "https://example.test/avatar.png",
      elective_class: electiveClass,
    })
    const wrapper = mountPage()
    await waitForProfileText(wrapper, USER_DETAIL.name)
    const card = wrapper.get('[data-testid="user-profile-card"]')
    expect(card.text()).toContain(USER_DETAIL.name)
    expect(card.text()).toContain("@" + USER_DETAIL.username)
    const role = card.get('[data-testid="profile-role"]')
    expect(role.attributes("data-role")).toBe(USER_DETAIL.role)
    expect(role.text().trim().length).toBeGreaterThan(0)
    const status = card.get('[data-testid="profile-status"]')
    expect(status.attributes("data-status")).toBe(USER_DETAIL.status)
    expect(status.text().trim().length).toBeGreaterThan(0)
    expect(card.text()).toContain(USER_DETAIL.admin_class!.name)
    expect(card.text()).toContain(electiveClass.name)
    expect(card.text()).toContain(formatMonthDayTime(USER_DETAIL.created_at))
    expect(card.find('a[href="/classes/' + USER_DETAIL.admin_class!.id + '"]').exists()).toBe(true)
    expect(card.find('img[src="https://example.test/avatar.png"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it("班级为空时显示暂无信息；普通学生看他人不显示学号", async () => {
    signIn("STUDENT", "01930000-0000-7000-8000-000000000102")
    serveDetail(userDetail({ admin_class: null, elective_class: null }))
    const wrapper = mountPage()
    await waitForProfileText(wrapper, USER_DETAIL.name)
    const card = wrapper.get('[data-testid="user-profile-card"]')
    expect(card.text().match(/暂无信息/g)?.length).toBeGreaterThanOrEqual(2)
    expect(card.text()).not.toContain(USER_DETAIL.student_id)
    wrapper.unmount()
  })

  it("本人查看自己的主页时显示学号", async () => {
    signIn("STUDENT", USER_DETAIL.id)
    serveDetail(USER_DETAIL)
    const wrapper = mountPage()
    await waitForProfileText(wrapper, USER_DETAIL.name)
    expect(wrapper.get('[data-testid="user-profile-card"]').text()).toContain(
      USER_DETAIL.student_id,
    )
    wrapper.unmount()
  })
})
