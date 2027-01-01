/**
 * /me/oj 统一总览状态：server、AtCoder 纯授权、Luogu 历史账号+授权、过期/撤销、未绑定、
 * loading/error/403；只消费 GET /api/oj/sync-overview，不再渲染第二张授权表。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http } from "msw"
import { server } from "@/test/msw/server"
import MeOjPage from "@/pages/me/oj/MeOjPage.vue"
import { ojOverview, pluginAuthorization, problemResponse, json } from "@/test/msw/handlers"
import { useAuthStore } from "@/shared/stores/auth"
const router = vi.hoisted(() => ({ push: vi.fn() }))
vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>()
  return {
    ...actual,
    useRouter: () => ({
      push: router.push,
      replace: vi.fn(),
      currentRoute: { value: { name: "MeOj" } },
    }),
    RouterLink: { props: ["to"], template: '<a :href="String(to)"><slot /></a>' },
  }
})
const mountPage = () =>
  mount(MeOjPage, {
    attachTo: document.body,
    global: {
      stubs: {
        "font-awesome-icon": true,
        AppButton: { template: '<button v-bind="$attrs"><slot /></button>' },
        RouterLink: { props: ["to"], template: '<a :href="String(to)"><slot /></a>' },
      },
    },
  })
const seed = (role: "STUDENT" | "TEACHER" = "STUDENT") => {
  const auth = useAuthStore()
  auth.setSession({
    user: {
      id: "01930000-0000-7000-8000-000000000101",
      username: "s20230001",
      name: "张三",
      role,
      student_id: "2202506853",
      avatar_url: "",
    },
    csrf_token: "a".repeat(64),
    must_change_password: false,
  })
  return auth
}
const account = (username: string, id = "01930000-0000-7000-8000-000000000501") => ({
  id,
  username,
  bound_at: "2026-12-01T02:00:00Z",
})
const sync = (
  status: "NEVER" | "QUEUED" | "RUNNING" | "SUCCEEDED" | "FAILED",
  over: Record<string, unknown> = {},
) => ({
  status,
  last_success_at: status === "SUCCEEDED" ? "2026-12-08T02:00:00Z" : null,
  last_attempt_at: status === "NEVER" ? null : "2026-12-08T01:59:00Z",
  last_finished_at: ["SUCCEEDED", "FAILED"].includes(status) ? "2026-12-08T02:00:00Z" : null,
  pending_full_sync: false,
  needs_rebind: false,
  ...over,
})
const row = (wrapper: ReturnType<typeof mountPage>, platform: string) => {
  const found = wrapper
    .findAll('[data-testid="oj-row"]')
    .find((node) => node.attributes("data-platform") === platform)
  if (!found) throw new Error("missing row " + platform)
  return found
}
const actionIds = (node: ReturnType<typeof row>): string[] =>
  node.findAll("[data-action]").map((button) => button.attributes("data-action") ?? "")
const expectBoundSummary = (
  wrapper: ReturnType<typeof mountPage>,
  bound: number,
  total: number,
): void => {
  const summary = wrapper.get('[data-testid="oj-binding-summary"]')
  expect(summary.attributes("data-bound")).toBe(String(bound))
  expect(summary.attributes("data-total")).toBe(String(total))
}
describe("/me/oj 统一总览状态", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    router.push.mockReset()
    document.body.style.overflow = ""
  })
  it("server 场景：六行按统一顺序渲染，失败人话与计数来自 overview，且只有一个数据请求", async () => {
    seed()
    const legacy = { accounts: 0, plugin: 0, stats: 0 }
    server.use(
      http.get("/api/oj-accounts", () => {
        legacy.accounts += 1
        return json({ items: [] })
      }),
      http.get("/api/plugin-authorizations", () => {
        legacy.plugin += 1
        return json({ items: [] })
      }),
      http.get("/api/users/:id/statistics/platforms", () => {
        legacy.stats += 1
        return json({ items: [] })
      }),
      http.get("/api/oj/sync-overview", () =>
        json(
          ojOverview({
            CODEFORCES: {
              bound: true,
              binding_state: "BOUND",
              account: account("tourist"),
              sync: sync("SUCCEEDED"),
              submission_count: 12,
              actions: ["VIEW_SYNC", "REBIND_ACCOUNT", "UNBIND"],
            },
            NOWCODER: {
              bound: true,
              binding_state: "BOUND",
              account: account("jufe_nc", "01930000-0000-7000-8000-000000000502"),
              sync: sync("FAILED"),
              failure_code: "FETCH_RATE_LIMITED",
              failure_message: "平台限流",
              actions: ["VIEW_SYNC", "REBIND_ACCOUNT", "UNBIND"],
            },
          }),
        ),
      ),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.findAll('[data-testid="oj-row"]')).toHaveLength(6))
    expectBoundSummary(wrapper, 2, 6)
    expect(wrapper.text()).toContain("tourist")
    expect(row(wrapper, "CODEFORCES").get('[data-testid="oj-public-account"]').text()).toBe(
      "@tourist",
    )
    const failure = row(wrapper, "NOWCODER").get('[data-testid="oj-failure"]')
    expect(failure.text().trim().length).toBeGreaterThan(0)
    expect(row(wrapper, "CODEFORCES").find('[data-testid="oj-failure"]').exists()).toBe(false)
    expect(
      wrapper.findAll('[data-testid="oj-row"]').map((n) => n.attributes("data-platform")),
    ).toEqual(["CODEFORCES", "ATCODER", "NOWCODER", "LUOGU", "QOJ", "LEETCODE"])
    expect(wrapper.find('[data-testid="plugin-authorizations-section"]').exists()).toBe(false)
    expect(legacy).toEqual({ accounts: 0, plugin: 0, stats: 0 })
    wrapper.unmount()
  })
  it("AtCoder 纯授权与 Luogu 老账号+授权走同一行骨架；管理授权打开共享详情", async () => {
    seed()
    const atcoderAuth = pluginAuthorization("ATCODER", "ACTIVE", {
      id: "01930000-0000-7000-8000-0000000006b1",
      last_used_at: "2026-12-08T01:00:00Z",
    })
    const luoguAuth = pluginAuthorization("LUOGU", "ACTIVE", {
      id: "01930000-0000-7000-8000-0000000006b2",
    })
    server.use(
      http.get("/api/oj/sync-overview", () =>
        json(
          ojOverview({
            ATCODER: {
              bound: true,
              binding_state: "BOUND",
              authorization: atcoderAuth,
              sync: sync("SUCCEEDED"),
              actions: ["VIEW_SYNC", "MANAGE_AUTHORIZATION", "UNBIND"],
            },
            LUOGU: {
              bound: true,
              binding_state: "BOUND",
              account: account("linxiao_lg", "01930000-0000-7000-8000-000000000503"),
              public_account: "2325422",
              authorization: luoguAuth,
              sync: sync("RUNNING"),
              actions: ["VIEW_SYNC", "MANAGE_AUTHORIZATION", "UNBIND"],
            },
          }),
        ),
      ),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.findAll('[data-testid="oj-row"]')).toHaveLength(6))
    expectBoundSummary(wrapper, 2, 6)
    const atcoder = row(wrapper, "ATCODER")
    expect(atcoder.attributes("data-channel")).toBe("PLUGIN")
    expect(atcoder.get('[data-testid="oj-channel"]').text().trim().length).toBeGreaterThan(0)
    expect(atcoder.get('[data-testid="oj-authorization"]').text()).toContain("12-05 10:00")
    expect(atcoder.get('[data-testid="oj-sync-summary"]').attributes("data-sync-status")).toBe(
      "SUCCEEDED",
    )
    expect(atcoder.get('[data-testid="oj-sync-summary"]').text()).toContain("12-08 10:00")
    expect(atcoder.get('[data-testid="oj-public-hint"]').text()).toBe(
      "主页未显示 · 更新插件并同步一次",
    )
    expect(atcoder.find('[data-testid="oj-public-account"]').exists()).toBe(false)
    expect(atcoder.find('[data-testid="oj-account"]').exists()).toBe(false)
    expect(atcoder.find('[data-testid="oj-note"]').exists()).toBe(false)
    expect(actionIds(atcoder)).toEqual(["VIEW_SYNC", "MANAGE_AUTHORIZATION", "UNBIND"])
    expect(atcoder.find('[data-testid="oj-bind"]').exists()).toBe(false)
    const luogu = row(wrapper, "LUOGU")
    expect(luogu.get('[data-testid="oj-public-account"]').text()).toBe("@2325422")
    expect(luogu.find('[data-testid="oj-public-hint"]').exists()).toBe(false)
    expect(luogu.find('[data-testid="oj-account"]').exists()).toBe(false)
    expect(luogu.find('[data-testid="oj-note"]').exists()).toBe(false)
    expect(luogu.get('[data-testid="oj-authorization"]').text()).toContain("12-05 10:00")
    expect(luogu.get('[data-testid="oj-sync-summary"]').attributes("data-sync-status")).toBe(
      "RUNNING",
    )
    expect(luogu.get('[data-testid="oj-sync-summary"]').text().trim().length).toBeGreaterThan(0)
    expect(actionIds(luogu)).toEqual(actionIds(atcoder))
    await atcoder.find('[data-testid="oj-manage-auth"]').trigger("click")
    await vi.waitFor(() =>
      expect(document.querySelector('[data-testid="oj-auth-dialog"]')).toBeTruthy(),
    )
    const dialog = document.querySelector('[data-testid="oj-auth-dialog"]') as HTMLElement
    expect(dialog.querySelector('[data-testid="auth-detail-platform"]')?.textContent?.trim()).toBe(
      "AtCoder",
    )
    const authStatus = dialog.querySelector('[data-testid="auth-detail-status"]')
    expect(authStatus?.getAttribute("data-status")).toBe("ACTIVE")
    expect(authStatus?.textContent?.trim().length).toBeGreaterThan(0)
    expect(dialog.querySelector('[data-testid="oj-auth-install-link"]')?.getAttribute("href")).toBe(
      "/userscript",
    )
    wrapper.unmount()
  })
  it("历史账号行：LEGACY_ACCOUNT 显示 @xxx 与需重新授权，不显示公开提示与平台说明", async () => {
    seed()
    server.use(
      http.get("/api/oj/sync-overview", () =>
        json(
          ojOverview({
            LUOGU: {
              bound: false,
              binding_state: "LEGACY_ACCOUNT",
              account: account("linxiao_lg", "01930000-0000-7000-8000-000000000503"),
              actions: ["PLUGIN_GUIDE", "UNBIND"],
            },
          }),
        ),
      ),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.findAll('[data-testid="oj-row"]')).toHaveLength(6))
    expectBoundSummary(wrapper, 0, 6)
    const luogu = row(wrapper, "LUOGU")
    const history = luogu.get('[data-testid="oj-account"]').text()
    expect(history).toContain("@linxiao_lg")
    expect(history).toContain("需重新授权")
    expect(history.replace(/\s+/g, " ").trim()).toBe("历史账号 @linxiao_lg · 需重新授权")
    expect(luogu.find('[data-testid="oj-public-account"]').exists()).toBe(false)
    expect(luogu.find('[data-testid="oj-public-hint"]').exists()).toBe(false)
    expect(luogu.find('[data-testid="oj-note"]').exists()).toBe(false)
    expect(actionIds(luogu)).toEqual(["PLUGIN_GUIDE", "UNBIND"])
    wrapper.unmount()
  })
  it("过期、撤销、纯插件未绑定、server 未绑定：状态诚实，动作不越权，如何绑定跳安装页", async () => {
    seed()
    server.use(
      http.get("/api/oj/sync-overview", () =>
        json(
          ojOverview({
            ATCODER: {
              binding_state: "AUTH_EXPIRED",
              authorization: pluginAuthorization("ATCODER", "EXPIRED", {
                id: "01930000-0000-7000-8000-0000000006c1",
              }),
              actions: ["PLUGIN_GUIDE", "MANAGE_AUTHORIZATION", "UNBIND"],
            },
            QOJ: {
              binding_state: "AUTH_REVOKED",
              authorization: pluginAuthorization("QOJ", "REVOKED", {
                id: "01930000-0000-7000-8000-0000000006c2",
              }),
              actions: ["PLUGIN_GUIDE", "MANAGE_AUTHORIZATION", "UNBIND"],
            },
            LUOGU: { actions: ["PLUGIN_GUIDE"] },
          }),
        ),
      ),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.findAll('[data-testid="oj-row"]')).toHaveLength(6))
    expectBoundSummary(wrapper, 0, 6)
    const expired = row(wrapper, "ATCODER")
    const expiredState = expired.get('[data-testid="oj-binding-state"]')
    expect(expiredState.attributes("data-state")).toBe("AUTH_EXPIRED")
    expect(expiredState.text().trim().length).toBeGreaterThan(0)
    expect(expired.get('[data-testid="oj-authorization"]').text()).toContain("12-05 10:00")
    expect(expired.find('[data-testid="oj-bind"]').exists()).toBe(false)
    expect(expired.find('[data-testid="oj-rebind"]').exists()).toBe(false)
    const revoked = row(wrapper, "QOJ")
    const revokedState = revoked.get('[data-testid="oj-binding-state"]')
    expect(revokedState.attributes("data-state")).toBe("AUTH_REVOKED")
    expect(revokedState.text().trim().length).toBeGreaterThan(0)
    expect(revoked.get('[data-testid="oj-authorization"]').text()).toContain("12-06 10:00")
    const unboundPlugin = row(wrapper, "LUOGU")
    expect(actionIds(unboundPlugin)).toEqual(["PLUGIN_GUIDE"])
    expect(unboundPlugin.find('[data-testid="oj-bind"]').exists()).toBe(false)
    await unboundPlugin.find('[data-testid="oj-plugin-guide"]').trigger("click")
    expect(router.push).toHaveBeenCalledWith("/userscript")
    const unboundServer = row(wrapper, "CODEFORCES")
    const unboundState = unboundServer.get('[data-testid="oj-binding-state"]')
    expect(unboundState.attributes("data-state")).toBe("UNBOUND")
    expect(unboundState.text().trim().length).toBeGreaterThan(0)
    expect(actionIds(unboundServer)).toEqual(["BIND_ACCOUNT"])
    wrapper.unmount()
  })
  it("403 显示无权限；首次加载显示 LoadingState；刷新失败保留旧行并显示可重试错误", async () => {
    seed()
    const forbiddenDetail = "教师不能绑定 OJ 账号。"
    server.use(
      http.get("/api/oj/sync-overview", () => problemResponse(403, "FORBIDDEN", forbiddenDetail)),
    )
    const forbidden = mountPage()
    await vi.waitFor(() =>
      expect(forbidden.find('[data-testid="no-permission"]').exists()).toBe(true),
    )
    expect(forbidden.get('[data-testid="no-permission"]').text()).toContain(forbiddenDetail)
    expect(forbidden.find('[data-testid="oj-row"]').exists()).toBe(false)
    forbidden.unmount()
    let calls = 0
    const refreshError = "总览服务暂时不可用"
    let release: (() => void) | null = null
    server.use(
      http.get("/api/oj/sync-overview", async () => {
        calls += 1
        if (calls === 1) {
          await new Promise<void>((resolve) => {
            release = resolve
          })
          return json(
            ojOverview({
              CODEFORCES: {
                bound: true,
                binding_state: "BOUND",
                account: account("tourist"),
                sync: sync("SUCCEEDED"),
                actions: ["VIEW_SYNC", "REBIND_ACCOUNT", "UNBIND"],
              },
            }),
          )
        }
        return problemResponse(500, "INTERNAL", refreshError)
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="loading-state"]').exists()).toBe(true),
    )
    await vi.waitFor(() => expect(release).not.toBeNull())
    release!()
    await vi.waitFor(() => expect(wrapper.findAll('[data-testid="oj-row"]')).toHaveLength(6))
    expect(wrapper.text()).toContain("tourist")
    await wrapper.find('[data-testid="oj-refresh"]').trigger("click")
    await vi.waitFor(() => expect(wrapper.find('[data-testid="error-state"]').exists()).toBe(true))
    expect(wrapper.get('[data-testid="error-state"]').text()).toContain(refreshError)
    expect(wrapper.text()).toContain("tourist")
    wrapper.unmount()
  })
})
