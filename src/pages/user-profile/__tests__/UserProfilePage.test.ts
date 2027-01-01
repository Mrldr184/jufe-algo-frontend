/**
 * 用户主页：班级空值与团队归属、刷新与错误态。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http } from "msw"
import { server } from "@/test/msw/server"
import UserProfilePage from "@/pages/user-profile/UserProfilePage.vue"
import {
  CLASS_STATS,
  HEATMAP,
  USER_DETAIL,
  USER_STATISTICS,
  USER_TEAM,
  problemResponse,
  userTeamResponse,
  json,
  userDetail,
} from "@/test/msw/handlers"
import { useAuthStore } from "@/shared/stores/auth"

const routerState = vi.hoisted(() => ({
  push: vi.fn(),
  replace: vi.fn(),
  params: { id: "01930000-0000-7000-8000-000000000101" },
}))

vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>()
  return {
    ...actual,
    useRouter: () => ({ push: routerState.push, replace: routerState.replace }),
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
    user: { id, username: "u", name: "用户", role, student_id: null, avatar_url: "" },
    csrf_token: "a".repeat(64),
    must_change_password: false,
  })
}

const waitForProfile = async (wrapper: ReturnType<typeof mountPage>): Promise<void> => {
  await vi.waitFor(() =>
    expect(wrapper.get('[data-testid="crumb-current"]').text()).toContain(USER_DETAIL.name),
  )
}

describe("他人主页：班级空值与团队归属", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    routerState.params = { id: USER_DETAIL.id }
  })

  it("看他人：不显示学号；班级 null 显示「暂无信息」且不请求班级统计；无队显示「暂无团队」", async () => {
    signIn("STUDENT", "01930000-0000-7000-8000-000000000102")
    let classCalls = 0
    server.use(
      http.get("/api/users/:id", () =>
        json(userDetail({ admin_class: null, elective_class: null })),
      ),
      http.get("/api/users/:id/team", () => json({ team: null })),
      http.get("/api/users/:id/statistics", () => json(USER_STATISTICS)),
      http.get("/api/users/:id/statistics/heatmap", () => json(HEATMAP)),
      http.get("/api/classes/:id/statistics", () => {
        classCalls += 1
        return json(CLASS_STATS)
      }),
    )
    const wrapper = mountPage()
    await waitForProfile(wrapper)
    const emptyClass = wrapper.find('[data-testid="user-class-empty"]')
    expect(emptyClass.exists()).toBe(true)
    expect(emptyClass.text().trim().length).toBeGreaterThan(0)
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="user-team-empty"]').exists()).toBe(true),
    )
    expect(classCalls).toBe(0)
    expect(wrapper.text()).not.toContain(USER_DETAIL.student_id)
    wrapper.unmount()
  })

  it("有队：显示队名链接、组长与加入时间", async () => {
    signIn("STUDENT", "01930000-0000-7000-8000-000000000102")
    const wrapper = mountPage()
    await waitForProfile(wrapper)
    await vi.waitFor(() => expect(wrapper.text()).toContain(USER_TEAM.name))
    expect(wrapper.get("[data-testid='user-team-link']").attributes("href")).toBe(
      "/teams/" + USER_TEAM.id,
    )
    const role = wrapper.get('[data-testid="user-team-role"]')
    expect(role.attributes("data-role")).toBe(USER_TEAM.role)
    expect(role.text().trim().length).toBeGreaterThan(0)
    expect(wrapper.text()).toContain("09-01 10:00")
    wrapper.unmount()
  })

  it("团队接口失败：卡片错误态可重试，重试后显示团队", async () => {
    signIn("STUDENT", "01930000-0000-7000-8000-000000000102")
    let calls = 0
    const teamFailure = "团队服务暂时不可用"
    server.use(
      http.get("/api/users/:id/team", () => {
        calls += 1
        if (calls === 1) return problemResponse(500, "INTERNAL", teamFailure)
        return json(userTeamResponse())
      }),
    )
    const wrapper = mountPage()
    await waitForProfile(wrapper)
    await vi.waitFor(() =>
      expect(
        wrapper.find("[data-testid='user-team-card'] [data-testid='error-state']").exists(),
      ).toBe(true),
    )
    expect(
      wrapper.get("[data-testid='user-team-card'] [data-testid='error-state']").text(),
    ).toContain(teamFailure)
    const card = wrapper.get("[data-testid='user-team-card']")
    await card.get("[data-testid='error-retry']").trigger("click")
    await vi.waitFor(() => expect(wrapper.text()).toContain(USER_TEAM.name))
    expect(calls).toBeGreaterThan(1)
    wrapper.unmount()
  })
})
