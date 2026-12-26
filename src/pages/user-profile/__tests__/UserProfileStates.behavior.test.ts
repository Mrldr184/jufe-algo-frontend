/**
 * 个人主页五态与刷新行为（独立验证）：首次加载、403 无权限、404/500 错误可重试、
 * 已有数据刷新保留旧内容、刷新失败清旧实体、缺少 user id 不发详情请求。
 * 期望来自 private.yaml getUser 与 docs/权限与可见性、docs/页面与路由。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { flushPromises, mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import UserProfilePage from "@/pages/user-profile/UserProfilePage.vue"
import {
  CLASS_STATS,
  HEATMAP,
  USER_DETAIL,
  USER_STATISTICS,
  problemResponse,
  userTeamResponse,
} from "@/test/msw/handlers"
import { useAuthStore } from "@/shared/stores/auth"

const routerState = vi.hoisted(() => ({
  params: { id: "01930000-0000-7000-8000-000000000101" } as Record<string, string>,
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

const VIEWER_ID = "01930000-0000-7000-8000-000000000102"

/** 详情之外的依赖请求计数；只有详情成功才会调用它们。 */
const trackDerived = () => {
  const calls = { statistics: 0, heatmap: 0, classStatistics: 0, team: 0 }
  server.use(
    http.get("/api/users/:id/statistics", () => {
      calls.statistics += 1
      return HttpResponse.json(USER_STATISTICS)
    }),
    http.get("/api/users/:id/statistics/heatmap", () => {
      calls.heatmap += 1
      return HttpResponse.json(HEATMAP)
    }),
    http.get("/api/classes/:id/statistics", () => {
      calls.classStatistics += 1
      return HttpResponse.json(CLASS_STATS)
    }),
    http.get("/api/users/:id/team", () => {
      calls.team += 1
      return HttpResponse.json(userTeamResponse())
    }),
  )
  return calls
}

const waitNoLoading = async (wrapper: ReturnType<typeof mountPage>): Promise<void> => {
  await vi.waitFor(() => expect(wrapper.findAll('[data-testid="loading-state"]')).toHaveLength(0))
}

describe("个人主页 · 加载 / 权限 / 错误 / 刷新", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    routerState.params.id = USER_DETAIL.id
    signIn("STUDENT", VIEWER_ID)
  })

  it("首次加载：详情返回前只有加载态、不渲染空身份头或空 OJ 卡；返回后展示主页", async () => {
    let releaseDetail!: () => void
    const gate = new Promise<void>((resolve) => {
      releaseDetail = resolve
    })
    server.use(
      http.get("/api/users/:id", async () => {
        await gate
        return HttpResponse.json(USER_DETAIL)
      }),
    )
    trackDerived()
    const wrapper = mountPage()
    await flushPromises()
    expect(wrapper.find('[data-testid="loading-state"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="user-profile-card"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="user-oj-card"]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain(USER_DETAIL.name)
    releaseDetail()
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="user-profile-card"]').exists()).toBe(true),
    )
    expect(wrapper.text()).toContain(USER_DETAIL.name)
    wrapper.unmount()
  })

  it("详情 403：显示无权限，不渲染主页内容，也不请求统计/热力/班级/团队", async () => {
    const calls = trackDerived()
    server.use(http.get("/api/users/:id", () => problemResponse(403, "FORBIDDEN", "无权查看")))
    const wrapper = mountPage()
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="no-permission"]').exists()).toBe(true),
    )
    expect(wrapper.find('[data-testid="user-profile-card"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="error-state"]').exists()).toBe(false)
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(calls).toEqual({ statistics: 0, heatmap: 0, classStatistics: 0, team: 0 })
    wrapper.unmount()
  })

  it("详情 404：错误态可重试并恢复；失败期间不请求依赖数据", async () => {
    const calls = trackDerived()
    let detailCalls = 0
    server.use(
      http.get("/api/users/:id", () => {
        detailCalls += 1
        if (detailCalls === 1) return problemResponse(404, "NOT_FOUND", "用户不存在或已被删除。")
        return HttpResponse.json(USER_DETAIL)
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.find('[data-testid="error-state"]').exists()).toBe(true))
    expect(wrapper.find('[data-testid="user-profile-card"]').exists()).toBe(false)
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(calls).toEqual({ statistics: 0, heatmap: 0, classStatistics: 0, team: 0 })

    await wrapper.get('[data-testid="error-retry"]').trigger("click")
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="user-profile-card"]').exists()).toBe(true),
    )
    expect(wrapper.text()).toContain(USER_DETAIL.name)
    expect(detailCalls).toBe(2)
    wrapper.unmount()
  })

  it("详情 5xx：错误态带可读原因并可重试恢复", async () => {
    let detailCalls = 0
    server.use(
      http.get("/api/users/:id", () => {
        detailCalls += 1
        if (detailCalls === 1) return problemResponse(500, "INTERNAL", "资料服务暂时不可用")
        return HttpResponse.json(USER_DETAIL)
      }),
    )
    trackDerived()
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.find('[data-testid="error-state"]').exists()).toBe(true))
    expect(wrapper.find('[data-testid="error-state"]').text()).toContain("资料服务暂时不可用")
    await wrapper.get('[data-testid="error-retry"]').trigger("click")
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="user-profile-card"]').exists()).toBe(true),
    )
    expect(wrapper.find('[data-testid="error-state"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it("已有数据时刷新：旧主页保留到新详情返回，随后整体替换且刷新中禁用重复点击", async () => {
    trackDerived()
    let detailCalls = 0
    let releaseSecond!: () => void
    const secondGate = new Promise<void>((resolve) => {
      releaseSecond = resolve
    })
    server.use(
      http.get("/api/users/:id", async () => {
        detailCalls += 1
        if (detailCalls === 1) return HttpResponse.json(USER_DETAIL)
        await secondGate
        return HttpResponse.json({ ...USER_DETAIL, name: "刷新后的名字" })
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain(USER_DETAIL.name))
    await waitNoLoading(wrapper)

    const button = wrapper.get('[data-testid="user-profile-refresh"]')
    await button.trigger("click")
    await flushPromises()
    expect(wrapper.find('[data-testid="user-profile-card"]').exists()).toBe(true)
    expect(wrapper.text()).toContain(USER_DETAIL.name)
    expect(wrapper.find('[data-testid="loading-state"]').exists()).toBe(false)
    expect(button.attributes("disabled")).toBeDefined()
    expect(detailCalls).toBe(2)

    releaseSecond()
    await vi.waitFor(() => expect(wrapper.text()).toContain("刷新后的名字"))
    expect(wrapper.text()).not.toContain(USER_DETAIL.name)
    wrapper.unmount()
  })

  it("刷新失败：不保留上一个响应的身份、OJ 外链与统计，显示错误态", async () => {
    trackDerived()
    let detailCalls = 0
    server.use(
      http.get("/api/users/:id", () => {
        detailCalls += 1
        if (detailCalls === 1) return HttpResponse.json(USER_DETAIL)
        return problemResponse(500, "INTERNAL", "资料服务暂时不可用")
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="user-profile-card"]').exists()).toBe(true),
    )
    await waitNoLoading(wrapper)
    expect(wrapper.find('[data-testid="user-oj-card"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="stat-solved"]').exists()).toBe(true)
    expect(wrapper.find('a[href="https://codeforces.com/profile/tourist"]').exists()).toBe(true)

    await wrapper.get('[data-testid="user-profile-refresh"]').trigger("click")
    await vi.waitFor(() => expect(wrapper.find('[data-testid="error-state"]').exists()).toBe(true))
    expect(wrapper.find('[data-testid="user-profile-card"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="user-oj-card"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="stat-solved"]').exists()).toBe(false)
    expect(wrapper.find('a[href="https://codeforces.com/profile/tourist"]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain(USER_DETAIL.name)
    expect(wrapper.text()).not.toContain("tourist")
    expect(detailCalls).toBe(2)
    wrapper.unmount()
  })

  it("缺少 user id：直接进入错误态且不请求用户详情", async () => {
    routerState.params.id = ""
    let detailCalls = 0
    server.use(
      http.get("/api/users/:id", () => {
        detailCalls += 1
        return HttpResponse.json(USER_DETAIL)
      }),
    )
    trackDerived()
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.find('[data-testid="error-state"]').exists()).toBe(true))
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(detailCalls).toBe(0)
    expect(wrapper.find('[data-testid="user-profile-card"]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain(USER_DETAIL.name)
    wrapper.unmount()
  })
})
