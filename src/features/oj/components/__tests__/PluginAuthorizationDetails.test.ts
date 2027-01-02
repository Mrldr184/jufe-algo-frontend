/**
 * 共享授权详情：状态只看服务端 effective_status，设备授权永久有效、不展示有效期；
 * 撤销动作只由未撤销的授权提供。
 */
import { describe, expect, it } from "vitest"
import { mount } from "@vue/test-utils"
import PluginAuthorizationDetails from "../PluginAuthorizationDetails.vue"
import { pluginAuthorization } from "@/test/msw/handlers"
import { platformLabelOf } from "@/shared/utils/platform"
import type { PluginAuthorization } from "../../api"

const auth = (over: Record<string, unknown> = {}): PluginAuthorization =>
  pluginAuthorization("LUOGU", "ACTIVE", over) as unknown as PluginAuthorization

describe("PluginAuthorizationDetails", () => {
  it("展示平台、范围、创建/上次使用/插件版本与永久说明，不展示历史有效期", () => {
    const wrapper = mount(PluginAuthorizationDetails, {
      props: {
        authorization: auth({
          expires_at: "2099-12-05T02:00:00Z",
          last_used_at: "2026-11-30T01:00:00Z",
          client_version: "0.1.5",
        }),
      },
    })
    expect(wrapper.get('[data-testid="auth-detail-platform"]').text()).toBe(
      platformLabelOf("LUOGU"),
    )
    const status = wrapper.get('[data-testid="auth-detail-status"]')
    expect(status.attributes("data-status")).toBe("ACTIVE")
    expect(status.text()).toBe("已生效")
    expect(wrapper.get('[data-testid="auth-detail-permanent"]').text()).toBe(
      "授权一直有效，直到你撤销或解绑",
    )
    const scope = wrapper.get('[data-testid="auth-detail-scope"]').text()
    expect(scope).toContain("oj.sync")
    expect(scope).toContain("同步提交记录")
    expect(wrapper.get('[data-testid="auth-detail-created"]').text()).toContain("12-05 10:00")
    expect(wrapper.get('[data-testid="auth-detail-last-used"]').text()).toContain("11-30 09:00")
    expect(wrapper.get('[data-testid="auth-detail-client"]').text()).toBe("0.1.5")
    expect(wrapper.find('[data-testid="auth-detail-revoked-at"]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain("有效期")
    expect(wrapper.text()).not.toContain("2099")
    expect(wrapper.find('[data-testid="revoke-auth"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it("历史 EXPIRED 兜底显示已失效与重新连接提示，不展示永久说明、有效期与撤销按钮", () => {
    const wrapper = mount(PluginAuthorizationDetails, {
      props: {
        authorization: auth({
          status: "ACTIVE",
          effective_status: "EXPIRED",
          expires_at: "2026-12-01T00:00:00Z",
          last_used_at: "2026-11-30T01:00:00Z",
        }),
      },
    })
    const status = wrapper.get('[data-testid="auth-detail-status"]')
    expect(status.attributes("data-status")).toBe("EXPIRED")
    expect(status.text()).toBe("已失效")
    expect(wrapper.get('[data-testid="auth-detail-expired-note"]').text()).toBe(
      "授权已失效，请重新连接授权。",
    )
    expect(wrapper.find('[data-testid="auth-detail-permanent"]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain("授权一直有效，直到你撤销或解绑")
    expect(wrapper.find('[data-testid="revoke-auth"]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain("12-01 08:00")
    expect(wrapper.text()).not.toContain("有效期")
    wrapper.unmount()
  })

  it("PENDING / REVOKED 状态与撤销入口：待领取说明领取码时效，已撤销不再给撤销按钮", async () => {
    const pending = mount(PluginAuthorizationDetails, {
      props: {
        authorization: auth({ effective_status: "PENDING", status: "PENDING", expires_at: null }),
      },
    })
    const pendingStatus = pending.get('[data-testid="auth-detail-status"]')
    expect(pendingStatus.attributes("data-status")).toBe("PENDING")
    expect(pendingStatus.text()).toBe("待领取")
    const pendingNote = pending.get('[data-testid="auth-detail-permanent"]').text()
    expect(pendingNote).toBe("领取码 2 分钟内有效；授权生效后一直有效，直到你撤销或解绑。")
    await pending.get('[data-testid="revoke-auth"]').trigger("click")
    expect(pending.emitted("revoke")?.[0]?.[0]).toBe("01930000-0000-7000-8000-0000000006a1")
    pending.unmount()

    const revoked = mount(PluginAuthorizationDetails, {
      props: {
        authorization: auth({
          effective_status: "REVOKED",
          status: "REVOKED",
          revoked_at: "2026-12-06T02:00:00Z",
        }),
      },
    })
    const revokedStatus = revoked.get('[data-testid="auth-detail-status"]')
    expect(revokedStatus.attributes("data-status")).toBe("REVOKED")
    expect(revokedStatus.text()).toBe("已撤销")
    expect(revoked.find('[data-testid="revoke-auth"]').exists()).toBe(false)
    expect(revoked.get('[data-testid="auth-detail-revoked-at"]').text()).toContain("12-06 10:00")
    expect(revoked.get('[data-testid="auth-detail-revoked-note"]').text()).toContain(
      "已同步的数据仍保留",
    )
    revoked.unmount()
  })

  it("不显示平台时只给状态与字段（由弹层标题给平台名）", () => {
    const wrapper = mount(PluginAuthorizationDetails, {
      props: { authorization: auth(), showPlatform: false },
    })
    expect(wrapper.find('[data-testid="auth-detail-platform"]').exists()).toBe(false)
    const status = wrapper.get('[data-testid="auth-detail-status"]')
    expect(status.attributes("data-status")).toBe("ACTIVE")
    expect(status.text()).toBe("已生效")
    wrapper.unmount()
  })
})
