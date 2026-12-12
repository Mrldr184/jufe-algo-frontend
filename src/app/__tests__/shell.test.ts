/**
 * 壳（App.vue）：侧栏/账号区、未读红点与导航可见性。
 * - 未登录只给访客入口，不显示未读徽标；
 * - 登录后 messages / broadcasts / total 分别渲染为徽标，超过 99 显示 99+；
 * - 退出登录后徽标与登录态导航一起消失（回到访客入口）。
 * - 轮询生命周期（登录启动 / 退出停止 / 隐藏暂停）由 useUnreadCounts 自己的单测覆盖，
 *   壳测试只断言用户在界面上看得到的结果。
 * - 侧栏新分组按角色显示（所有人 / staff / admin）；
 * - 折叠 / 展开、折叠态 logo 红点、底部账号菜单。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { flushPromises, mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { createMemoryHistory, createRouter } from "vue-router"
import { nextTick } from "vue"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import App from "@/App.vue"
import { useAuthStore } from "@/shared/stores/auth"

const unreadState = vi.hoisted(() => ({
  start: vi.fn(),
  stop: vi.fn(),
  messages: { value: 0 },
  broadcasts: { value: 0 },
  total: { value: 0 },
}))

vi.mock("@/features/task", async () => {
  const { computed } = await import("vue")
  return {
    useTaskBadge: () => ({
      count: computed(() => 0),
      loading: { value: false },
      refresh: vi.fn(),
    }),
  }
})

vi.mock("@/features/team", async () => {
  const { computed } = await import("vue")
  return {
    useTeamBadge: () => ({
      counts: { value: null },
      total: computed(() => 0),
      loading: { value: false },
      error: { value: "" },
      refresh: vi.fn(),
    }),
    onTeamBadgeUpdated: () => () => {},
  }
})

vi.mock("@/features/content", async () => {
  const { computed } = await import("vue")
  return {
    useUnreadCounts: () => ({
      counts: computed(() => ({
        messages: unreadState.messages.value,
        broadcasts: unreadState.broadcasts.value,
        total: unreadState.total.value,
      })),
      messages: computed(() => unreadState.messages.value),
      broadcasts: computed(() => unreadState.broadcasts.value),
      total: computed(() => unreadState.total.value),
      hasUnread: computed(() => unreadState.total.value > 0),
      loading: { value: false },
      errorText: { value: "" },
      started: { value: false },
      pausedByHidden: { value: false },
      refresh: vi.fn(),
      start: unreadState.start,
      stop: unreadState.stop,
    }),
  }
})

const buildRouter = () =>
  createRouter({
    history: createMemoryHistory(),
    routes: [{ path: "/:pathMatch(.*)*", name: "Any", component: { template: "<div />" } }],
  })

const navHrefs = (wrapper: ReturnType<typeof mountShell>): string[] =>
  wrapper.findAll('[data-testid="sidebar-nav"] a').map((link) => link.attributes("href") ?? "")

const mountShell = (router = buildRouter()) =>
  mount(App, {
    global: {
      plugins: [router],
      stubs: {
        Footer: true,
        LoadingState: true,
        ToastNotification: true,
      },
    },
  })

const STUDENT = {
  id: "01930000-0000-7000-8000-000000000001",
  username: "s20230001",
  name: "张三",
  role: "STUDENT",
  student_id: "2202506853",
  avatar_url: "",
}

const signIn = (role = "STUDENT") => {
  useAuthStore().setSession({
    user: { ...STUDENT, role },
    csrf_token: "csrf-token",
    must_change_password: false,
  })
}

describe("壳导航与未读红点（W5）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    unreadState.start.mockClear()
    unreadState.stop.mockClear()
    unreadState.messages.value = 0
    unreadState.broadcasts.value = 0
    unreadState.total.value = 0
  })

  it("未登录不显示未读徽标，导航只给访客入口", async () => {
    unreadState.total.value = 3
    unreadState.messages.value = 3
    const wrapper = mountShell()
    await nextTick()
    expect(navHrefs(wrapper)).toEqual(["/login", "/register"])
    expect(wrapper.find('[data-testid="nav-total-badge"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="nav-messages-badge"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it("登录后启动轮询；messages/broadcasts/total 渲染为徽标（>99 显示 99+）", async () => {
    unreadState.messages.value = 120
    unreadState.broadcasts.value = 5
    unreadState.total.value = 125
    signIn()
    const wrapper = mountShell()
    await nextTick()
    expect(wrapper.find('[data-testid="nav-total-badge"]').text()).toBe("99+")
    expect(wrapper.find('[data-testid="nav-messages-badge"]').text()).toBe("99+")
    expect(wrapper.find('[data-testid="nav-broadcasts-badge"]').text()).toBe("5")
    wrapper.unmount()
  })

  it("未读为 0 时不渲染徽标", async () => {
    signIn()
    const wrapper = mountShell()
    await nextTick()
    expect(wrapper.find('[data-testid="nav-total-badge"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="nav-messages-badge"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="nav-broadcasts-badge"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it("退出登录后未读徽标消失，回到访客入口", async () => {
    unreadState.total.value = 7
    unreadState.messages.value = 7
    signIn()
    const wrapper = mountShell()
    await nextTick()
    expect(wrapper.find('[data-testid="nav-messages-badge"]').text()).toBe("7")

    useAuthStore().clearSession()
    await nextTick()
    expect(navHrefs(wrapper)).toEqual(["/login", "/register"])
    expect(wrapper.find('[data-testid="nav-messages-badge"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it("侧栏内容管理仅 staff 可见，后台分组仅 admin 可见", async () => {
    signIn("STUDENT")
    const studentShell = mountShell()
    await nextTick()
    expect(navHrefs(studentShell)).toContain("/training")
    expect(navHrefs(studentShell)).not.toContain("/culture/review")
    expect(navHrefs(studentShell)).not.toContain("/dashboard")
    studentShell.unmount()

    setActivePinia(createPinia())
    signIn("TEACHER")
    const teacherShell = mountShell()
    await nextTick()
    expect(navHrefs(teacherShell)).toContain("/culture/review")
    expect(navHrefs(teacherShell)).not.toContain("/dashboard")
    teacherShell.unmount()

    setActivePinia(createPinia())
    signIn("ADMIN")
    const adminShell = mountShell()
    await nextTick()
    expect(navHrefs(adminShell)).toContain("/dashboard")
    expect(navHrefs(adminShell)).toContain("/dashboard/system")
    adminShell.unmount()
  })
})

describe("壳：侧栏折叠（PR1）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    unreadState.messages.value = 0
    unreadState.broadcasts.value = 0
    unreadState.total.value = 0
  })

  it("分组标题可折叠：点「社区与内容」收起，再点展开", async () => {
    signIn()
    const wrapper = mountShell()
    await nextTick()
    expect(navHrefs(wrapper)).toContain("/culture")
    const group = wrapper.get('[data-testid="nav-group-community"]')
    expect(group.attributes("aria-expanded")).toBe("true")
    await group.trigger("click")
    expect(group.attributes("aria-expanded")).toBe("false")
    expect(navHrefs(wrapper)).not.toContain("/culture")
    await group.trigger("click")
    expect(group.attributes("aria-expanded")).toBe("true")
    expect(navHrefs(wrapper)).toContain("/culture")
    wrapper.unmount()
  })

  it("折叠态只剩 logo；点 logo 浮出工具条，点「展开」恢复导航", async () => {
    signIn()
    const wrapper = mountShell()
    await nextTick()
    expect(wrapper.find('[data-testid="sidebar-nav"]').exists()).toBe(true)

    await wrapper.get('[data-testid="sidebar-collapse"]').trigger("click")
    expect(wrapper.find('[data-testid="sidebar-nav"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="sidebar-brand"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="sidebar-logo"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="sidebar-toolbar"]').exists()).toBe(false)

    await wrapper.get('[data-testid="sidebar-logo"]').trigger("click")
    expect(wrapper.find('[data-testid="sidebar-toolbar"]').exists()).toBe(true)

    await wrapper.get('[data-testid="sidebar-expand"]').trigger("click")
    expect(wrapper.find('[data-testid="sidebar-nav"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="sidebar-logo"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it("折叠时未读总数以红点叠在 logo 上；没有未读不显示", async () => {
    signIn()
    const wrapper = mountShell()
    await nextTick()
    await wrapper.get('[data-testid="sidebar-collapse"]').trigger("click")
    expect(wrapper.find('[data-testid="sidebar-logo-dot"]').exists()).toBe(false)
    wrapper.unmount()

    setActivePinia(createPinia())
    unreadState.total.value = 7
    signIn()
    const withUnread = mountShell()
    await nextTick()
    await withUnread.get('[data-testid="sidebar-collapse"]').trigger("click")
    const dot = withUnread.get('[data-testid="sidebar-logo-dot"]')
    expect(dot.attributes("data-count")).toBe("7")
    withUnread.unmount()
  })
})

describe("壳：底部账号区（PR1）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    unreadState.total.value = 0
  })

  it("头像 + 昵称 +「…」打开账号菜单（资料 / 主题 / 退出）", async () => {
    signIn()
    const wrapper = mountShell()
    await nextTick()
    expect(wrapper.text()).toContain("张三")
    expect(wrapper.find('[data-testid="account-menu"]').exists()).toBe(false)

    await wrapper.get('[data-testid="account-trigger"]').trigger("click")
    expect(wrapper.find('[data-testid="account-menu"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="account-profile"]').attributes("href")).toBe("/me/profile")
    expect(wrapper.get('[data-testid="account-theme"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="account-logout"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it("「退出登录」走 auth.logout 并回登录页", async () => {
    server.use(http.delete("/api/auth/session", () => new HttpResponse(null, { status: 204 })))
    signIn()
    const router = buildRouter()
    const wrapper = mountShell(router)
    await nextTick()

    await wrapper.get('[data-testid="account-trigger"]').trigger("click")
    await wrapper.get('[data-testid="account-logout"]').trigger("click")
    await flushPromises()

    expect(useAuthStore().isLogin).toBe(false)
    expect(router.currentRoute.value.path).toBe("/login")
    wrapper.unmount()
  })

  it("游客也能切主题：菜单给登录入口与主题切换", async () => {
    const wrapper = mountShell()
    await nextTick()
    await wrapper.get('[data-testid="account-trigger"]').trigger("click")
    expect(wrapper.get('[data-testid="account-login"]').attributes("href")).toBe("/login")
    expect(wrapper.get('[data-testid="account-theme"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="account-logout"]').exists()).toBe(false)
    wrapper.unmount()
  })
})
