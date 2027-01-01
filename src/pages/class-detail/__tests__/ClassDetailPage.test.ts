/**
 * 班级详情（成功 / 失败 / 权限 / null 语义）。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http } from "msw"
import { server } from "@/test/msw/server"
import ClassDetailPage from "@/pages/class-detail/ClassDetailPage.vue"
import { ADMIN_CLASS, CLASS_STATS, problemResponse, json } from "@/test/msw/handlers"
import { useAuthStore } from "@/shared/stores/auth"

const routerState = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }))

vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>()
  return {
    ...actual,
    useRoute: () => ({ params: { id: "01930000-0000-7000-8000-000000000301" } }),
    useRouter: () => ({
      push: routerState.push,
      replace: routerState.replace,
      currentRoute: { value: { name: "ClassDetail" } },
    }),
    RouterLink: { props: ["to"], template: '<a :href="String(to)"><slot /></a>' },
  }
})

const mountPage = () =>
  mount(ClassDetailPage, {
    attachTo: document.body,
    global: {
      stubs: {
        "font-awesome-icon": true,
        AppButton: { template: '<button v-bind="$attrs"><slot /></button>' },
        RouterLink: { props: ["to"], template: '<a :href="String(to)"><slot /></a>' },
      },
    },
  })

const settle = async (): Promise<void> => {
  for (let i = 0; i < 8; i++) await Promise.resolve()
  await new Promise((resolve) => setTimeout(resolve, 20))
}

const signIn = (role: "STUDENT" | "ASSISTANT" | "TEACHER" | "ADMIN", id: string): void => {
  useAuthStore().setSession({
    user: { id, username: "u", name: "用户", role, student_id: null, avatar_url: "" },
    csrf_token: "a".repeat(64),
    must_change_password: false,
  })
}

const classHandlers = () => [
  http.get("/api/classes/:id/statistics", () => json(CLASS_STATS)),
  http.get("/api/classes/:id", () => json(ADMIN_CLASS)),
]

/** 平台代码→显示名的契约映射（契约由 shared/oj/catalog 测试单独锁定） */
const PLATFORM_LABELS: Record<string, string> = { LEETCODE: "力扣" }

describe("班级详情（W3e-04）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    routerState.push.mockClear()
    routerState.replace.mockClear()
  })

  it("成功：渲染汇总/成员榜/365 天日序列/本班团队 四段", async () => {
    server.use(
      http.get("/api/classes/:id/statistics", () => json(CLASS_STATS)),
      http.get("/api/classes/:id", () => json(ADMIN_CLASS)),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain(ADMIN_CLASS.name))
    expect(wrapper.text()).toContain(CLASS_STATS.members[0]!.name)
    expect(wrapper.text()).toContain(CLASS_STATS.members[1]!.name)
    expect(wrapper.text()).toContain(CLASS_STATS.teams[0]!.team_name)
    // 页头：末级面包屑即标题
    expect(wrapper.get('[data-testid="crumb-current"]').text()).toContain(ADMIN_CLASS.name)
    await settle()
    wrapper.unmount()
  })

  it("成员榜没有操作列（私信入口随私信下线移除）", async () => {
    signIn("STUDENT", "01930000-0000-7000-8000-000000000701")
    server.use(...classHandlers())
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain(CLASS_STATS.members[0]!.name))
    expect(wrapper.findAll('[data-testid="message-classmate"]').length).toBe(0)
    const headerKeys = wrapper
      .findAll('[data-testid="data-header"]')
      .map((th) => th.attributes("data-column-key"))
    expect(headerKeys.length).toBeGreaterThan(0)
    expect(headerKeys).not.toContain("actions")
    await settle()
    wrapper.unmount()

    setActivePinia(createPinia())
    signIn("TEACHER", "01930000-0000-7000-8000-000000000901")
    server.use(...classHandlers())
    const teacherWrapper = mountPage()
    await vi.waitFor(() => expect(teacherWrapper.text()).toContain(CLASS_STATS.members[0]!.name))
    expect(teacherWrapper.findAll('[data-testid="message-classmate"]').length).toBe(0)
    const teacherHeaderKeys = teacherWrapper
      .findAll('[data-testid="data-header"]')
      .map((th) => th.attributes("data-column-key"))
    expect(teacherHeaderKeys.length).toBeGreaterThan(0)
    expect(teacherHeaderKeys).not.toContain("actions")
    await settle()
    teacherWrapper.unmount()
  })

  it("null 语义：力扣被排除时给出「今日/本周不含」说明", async () => {
    server.use(
      http.get("/api/classes/:id/statistics", () => json(CLASS_STATS)),
      http.get("/api/classes/:id", () => json(ADMIN_CLASS)),
    )
    const wrapper = mountPage()
    // 等统计真正落地（卡头标题是静态的，不能用它判断加载完成）
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="class-availability"]').exists()).toBe(true),
    )
    const excluded = CLASS_STATS.availability.excluded_platforms
    expect(excluded).toEqual(["LEETCODE"])
    const excludedLabel = PLATFORM_LABELS[excluded[0]!]!
    const note = wrapper.get('[data-testid="class-availability"]').text()
    expect(note).toContain(excludedLabel)
    expect(note.trim().length).toBeGreaterThan(excludedLabel.length)
    await settle()
    wrapper.unmount()
  })

  it("权限：403 → 「无权限」五态", async () => {
    server.use(
      http.get("/api/classes/:id/statistics", () =>
        problemResponse(403, "FORBIDDEN", "无权查看该班级。"),
      ),
      http.get("/api/classes/:id", () => json(ADMIN_CLASS)),
    )
    const wrapper = mountPage()
    await vi.waitFor(() =>
      expect(document.querySelector('[data-testid="no-permission"]')).toBeTruthy(),
    )
    expect(document.querySelector('[data-testid="data-row"]')).toBeNull()
    await settle()
    wrapper.unmount()
  })

  it("失败：统计 500 → 错误态 + 重试（标题仍可用）", async () => {
    server.use(
      http.get("/api/classes/:id/statistics", () =>
        problemResponse(500, "INTERNAL", "ERR_CLASS_STATS"),
      ),
      http.get("/api/classes/:id", () => json(ADMIN_CLASS)),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.find('[data-testid="error-state"]').exists()).toBe(true))
    expect(wrapper.get('[data-testid="error-state"]').text()).toContain("ERR_CLASS_STATS")
    expect(wrapper.find('[data-testid="error-retry"]').exists()).toBe(true)
    expect(wrapper.text()).toContain(ADMIN_CLASS.name)
    await settle()
    wrapper.unmount()
  })

  it("成员榜的姓名链接到该成员个人主页", async () => {
    server.use(...classHandlers())
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain(CLASS_STATS.members[0]!.name))
    const link = wrapper.get('a[href="/users/01930000-0000-7000-8000-000000000701"]')
    expect(link.attributes("aria-label")).toContain(CLASS_STATS.members[0]!.name)
    expect(link.text()).toContain(CLASS_STATS.members[0]!.name)
    await settle()
    wrapper.unmount()
  })
})
