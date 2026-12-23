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
  it("AtCoder 纯插件授权：显示渠道/状态/授权摘要/同步摘要，动作按后端顺序", () => {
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
      },
      submission_count: 30,
      actions: ["VIEW_SYNC", "MANAGE_AUTHORIZATION", "UNBIND"],
    })
    const wrapper = mountRow(row)
    const text = wrapper.text()
    expect(text).toContain("AtCoder")
    expect(text).toContain("插件同步")
    expect(text).toContain("已绑定")
    expect(text).toContain("已生效")
    expect(text).toContain("上次同步 12-08 10:00")
    expect(wrapper.find("[data-testid='oj-account']").exists()).toBe(false)
    expect(actionIds(wrapper)).toEqual(["VIEW_SYNC", "MANAGE_AUTHORIZATION", "UNBIND"])
    expect(wrapper.find('[data-testid="oj-bind"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="oj-rebind"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it("洛谷老账号 + 有效授权：同骨架展示用户名与历史账号说明，不给换绑", () => {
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
      },
      actions: ["VIEW_SYNC", "MANAGE_AUTHORIZATION", "UNBIND"],
    })
    const wrapper = mountRow(row)
    expect(wrapper.text()).toContain("linxiao_lg")
    expect(wrapper.text()).toContain("历史账号，不可用于同步")
    expect(wrapper.text()).toContain("同步中")
    expect(actionIds(wrapper)).toEqual(["VIEW_SYNC", "MANAGE_AUTHORIZATION", "UNBIND"])
    wrapper.unmount()
  })

  it("服务端未绑定只有绑定动作；故障/换绑提示来自视图模型", () => {
    const unbound = mountRow(rowOf("CODEFORCES", { actions: ["BIND_ACCOUNT"] }))
    expect(actionIds(unbound)).toEqual(["BIND_ACCOUNT"])
    expect(unbound.text()).toContain("未绑定")
    unbound.unmount()

    const failed = mountRow(
      rowOf("NOWCODER", {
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
        },
        failure_code: "FETCH_HANDLE_NOT_FOUND",
        failure_message: null,
        actions: ["VIEW_SYNC", "REBIND_ACCOUNT", "UNBIND"],
      }),
    )
    expect(failed.text()).toContain("账号不存在或已改名")
    expect(failed.find("[data-testid='oj-rebind-hint']").exists()).toBe(true)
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
        actions: ["VIEW_SYNC", "MANAGE_AUTHORIZATION", "UNBIND"],
      }),
    )
    const buttons = wrapper.findAll("[data-action]")
    for (const button of buttons) await button.trigger("click")
    expect(wrapper.emitted("action")?.map((call) => call[0])).toEqual([
      "VIEW_SYNC",
      "MANAGE_AUTHORIZATION",
      "UNBIND",
    ])
    wrapper.unmount()
  })

  it("过期/撤销/待授权行如实显示状态且仍给管理授权，不出现账号绑定", () => {
    for (const [effective, state, text] of [
      ["EXPIRED", "AUTH_EXPIRED", "授权已过期"],
      ["REVOKED", "AUTH_REVOKED", "授权已撤销"],
      ["PENDING", "AUTH_PENDING", "待完成授权"],
    ] as const) {
      const wrapper = mountRow(
        rowOf("ATCODER", {
          binding_state: state,
          authorization: pluginAuthorization("ATCODER", effective, {
            id: "01930000-0000-7000-8000-0000000006c" + effective.length,
          }),
          actions: ["PLUGIN_GUIDE", "MANAGE_AUTHORIZATION", "UNBIND"],
        }),
      )
      expect(wrapper.text()).toContain(text)
      expect(actionIds(wrapper)).toEqual(["PLUGIN_GUIDE", "MANAGE_AUTHORIZATION", "UNBIND"])
      expect(wrapper.find('[data-testid="oj-bind"]').exists()).toBe(false)
      wrapper.unmount()
    }
  })
})
