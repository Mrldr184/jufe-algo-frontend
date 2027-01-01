/**
 * 个人主页 OJ 账号卡：有效账号边界、编码与去重、本人管理入口的角色规则、
 * 不渲染契约之外的同步/授权运维字段。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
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

const waitForProfile = async (wrapper: ReturnType<typeof mountPage>): Promise<void> => {
  await vi.waitFor(() =>
    expect(wrapper.get('[data-testid="crumb-current"]').text()).toContain(String(USER_DETAIL.name)),
  )
}

describe("个人主页 OJ 账号卡 · 边界与角色", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    routerState.params.id = USER_DETAIL.id
  })

  it("只渲染可安全跳转的账号：64 字符可跳、65 字符与非法平台规则被过滤；同平台保留首条有效并编码 handle", async () => {
    signIn("STUDENT", "01930000-0000-7000-8000-000000000102")
    const longHandle = "a".repeat(64)
    serveDetail({
      ...USER_DETAIL,
      oj_accounts: [
        { platform: "QOJ", username: "a/b?c#d" },
        { platform: "LUOGU", username: "not_numeric" },
        { platform: "LUOGU", username: "12345" },
        { platform: "CODEFORCES", username: longHandle },
        { platform: "ATCODER", username: "alice" },
        { platform: "ATCODER", username: "bob" },
        { platform: "NOWCODER", username: "1".repeat(65) },
        { platform: "LEETCODE", username: "bad/name" },
      ],
    })
    const wrapper = mountPage()
    await waitForProfile(wrapper)
    const links = wrapper.findAll('a[target="_blank"]')
    expect(links.map((link) => link.attributes("href"))).toEqual([
      "https://codeforces.com/profile/" + longHandle,
      "https://atcoder.jp/users/alice",
      "https://www.luogu.com.cn/user/12345",
      "https://qoj.ac/user/profile/a%2Fb%3Fc%23d",
    ])
    for (const link of links) {
      expect(link.attributes("target")).toBe("_blank")
      expect(link.attributes("rel")?.split(/\s+/).sort()).toEqual(["noopener", "noreferrer"])
      const label = link.attributes("aria-label") ?? ""
      expect(label).toContain(USER_DETAIL.name)
      expect(label.length).toBeGreaterThan(USER_DETAIL.name.length)
    }
    expect(wrapper.text()).not.toContain("not_numeric")
    expect(wrapper.text()).not.toContain("bad/name")
    expect(wrapper.text()).toContain("@alice")
    expect(wrapper.text()).not.toContain("@bob")
    expect(links[3]!.attributes("title")).toContain("@a/b?c#d")
    wrapper.unmount()
  })

  it("查看他人主页不显示管理入口；本人学生 / 管理员可管理；本人教师不可管理", async () => {
    signIn("STUDENT", "01930000-0000-7000-8000-000000000102")
    serveDetail(USER_DETAIL)
    let wrapper = mountPage()
    await waitForProfile(wrapper)
    expect(wrapper.find('a[href="/me/oj"]').exists()).toBe(false)
    wrapper.unmount()

    signIn("STUDENT", USER_DETAIL.id)
    serveDetail(USER_DETAIL)
    wrapper = mountPage()
    await waitForProfile(wrapper)
    expect(wrapper.find('a[href="/me/oj"]').exists()).toBe(true)
    wrapper.unmount()

    signIn("ADMIN", USER_DETAIL.id)
    serveDetail({ ...USER_DETAIL, role: "ADMIN", oj_accounts: [] })
    wrapper = mountPage()
    await waitForProfile(wrapper)
    expect(wrapper.find('a[href="/me/oj"]').exists()).toBe(true)
    wrapper.unmount()

    signIn("TEACHER", USER_DETAIL.id)
    serveDetail({ ...USER_DETAIL, role: "TEACHER", oj_accounts: [] })
    wrapper = mountPage()
    await waitForProfile(wrapper)
    expect(wrapper.find('a[href="/me/oj"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it("详情里多带的同步/授权运维字段与账号多余字段不会渲染到页面", async () => {
    signIn("STUDENT", "01930000-0000-7000-8000-000000000102")
    serveDetail({
      ...USER_DETAIL,
      last_error: "LEAK-TOP-ERROR",
      last_success_at: "LEAK-TOP-TIME",
      binding_version: 42,
      oj_accounts: [
        {
          platform: "QOJ",
          username: "qoj_user",
          binding_version: 7,
          expires_at: "LEAK-ACCOUNT-EXPIRY",
          status: "LEAK-ACCOUNT-STATUS",
        },
      ],
    })
    const wrapper = mountPage()
    await waitForProfile(wrapper)
    expect(wrapper.find('a[href="https://qoj.ac/user/profile/qoj_user"]').exists()).toBe(true)
    const rendered = wrapper.html()
    for (const leaked of [
      "LEAK-TOP-ERROR",
      "LEAK-TOP-TIME",
      "LEAK-ACCOUNT-EXPIRY",
      "LEAK-ACCOUNT-STATUS",
      "binding_version",
    ]) {
      expect(rendered).not.toContain(leaked)
    }
    wrapper.unmount()
  })
})
