/**
 * 后台「枫零基金」（/dashboard/foundation）：管理员才看得到台账。
 *
 * 路由守卫已挡住非管理员（guards.test.ts），本页仍要自己兜底 NoPermission
 * （入口隐藏 ≠ 权限，见 AGENTS.md 3.2）；这里锁的是「非管理员不暴露任何台账数据」。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import AdminFoundationPage from "@/pages/admin/foundation/AdminFoundationPage.vue"
import { useAuthStore } from "@/shared/stores/auth"
import { DEMO_EXPENSES, DEMO_SPONSORS, displayName } from "@/features/foundation"

vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>()
  return {
    ...actual,
    RouterLink: { props: ["to"], template: "<a><slot /></a>" },
  }
})

const mountPage = () =>
  mount(AdminFoundationPage, {
    global: {
      stubs: {
        "font-awesome-icon": true,
        RouterLink: { props: ["to"], template: "<a><slot /></a>" },
      },
    },
  })

const signIn = (role: "STUDENT" | "TEACHER" | "ASSISTANT" | "ADMIN") => {
  useAuthStore().setSession({
    user: {
      id: "01930000-0000-7000-8000-000000000001",
      username: "s20230001",
      name: "张三",
      role,
      student_id: null,
      avatar_url: "",
    },
    csrf_token: "a".repeat(64),
    must_change_password: false,
  })
}

describe("后台枫零基金（/dashboard/foundation）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it("非管理员：兜底 NoPermission，不暴露台账数据", async () => {
    signIn("STUDENT")
    const wrapper = mountPage()
    expect(wrapper.find('[data-testid="no-permission"]').exists()).toBe(true)
    // 台账记录一条都不出现（入口隐藏 ≠ 权限，页面自己兜底）
    expect(wrapper.text()).not.toContain(DEMO_SPONSORS[0]?.name ?? "__none__")
    expect(wrapper.text()).not.toContain(DEMO_EXPENSES[0]?.description ?? "__none__")
    wrapper.unmount()
  })

  it("管理员：展示赞助与支出台账，匿名赞助不露真名", async () => {
    signIn("ADMIN")
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain(displayName(DEMO_SPONSORS[0]!)))
    expect(wrapper.find('[data-testid="no-permission"]').exists()).toBe(false)
    for (const item of DEMO_SPONSORS) {
      expect(wrapper.text()).toContain(displayName(item))
    }
    for (const item of DEMO_EXPENSES) {
      expect(wrapper.text()).toContain(item.description)
    }
    wrapper.unmount()
  })
})
