/**
 * 统一平台行：同一骨架渲染所有状态与渠道；动作只按 row.actions 出现并向上抛动作 token。
 */
import { describe, expect, it } from "vitest"
import { mount } from "@vue/test-utils"
import OjSyncPlatformRow from "../OjSyncPlatformRow.vue"
import { toOjSyncRowView } from "../../syncOverviewView"
import { ojOverview, pluginAuthorization } from "@/test/msw/handlers"
import type { OjSyncPlatform } from "../../api"

const ACTIVE_AUTH = pluginAuthorization("ATCODER", "ACTIVE", {
  id: "01930000-0000-7000-8000-0000000006b1",
})

const rowOf = (platform: string, overrides: Record<string, unknown>) => {
  const overview = ojOverview({ [platform]: overrides }) as unknown as {
    items: OjSyncPlatform[]
  }
  const item = overview.items.find((entry) => entry.platform === platform)
  if (!item) throw new Error("missing fixture platform " + platform)
  return toOjSyncRowView(item)
}

const mountRow = (row: ReturnType<typeof rowOf>) =>
  mount(OjSyncPlatformRow, {
    props: { row },
    global: { stubs: { AppButton: { template: '<button v-bind="$attrs"><slot /></button>' } } },
  })

const actionIds = (wrapper: ReturnType<typeof mountRow>): string[] =>
  wrapper.findAll("[data-action]").map((node) => node.attributes("data-action") ?? "")

describe("OjSyncPlatformRow（同一骨架）", () => {
  it("AtCoder 纯插件授权：显示渠道/状态/未公开提示/授权摘要/同步摘要，动作按后端顺序", () => {
    const row = rowOf("ATCODER", {
      bound: true,
      binding_state: "BOUND",
      authorization: ACTIVE_AUTH,
      sync: {
        status: "SUCCEEDED",
        last_success_at: "2026-12-08T02:00:00Z",
        last_attempt_at: "2026-12-08T02:00:00Z",
        last_finished_at: "2026-12-08T02:01:00Z",
        pending_full_sync: false,
        needs_rebind: false,
        interrupted: false,
      },
      submission_count: 30,
      actions: ["VIEW_SYNC", "MANAGE_AUTHORIZATION", "PLUGIN_GUIDE", "UNBIND"],
    })
    const wrapper = mountRow(row)
    const text = wrapper.text()
    expect(text).toContain("AtCoder")
    expect(wrapper.get('[data-testid="oj-row"]').attributes("data-channel")).toBe(row.channel)
    expect(wrapper.get('[data-testid="oj-channel"]').text().trim().length).toBeGreaterThan(0)
    expect(wrapper.get('[data-testid="oj-row"]').attributes("data-bound")).toBe("true")
    expect(wrapper.get('[data-testid="oj-binding-state"]').text().trim().length).toBeGreaterThan(0)
    expect(wrapper.get('[data-testid="oj-public-hint"]').text()).toBe(
      "主页未显示 · 更新插件并同步一次",
    )
    expect(wrapper.find('[data-testid="oj-public-account"]').exists()).toBe(false)
    const authorization = wrapper.get('[data-testid="oj-authorization"]').text()
    expect(authorization).toContain(row.authorizationLine)
    expect(authorization).not.toContain("有效期")
    const syncSummary = wrapper.get('[data-testid="oj-sync-summary"]')
    expect(syncSummary.attributes("data-sync-status")).toBe("SUCCEEDED")
    expect(syncSummary.text()).toContain("12-08 10:00")
    expect(wrapper.find("[data-testid='oj-account']").exists()).toBe(false)
    expect(wrapper.find('[data-testid="oj-note"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="oj-sync-hint"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="oj-failure"]').exists()).toBe(false)
    expect(actionIds(wrapper)).toEqual([
      "VIEW_SYNC",
      "MANAGE_AUTHORIZATION",
      "PLUGIN_GUIDE",
      "UNBIND",
    ])
    expect(wrapper.get('[data-testid="oj-plugin-guide"]').text()).toBe("如何同步")
    expect(wrapper.find('[data-testid="oj-bind"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="oj-rebind"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it("洛谷老账号 + 有效授权：显示更新插件提示，不把历史账号当公开账号，不给换绑", () => {
    const row = rowOf("LUOGU", {
      bound: true,
      binding_state: "BOUND",
      account: {
        id: "01930000-0000-7000-8000-000000000503",
        username: "linxiao_lg",
        bound_at: "2026-09-05T00:00:00Z",
      },
      authorization: pluginAuthorization("LUOGU", "ACTIVE", {
        id: "01930000-0000-7000-8000-0000000006b2",
      }),
      sync: {
        status: "RUNNING",
        last_success_at: null,
        last_attempt_at: "2026-12-09T01:00:00Z",
        last_finished_at: null,
        pending_full_sync: false,
        needs_rebind: false,
        interrupted: false,
      },
      actions: ["VIEW_SYNC", "MANAGE_AUTHORIZATION", "PLUGIN_GUIDE", "UNBIND"],
    })
    const wrapper = mountRow(row)
    expect(wrapper.get('[data-testid="oj-public-hint"]').text()).toBe(row.publicAccountHint)
    expect(wrapper.find('[data-testid="oj-public-account"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="oj-account"]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain("linxiao_lg")
    expect(wrapper.find('[data-testid="oj-note"]').exists()).toBe(false)
    const syncSummary = wrapper.get('[data-testid="oj-sync-summary"]')
    expect(syncSummary.attributes("data-sync-status")).toBe("RUNNING")
    expect(syncSummary.text().trim().length).toBeGreaterThan(0)
    expect(actionIds(wrapper)).toEqual([
      "VIEW_SYNC",
      "MANAGE_AUTHORIZATION",
      "PLUGIN_GUIDE",
      "UNBIND",
    ])
    wrapper.unmount()
  })

  it("已记录公开账号：插件与服务端都在标题行显示 @handle，不显示提示/历史账号/说明", () => {
    const pluginRow = rowOf("LUOGU", {
      bound: true,
      binding_state: "BOUND",
      account: {
        id: "01930000-0000-7000-8000-000000000503",
        username: "linxiao_lg",
        bound_at: "2026-09-05T00:00:00Z",
      },
      public_account: "2325422",
      authorization: pluginAuthorization("LUOGU", "ACTIVE", {
        id: "01930000-0000-7000-8000-0000000006b2",
      }),
      actions: ["VIEW_SYNC", "MANAGE_AUTHORIZATION", "PLUGIN_GUIDE", "UNBIND"],
    })
    const plugin = mountRow(pluginRow)
    expect(plugin.get('[data-testid="oj-public-account"]').text()).toBe("@2325422")
    expect(plugin.find('[data-testid="oj-public-hint"]').exists()).toBe(false)
    expect(plugin.find('[data-testid="oj-account"]').exists()).toBe(false)
    expect(plugin.text()).not.toContain("linxiao_lg")
    expect(plugin.find('[data-testid="oj-note"]').exists()).toBe(false)
    plugin.unmount()

    const serverRow = rowOf("CODEFORCES", {
      bound: true,
      binding_state: "BOUND",
      account: {
        id: "01930000-0000-7000-8000-000000000501",
        username: "tourist",
        bound_at: "2026-12-01T02:00:00Z",
      },
      actions: ["VIEW_SYNC", "REBIND_ACCOUNT", "UNBIND"],
    })
    const server = mountRow(serverRow)
    expect(server.get('[data-testid="oj-public-account"]').text()).toBe("@tourist")
    expect(server.find('[data-testid="oj-public-hint"]').exists()).toBe(false)
    expect(server.find('[data-testid="oj-account"]').exists()).toBe(false)
    expect(server.find('[data-testid="oj-note"]').exists()).toBe(false)
    server.unmount()
  })

  it("历史账号行：未绑定插件显示 @xxx 与需重新授权，不显示公开提示与平台说明", () => {
    const row = rowOf("LUOGU", {
      binding_state: "LEGACY_ACCOUNT",
      account: {
        id: "01930000-0000-7000-8000-000000000503",
        username: "linxiao_lg",
        bound_at: "2026-09-05T00:00:00Z",
      },
      actions: ["PLUGIN_GUIDE", "UNBIND"],
    })
    const wrapper = mountRow(row)
    const account = wrapper.get('[data-testid="oj-account"]').text()
    expect(account).toContain("@linxiao_lg")
    expect(account).toContain("需重新授权")
    expect(account.replace(/\s+/g, " ").trim()).toBe("历史账号 @linxiao_lg · 需重新授权")
    expect(wrapper.find('[data-testid="oj-public-account"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="oj-public-hint"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="oj-note"]').exists()).toBe(false)
    expect(actionIds(wrapper)).toEqual(["PLUGIN_GUIDE", "UNBIND"])
    expect(wrapper.get('[data-testid="oj-plugin-guide"]').text()).toBe("如何绑定")
    wrapper.unmount()
  })

  it("服务端未绑定只有绑定动作且显示平台说明；故障/换绑提示来自视图模型", () => {
    const unboundRow = rowOf("CODEFORCES", { actions: ["BIND_ACCOUNT"] })
    const unbound = mountRow(unboundRow)
    expect(actionIds(unbound)).toEqual(["BIND_ACCOUNT"])
    expect(unbound.get('[data-testid="oj-row"]').attributes("data-bound")).toBe("false")
    expect(unbound.get('[data-testid="oj-binding-state"]').text().trim().length).toBeGreaterThan(0)
    expect(unbound.get('[data-testid="oj-binding-state"]').text()).toBe(unboundRow.stateText)
    expect(unbound.get('[data-testid="oj-note"]').text()).toBe(unboundRow.description)
    unbound.unmount()

    const failedRow = rowOf("NOWCODER", {
      bound: true,
      binding_state: "BOUND",
      account: {
        id: "01930000-0000-7000-8000-000000000504",
        username: "jufe_lx_nc",
        bound_at: "2026-09-04T00:00:00Z",
      },
      sync: {
        status: "FAILED",
        last_success_at: null,
        last_attempt_at: "2026-12-09T01:00:00Z",
        last_finished_at: "2026-12-09T01:00:10Z",
        pending_full_sync: false,
        needs_rebind: true,
        interrupted: false,
      },
      failure_code: "FETCH_HANDLE_NOT_FOUND",
      failure_message: null,
      actions: ["VIEW_SYNC", "REBIND_ACCOUNT", "UNBIND"],
    })
    const failed = mountRow(failedRow)
    expect(failed.get('[data-testid="oj-public-account"]').text()).toBe("@jufe_lx_nc")
    expect(failed.get('[data-testid="oj-failure"]').text()).toBe(failedRow.failureText)
    expect(failed.find("[data-testid='oj-rebind-hint']").exists()).toBe(true)
    expect(failed.find('[data-testid="oj-sync-hint"]').exists()).toBe(false)
    expect(failed.find('[data-testid="oj-note"]').exists()).toBe(false)
    failed.unmount()
  })

  it("同步中断显示中性提示行，不显示红色失败；真失败只显示红色失败", () => {
    const interrupted = mountRow(
      rowOf("LUOGU", {
        bound: true,
        binding_state: "BOUND",
        authorization: pluginAuthorization("LUOGU", "ACTIVE", {
          id: "01930000-0000-7000-8000-0000000006b4",
        }),
        sync: {
          status: "SUCCEEDED",
          last_success_at: "2026-12-08T02:00:00Z",
          last_attempt_at: "2026-12-09T01:00:00Z",
          last_finished_at: "2026-12-09T01:05:00Z",
          pending_full_sync: false,
          needs_rebind: false,
          interrupted: true,
        },
        failure_code: null,
        failure_message: null,
        actions: ["VIEW_SYNC", "MANAGE_AUTHORIZATION", "PLUGIN_GUIDE", "UNBIND"],
      }),
    )
    expect(interrupted.get('[data-testid="oj-sync-hint"]').text()).toBe(
      "上次同步未完成，不影响授权；下次打开洛谷页面时，如已开启自动同步且到达设定间隔，插件会自动同步；也可在插件面板点「同步」立即继续。",
    )
    expect(interrupted.find('[data-testid="oj-failure"]').exists()).toBe(false)
    interrupted.unmount()

    const failed = mountRow(
      rowOf("ATCODER", {
        bound: true,
        binding_state: "BOUND",
        authorization: ACTIVE_AUTH,
        sync: {
          status: "FAILED",
          last_success_at: "2026-12-07T02:00:00Z",
          last_attempt_at: "2026-12-09T01:00:00Z",
          last_finished_at: "2026-12-09T01:00:30Z",
          pending_full_sync: false,
          needs_rebind: false,
          interrupted: false,
        },
        failure_code: "restart_exceeded",
        failure_message: null,
        actions: ["VIEW_SYNC", "MANAGE_AUTHORIZATION", "PLUGIN_GUIDE", "UNBIND"],
      }),
    )
    expect(failed.get('[data-testid="oj-failure"]').text()).toBe(
      "页面变化过于频繁，本轮同步已停止；请稍后重试，或在插件面板点「同步」重试。",
    )
    expect(failed.find('[data-testid="oj-sync-hint"]').exists()).toBe(false)
    failed.unmount()
  })

  it("点击动作只抛出该动作的 token，不自行请求或改状态", async () => {
    const wrapper = mountRow(
      rowOf("QOJ", {
        bound: true,
        binding_state: "BOUND",
        authorization: pluginAuthorization("QOJ", "ACTIVE", {
          id: "01930000-0000-7000-8000-0000000006b3",
        }),
        submission_count: 4,
        actions: ["VIEW_SYNC", "MANAGE_AUTHORIZATION", "PLUGIN_GUIDE", "UNBIND"],
      }),
    )
    const buttons = wrapper.findAll("[data-action]")
    for (const button of buttons) await button.trigger("click")
    expect(wrapper.emitted("action")?.map((call) => call[0])).toEqual([
      "VIEW_SYNC",
      "MANAGE_AUTHORIZATION",
      "PLUGIN_GUIDE",
      "UNBIND",
    ])
    wrapper.unmount()
  })

  it("过期/撤销/待授权行如实显示状态且仍给管理授权，不出现账号绑定", () => {
    for (const [effective, state] of [
      ["EXPIRED", "AUTH_EXPIRED"],
      ["REVOKED", "AUTH_REVOKED"],
      ["PENDING", "AUTH_PENDING"],
    ] as const) {
      const row = rowOf("ATCODER", {
        binding_state: state,
        authorization: pluginAuthorization("ATCODER", effective, {
          id: "01930000-0000-7000-8000-0000000006c" + effective.length,
        }),
        actions: ["PLUGIN_GUIDE", "MANAGE_AUTHORIZATION", "UNBIND"],
      })
      const wrapper = mountRow(row)
      const bindingState = wrapper.get('[data-testid="oj-binding-state"]')
      expect(bindingState.text()).toBe(row.stateText)
      expect(bindingState.text().trim().length).toBeGreaterThan(0)
      expect(actionIds(wrapper)).toEqual(["PLUGIN_GUIDE", "MANAGE_AUTHORIZATION", "UNBIND"])
      expect(wrapper.find('[data-testid="oj-bind"]').exists()).toBe(false)
      wrapper.unmount()
    }
  })
})
