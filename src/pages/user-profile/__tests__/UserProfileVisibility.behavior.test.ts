/**
 * 他人主页（独立验证）：学号可见性、班级空值、团队归属三态。
 *
 * 期望来自 private.yaml getUser/getUserTeam 与 《版本与工具链》：
 * - 学号仅本人 / staff（助教、管理员、教师）可见；
 * - 班级 ClassRef | null → 名称或「暂无信息」，空值不发班级统计请求；
 * - 团队：有队（链接/角色/加入时间）、无队（空态）、404/500 错误可重试。
 * 只锁权限、状态与数据语义，不锁 DOM 结构 / 样式 / 说明文案。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http, HttpResponse } from "msw"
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
} from "@/test/msw/handlers"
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

const profileHandlers = () => [
  http.get("/api/users/:id", () => HttpResponse.json(USER_DETAIL)),
  http.get("/api/users/:id/statistics", () => HttpResponse.json(USER_STATISTICS)),
  http.get("/api/users/:id/statistics/heatmap", () => HttpResponse.json(HEATMAP)),
  http.get("/api/users/:id/team", () => HttpResponse.json(userTeamResponse())),
  http.get("/api/classes/:id/statistics", () => HttpResponse.json(CLASS_STATS)),
]

const waitForProfile = async (wrapper: ReturnType<typeof mountPage>): Promise<void> => {
  await vi.waitFor(() =>
    expect(wrapper.get("[data-testid='crumb-current']").text()).toContain(USER_DETAIL.name),
  )
}

describe("他人主页 · 学号可见性", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    routerState.params = { id: USER_DETAIL.id }
  })

  it("学生看他人：不显示学号", async () => {
    signIn("STUDENT", "01930000-0000-7000-8000-000000000102")
    server.use(...profileHandlers())
    const wrapper = mountPage()
    await waitForProfile(wrapper)

    expect(wrapper.text()).toContain(USER_DETAIL.username)
    expect(wrapper.text()).not.toContain(USER_DETAIL.student_id)
    wrapper.unmount()
  })

  it("学生看自己：显示学号", async () => {
    signIn("STUDENT", USER_DETAIL.id)
    server.use(...profileHandlers())
    const wrapper = mountPage()
    await waitForProfile(wrapper)

    expect(wrapper.text()).toContain(USER_DETAIL.student_id)
    wrapper.unmount()
  })

  it("教师看他人：显示学号（staff 口径）", async () => {
    signIn("TEACHER", "01930000-0000-7000-8000-000000000901")
    server.use(...profileHandlers())
    const wrapper = mountPage()
    await waitForProfile(wrapper)

    expect(wrapper.text()).toContain(USER_DETAIL.student_id)
    wrapper.unmount()
  })
})

describe("他人主页 · 班级与团队", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    routerState.params = { id: USER_DETAIL.id }
  })

  it("班级为 null：显示「暂无信息」且不请求班级统计", async () => {
    signIn("STUDENT", "01930000-0000-7000-8000-000000000102")
    let classCalls = 0
    server.use(
      http.get("/api/users/:id", () =>
        HttpResponse.json({ ...USER_DETAIL, admin_class: null, elective_class: null }),
      ),
      http.get("/api/users/:id/statistics", () => HttpResponse.json(USER_STATISTICS)),
      http.get("/api/users/:id/statistics/heatmap", () => HttpResponse.json(HEATMAP)),
      http.get("/api/users/:id/team", () => HttpResponse.json(userTeamResponse())),
      http.get("/api/classes/:id/statistics", () => {
        classCalls += 1
        return HttpResponse.json(CLASS_STATS)
      }),
    )
    const wrapper = mountPage()
    await waitForProfile(wrapper)

    expect(wrapper.text().match(/暂无信息/g)?.length).toBeGreaterThanOrEqual(2)
    expect(wrapper.find("[data-testid='user-class-empty']").exists()).toBe(true)
    await new Promise((resolve) => setTimeout(resolve, 10))
    expect(classCalls).toBe(0)
    wrapper.unmount()
  })

  it("有班级：请求该班统计并给出班级链接", async () => {
    signIn("STUDENT", "01930000-0000-7000-8000-000000000102")
    const classIds: string[] = []
    server.use(
      http.get("/api/classes/:id/statistics", ({ params }) => {
        classIds.push(String(params.id))
        return HttpResponse.json(CLASS_STATS)
      }),
      ...profileHandlers(),
    )
    const wrapper = mountPage()
    await waitForProfile(wrapper)

    await vi.waitFor(() => expect(classIds.length).toBeGreaterThan(0))
    expect(classIds).toContain(USER_DETAIL.admin_class?.id)
    const classLink = wrapper
      .findAll("a")
      .find((a) => a.attributes("href") === "/classes/" + USER_DETAIL.admin_class?.id)
    expect(classLink).toBeTruthy()
    wrapper.unmount()
  })

  it("团队有队：显示队名链接、角色与加入时间", async () => {
    signIn("STUDENT", "01930000-0000-7000-8000-000000000102")
    server.use(...profileHandlers())
    const wrapper = mountPage()
    await waitForProfile(wrapper)

    await vi.waitFor(() =>
      expect(wrapper.find("[data-testid='user-team-link']").exists()).toBe(true),
    )
    const link = wrapper.get("[data-testid='user-team-link']")
    expect(link.attributes("href")).toBe("/teams/" + USER_TEAM.id)
    expect(link.text()).toBe(USER_TEAM.name)
    expect(wrapper.text()).toContain("组长")
    expect(wrapper.text()).toContain(formatMonthDayTime(USER_TEAM.joined_at))
    wrapper.unmount()
  })

  it("团队无队：空态，不显示队名链接", async () => {
    signIn("STUDENT", "01930000-0000-7000-8000-000000000102")
    server.use(
      http.get("/api/users/:id/team", () => HttpResponse.json({ team: null })),
      ...profileHandlers(),
    )
    const wrapper = mountPage()
    await waitForProfile(wrapper)

    await vi.waitFor(() =>
      expect(wrapper.find("[data-testid='user-team-empty']").exists()).toBe(true),
    )
    expect(wrapper.find("[data-testid='user-team-link']").exists()).toBe(false)
    wrapper.unmount()
  })

  it("团队接口失败：卡片内可重试，重试后显示队伍", async () => {
    signIn("STUDENT", "01930000-0000-7000-8000-000000000102")
    let calls = 0
    server.use(
      http.get("/api/users/:id/team", () => {
        calls += 1
        if (calls === 1) return problemResponse(500, "INTERNAL", "团队服务暂时不可用")
        return HttpResponse.json(userTeamResponse())
      }),
      ...profileHandlers(),
    )
    const wrapper = mountPage()
    await waitForProfile(wrapper)

    await vi.waitFor(() =>
      expect(
        wrapper.find("[data-testid='user-team-card'] [data-testid='error-state']").exists(),
      ).toBe(true),
    )
    const card = wrapper.get("[data-testid='user-team-card']")
    await card.get("[data-testid='error-retry']").trigger("click")
    await vi.waitFor(() =>
      expect(wrapper.find("[data-testid='user-team-link']").exists()).toBe(true),
    )
    expect(calls).toBeGreaterThan(1)
    wrapper.unmount()
  })

  it("团队 404：按错误展示，不伪造「暂无团队」", async () => {
    signIn("STUDENT", "01930000-0000-7000-8000-000000000102")
    server.use(
      http.get("/api/users/:id/team", () =>
        problemResponse(404, "NOT_FOUND", "用户不存在或已被删除。"),
      ),
      ...profileHandlers(),
    )
    const wrapper = mountPage()
    await waitForProfile(wrapper)

    await vi.waitFor(() =>
      expect(
        wrapper.find("[data-testid='user-team-card'] [data-testid='error-state']").exists(),
      ).toBe(true),
    )
    expect(wrapper.find("[data-testid='user-team-empty']").exists()).toBe(false)
    wrapper.unmount()
  })
})
