/**
 * 用户主页 OJ 账号卡：平台链接、新窗口安全属性、空态与本人管理入口、隐私边界。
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

const serveUserDetail = (detail: unknown): void => {
  server.use(http.get("/api/users/:id", () => json(detail)))
}

const waitForProfile = async (wrapper: ReturnType<typeof mountPage>): Promise<void> => {
  await vi.waitFor(() =>
    expect(wrapper.get("[data-testid='crumb-current']").text()).toContain(USER_DETAIL.name),
  )
}

describe("他人主页 · OJ 平台跳转", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    routerState.params = { id: USER_DETAIL.id }
    signIn("STUDENT", "01930000-0000-7000-8000-000000000102")
  })

  it("显示六个平台的外链：正确 href、新窗口、noopener noreferrer 与可读名称", async () => {
    let ojAccountCalls = 0
    let overviewCalls = 0
    server.use(
      http.get("/api/oj-accounts", () => {
        ojAccountCalls += 1
        return json([])
      }),
      http.get("/api/oj/sync-overview", () => {
        overviewCalls += 1
        return json({})
      }),
    )
    serveUserDetail({
      ...USER_DETAIL,
      oj_accounts: [
        { platform: "QOJ", username: "qoj_user" },
        { platform: "CODEFORCES", username: "Tourist" },
        { platform: "NOWCODER", username: "123456" },
        { platform: "LEETCODE", username: "lee_code-1" },
        { platform: "ATCODER", username: "chokudai" },
        { platform: "LUOGU", username: "12345" },
      ],
    })
    const wrapper = mountPage()
    await waitForProfile(wrapper)
    const links = wrapper.findAll('a[target="_blank"]')
    // 规范顺序统一为 CODEFORCES, ATCODER, NOWCODER, LUOGU, QOJ, LEETCODE
    expect(links.map((link) => link.attributes("href"))).toEqual([
      "https://codeforces.com/profile/Tourist",
      "https://atcoder.jp/users/chokudai",
      "https://ac.nowcoder.com/acm/contest/profile/123456",
      "https://www.luogu.com.cn/user/12345",
      "https://qoj.ac/user/profile/qoj_user",
      "https://leetcode.cn/u/lee_code-1/",
    ])
    for (const link of links) {
      expect(link.attributes("target")).toBe("_blank")
      expect(link.attributes("rel")?.split(/\s+/).sort()).toEqual(["noopener", "noreferrer"])
      const label = link.attributes("aria-label") ?? ""
      expect(label).toContain(USER_DETAIL.name)
      expect(label.length).toBeGreaterThan(USER_DETAIL.name.length)
    }
    expect(links[0]!.attributes("data-platform")).toBe("CODEFORCES")
    expect(links[0]!.attributes("aria-label")).toContain("CodeForces")
    expect(links[0]!.text()).toContain("CodeForces")
    expect(links[0]!.text()).toContain("@Tourist")
    expect(links[0]!.attributes("title")).toContain("@Tourist")
    expect(links[1]!.attributes("data-platform")).toBe("ATCODER")
    expect(links[1]!.attributes("aria-label")).toContain("AtCoder")
    expect(links[1]!.attributes("aria-label")).toContain(USER_DETAIL.name)
    // 普通学生看他人主页：仍不显示学号
    expect(wrapper.text()).not.toContain(USER_DETAIL.student_id)
    // 主页只消费用户详情的 oj_accounts，不另拉 OJ 绑定/总览
    expect(ojAccountCalls).toBe(0)
    expect(overviewCalls).toBe(0)
    wrapper.unmount()
  })

  it("无可用账号：保留 OJ 账号卡与空态，不渲染外链、不给查看者管理入口", async () => {
    serveUserDetail({ ...USER_DETAIL, oj_accounts: [] })
    const wrapper = mountPage()
    await waitForProfile(wrapper)
    const card = wrapper.find('[data-testid="user-oj-card"]')
    expect(card.exists()).toBe(true)
    expect(wrapper.findAll('a[target="_blank"]')).toHaveLength(0)
    expect(card.find('[data-testid="empty-state"]').exists()).toBe(true)
    expect(wrapper.find('a[href="/me/oj"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it("滚动发布时响应缺 oj_accounts：卡片保留空态且不渲染外链", async () => {
    const detail = { ...USER_DETAIL } as Record<string, unknown>
    delete detail.oj_accounts
    serveUserDetail(detail)
    const wrapper = mountPage()
    await waitForProfile(wrapper)
    expect(wrapper.find('[data-testid="user-oj-card"]').exists()).toBe(true)
    expect(wrapper.findAll('a[target="_blank"]')).toHaveLength(0)
    wrapper.unmount()
  })

  it("无效平台或不可构造的 handle 被跳过，只保留可跳转的平台", async () => {
    serveUserDetail({
      ...USER_DETAIL,
      oj_accounts: [
        { platform: "CODEFORCES", username: "tourist" },
        { platform: "NOWCODER", username: "not-a-uid" },
        { platform: "LUOGU", username: "luogu_name" },
        { platform: "LEETCODE", username: "bad/name" },
        { platform: "QOJ", username: "   " },
        { platform: "ATLASSIAN", username: "wat" },
      ],
    })
    const wrapper = mountPage()
    await waitForProfile(wrapper)
    const links = wrapper.findAll('a[target="_blank"]')
    expect(links).toHaveLength(1)
    expect(links[0]!.attributes("href")).toBe("https://codeforces.com/profile/tourist")
    wrapper.unmount()
  })

  it("本人（非教师）在自己的主页有管理 OJ 账号入口", async () => {
    signIn("STUDENT", USER_DETAIL.id)
    serveUserDetail({ ...USER_DETAIL, oj_accounts: [] })
    const wrapper = mountPage()
    await waitForProfile(wrapper)
    const manage = wrapper.find('a[href="/me/oj"]')
    expect(manage.exists()).toBe(true)
    expect(manage.text().trim().length).toBeGreaterThan(0)
    wrapper.unmount()
  })

  it("本人是教师：没有 OJ 账号也不显示管理 OJ 入口", async () => {
    signIn("TEACHER", USER_DETAIL.id)
    serveUserDetail({ ...USER_DETAIL, role: "TEACHER", oj_accounts: [] })
    const wrapper = mountPage()
    await waitForProfile(wrapper)
    expect(wrapper.find('[data-testid="user-oj-card"] [data-testid="empty-state"]').exists()).toBe(
      true,
    )
    expect(wrapper.find('a[href="/me/oj"]').exists()).toBe(false)
    wrapper.unmount()
  })
})
