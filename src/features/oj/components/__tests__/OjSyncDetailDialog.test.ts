/**
 * 同步详情弹层：中断/撤销用中性说明与最近尝试时间；真失败才显示红色原因与错误码。
 */
import { describe, expect, it } from "vitest"
import { mount } from "@vue/test-utils"
import OjSyncDetailDialog from "../OjSyncDetailDialog.vue"
import { toOjSyncRowView } from "../../syncOverviewView"
import { ojOverview, pluginAuthorization } from "@/test/msw/handlers"
import type { OjSyncPlatform } from "../../api"

const rowOf = (platform: string, overrides: Record<string, unknown>) => {
  const overview = ojOverview({ [platform]: overrides }) as unknown as {
    items: OjSyncPlatform[]
  }
  const item = overview.items.find((entry) => entry.platform === platform)
  if (!item) throw new Error("missing fixture platform " + platform)
  return toOjSyncRowView(item)
}

const mountDialog = (row: ReturnType<typeof rowOf>) =>
  mount(OjSyncDetailDialog, {
    props: { open: true, row },
    global: {
      stubs: {
        AppModal: { template: '<div><slot /><slot name="footer" /></div>' },
        AppButton: { template: '<button v-bind="$attrs"><slot /></button>' },
      },
    },
  })

describe("OjSyncDetailDialog", () => {
  it("中断：显示中性说明与最近尝试时间，无失败块与错误码", () => {
    const row = rowOf("LUOGU", {
      bound: true,
      binding_state: "BOUND",
      authorization: pluginAuthorization("LUOGU", "ACTIVE"),
      sync: {
        status: "NEVER",
        last_success_at: null,
        last_attempt_at: "2026-12-09T01:00:00Z",
        last_finished_at: "2026-12-09T01:05:00Z",
        pending_full_sync: false,
        needs_rebind: false,
        interrupted: true,
      },
      failure_code: null,
      failure_message: null,
      actions: ["VIEW_SYNC", "MANAGE_AUTHORIZATION", "PLUGIN_GUIDE", "UNBIND"],
    })
    const wrapper = mountDialog(row)
    expect(wrapper.get('[data-testid="sync-detail-hint"]').text()).toBe(
      "上次同步未完成，不影响授权；下次打开洛谷页面时，如已开启自动同步且到达设定间隔，插件会自动同步；也可在插件面板点「同步」立即继续。",
    )
    expect(wrapper.get('[data-testid="sync-detail-last-attempt"]').text()).toContain("12-09 09:00")
    expect(wrapper.find('[data-testid="sync-error"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="sync-detail-code"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it("授权撤销：显示中性说明，不显示失败块", () => {
    const row = rowOf("QOJ", {
      bound: false,
      binding_state: "AUTH_REVOKED",
      authorization: pluginAuthorization("QOJ", "REVOKED", {
        status: "REVOKED",
        revoked_at: "2026-12-06T02:00:00Z",
      }),
      sync: {
        status: "SUCCEEDED",
        last_success_at: "2026-12-05T01:00:00Z",
        last_attempt_at: "2026-12-06T02:00:00Z",
        last_finished_at: "2026-12-06T02:00:01Z",
        pending_full_sync: false,
        needs_rebind: false,
        interrupted: true,
      },
      failure_code: null,
      failure_message: null,
      actions: ["VIEW_SYNC", "MANAGE_AUTHORIZATION", "PLUGIN_GUIDE", "UNBIND"],
    })
    const wrapper = mountDialog(row)
    expect(wrapper.get('[data-testid="sync-detail-hint"]').text()).toBe(
      "授权已撤销，同步已停止；重新连接即可恢复，已同步数据保留。",
    )
    expect(wrapper.find('[data-testid="sync-error"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it("真失败：显示红色原因与错误码，无中性说明", () => {
    const row = rowOf("ATCODER", {
      bound: true,
      binding_state: "BOUND",
      authorization: pluginAuthorization("ATCODER", "ACTIVE"),
      sync: {
        status: "FAILED",
        last_success_at: "2026-12-07T02:00:00Z",
        last_attempt_at: "2026-12-09T01:00:00Z",
        last_finished_at: "2026-12-09T01:00:30Z",
        pending_full_sync: false,
        needs_rebind: false,
        interrupted: false,
      },
      failure_code: "page_limit",
      failure_message: null,
      actions: ["VIEW_SYNC", "MANAGE_AUTHORIZATION", "PLUGIN_GUIDE", "UNBIND"],
    })
    const wrapper = mountDialog(row)
    expect(wrapper.get('[data-testid="sync-error"]').text()).toContain(
      "同步数据量超过单次上限，已保留已上传的数据；请稍后重试或联系管理员。",
    )
    expect(wrapper.get('[data-testid="sync-detail-code"]').text()).toContain("page_limit")
    expect(wrapper.find('[data-testid="sync-detail-hint"]').exists()).toBe(false)
    wrapper.unmount()
  })
})
