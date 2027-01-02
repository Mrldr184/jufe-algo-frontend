/**
 * /me/oj 授权管理弹层：共用授权详情（无有效期），连接/重新授权步骤完整且区分领取码与授权。
 */
import { describe, expect, it } from "vitest"
import { mount } from "@vue/test-utils"
import OjAuthorizationDialog from "../OjAuthorizationDialog.vue"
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
  mount(OjAuthorizationDialog, {
    props: { open: true, row },
    global: {
      stubs: {
        AppModal: { template: '<div><slot /><slot name="footer" /></div>' },
        AppButton: { template: '<button v-bind="$attrs"><slot /></button>' },
        RouterLink: { props: ["to"], template: '<a :href="String(to)"><slot /></a>' },
      },
    },
  })

describe("OjAuthorizationDialog", () => {
  it("展示永久有效说明与统一连接步骤，区分领取码和授权，说明撤销与解绑", async () => {
    const row = rowOf("ATCODER", {
      bound: true,
      binding_state: "BOUND",
      authorization: pluginAuthorization("ATCODER", "ACTIVE", {
        expires_at: "2099-12-05T02:00:00Z",
      }),
      actions: ["VIEW_SYNC", "MANAGE_AUTHORIZATION", "PLUGIN_GUIDE", "UNBIND"],
    })
    const wrapper = mountDialog(row)
    expect(wrapper.find('[data-testid="oj-auth-dialog"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="auth-detail-permanent"]').text()).toBe(
      "授权一直有效，直到你撤销或解绑",
    )
    const guide = wrapper.get('[data-testid="oj-auth-guide"]').text()
    expect(guide).toContain("打开并登录对应 OJ 页面")
    expect(guide).toContain("JUFE 同步")
    expect(guide).toContain("连接 JUFE Algo")
    expect(guide).toContain("发起授权")
    expect(guide).toContain("领取码 2 分钟内有效")
    expect(guide).toContain("已同步的数据仍保留")
    expect(guide).toContain("解绑")
    expect(wrapper.text()).not.toContain("有效期")
    expect(wrapper.text()).not.toContain("2099")
    expect(wrapper.get('[data-testid="oj-auth-install-link"]').attributes("href")).toBe(
      "/userscript",
    )
    await wrapper.get('[data-testid="revoke-auth"]').trigger("click")
    expect(wrapper.emitted("revoke")?.[0]?.[0]).toBe("01930000-0000-7000-8000-0000000006a1")
    wrapper.unmount()
  })

  it("平台没有授权记录时仍给出连接步骤与安装说明", () => {
    const row = rowOf("LUOGU", { actions: ["PLUGIN_GUIDE"] })
    const wrapper = mountDialog(row)
    expect(wrapper.find('[data-testid="oj-auth-empty"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="oj-auth-guide"]').text()).toContain("领取码 2 分钟内有效")
    wrapper.unmount()
  })
})
