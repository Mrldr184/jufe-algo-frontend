/**
 * 壳（App.vue）：侧栏/账号区、待办徽标与导航可见性。
 * - 未登录只给访客入口，不显示徽标；
 * - 登录后 task / team 待办徽标渲染，超过 99 显示 99+；
 * - 退出登录后徽标与登录态导航一起消失（回到访客入口）。
 * - 侧栏新分组按角色显示（所有人 / staff / admin）；
 * - 折叠 / 展开、底部账号菜单。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { flushPromises, mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { createMemoryHistory, createRouter } from "vue-router"
import { nextTick } from "vue"
import { http } from "msw"
import { noContent } from "@/test/msw/handlers"
import { server } from "@/test/msw/server"
import App from "@/App.vue"
import { useAuthStore } from "@/shared/stores/auth"

const badgeState = vi.hoisted(() => ({
  task: { value: 0 },
  team: { value: 0 },
}))

vi.mock("@/features/task/badge", async () => {
  const { computed } = await import("vue")
  return {
    useTaskBadge: () => ({
      count: computed(() => badgeState.task.value),
      loading: { value: false },
      refresh: vi.fn(),
    }),
  }
})

vi.mock("@/features/team/useTeamBadge", async () => {
  const { computed } = await import("vue")
  return {
    useTeamBadge: () => ({
      counts: { value: null },
      total: computed(() => badgeState.team.value),
      loading: { value: false },
      error: { value: "" },
      refresh: vi.fn(),
    }),
  }
})

vi.mock("@/features/team/badge", () => ({
  onTeamBadgeUpdated: () => () => {},
}))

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

describe("壳导航与待办徽标", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    badgeState.task.value = 0
    badgeState.team.value = 0
  })

  it("未登录不显示徽标，导航只给访客入口", async () => {
    badgeState.task.value = 3
    const wrapper = mountShell()
    await nextTick()
    expect(navHrefs(wrapper)).toEqual(["/login", "/register"])
    expect(wrapper.find('[data-testid="task-badge"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="team-badge"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it("登录后 task/team 待办徽标渲染（>99 显示 99+）", async () => {
    badgeState.task.value = 120
    badgeState.team.value = 5
    signIn()
    const wrapper = mountShell()
    await nextTick()
    expect(wrapper.find('[data-testid="task-badge"]').text()).toBe("99+")
    expect(wrapper.find('[data-testid="team-badge"]').text()).toBe("5")
    wrapper.unmount()
  })

  it("待办为 0 时不渲染徽标", async () => {
    signIn()
    const wrapper = mountShell()
    await nextTick()
    expect(wrapper.find('[data-testid="task-badge"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="team-badge"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it("退出登录后徽标消失，回到访客入口", async () => {
    badgeState.task.value = 7
    signIn()
    const wrapper = mountShell()
    await nextTick()
    expect(wrapper.find('[data-testid="task-badge"]').text()).toBe("7")

    useAuthStore().clearSession()
    await nextTick()
    expect(navHrefs(wrapper)).toEqual(["/login", "/register"])
    expect(wrapper.find('[data-testid="task-badge"]').exists()).toBe(false)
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

  it("折叠态只剩 logo；点 logo 直接展开导航（一步）", async () => {
    signIn()
    const wrapper = mountShell()
    await nextTick()
    expect(wrapper.find('[data-testid="sidebar-nav"]').exists()).toBe(true)

    await wrapper.get('[data-testid="sidebar-collapse"]').trigger("click")
    expect(wrapper.find('[data-testid="sidebar-nav"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="sidebar-brand"]').exists()).toBe(false)

    // 折叠态 logo 是普通按钮：不再声明 popover 语义，点一下就是展开
    const logo = wrapper.get('[data-testid="sidebar-logo"]')
    const logoLabel = logo.attributes("aria-label") ?? ""
    expect(logoLabel.trim().length).toBeGreaterThan(0)
    expect(logo.attributes("title")).toBe(logoLabel)
    expect(logo.attributes("aria-haspopup")).toBeUndefined()
    expect(logo.attributes("aria-expanded")).toBeUndefined()

    await logo.trigger("click")
    expect(wrapper.find('[data-testid="sidebar-nav"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="sidebar-logo"]').exists()).toBe(false)
    wrapper.unmount()
  })
})

describe("壳：底部账号区（PR1）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it("头像 + 昵称 +「…」打开账号菜单（资料 / 主题 / 退出）", async () => {
    signIn()
    const wrapper = mountShell()
    await nextTick()
    expect(wrapper.text()).toContain(STUDENT.name)
    expect(wrapper.find('[data-testid="account-menu"]').exists()).toBe(false)

    await wrapper.get('[data-testid="account-trigger"]').trigger("click")
    expect(wrapper.find('[data-testid="account-menu"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="account-profile"]').attributes("href")).toBe("/me/profile")
    expect(wrapper.get('[data-testid="account-theme"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="account-logout"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it("「退出登录」走 auth.logout 并回登录页", async () => {
    server.use(http.delete("/api/auth/session", () => noContent()))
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
