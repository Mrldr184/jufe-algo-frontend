/**
 * 共享授权详情：状态只看服务端 effective_status，撤销动作只由未撤销的授权提供。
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
  it("展示平台、范围、时间与 effective_status；原 status=ACTIVE 但已过期不显示已生效", () => {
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
    expect(wrapper.get('[data-testid="auth-detail-platform"]').text()).toBe(
      platformLabelOf("LUOGU"),
    )
    const status = wrapper.get('[data-testid="auth-detail-status"]')
    expect(status.attributes("data-status")).toBe("EXPIRED")
    expect(status.text().trim().length).toBeGreaterThan(0)
    expect(wrapper.text()).toContain("12-01 08:00")
    expect(wrapper.text()).toContain("11-30 09:00")
    expect(wrapper.text()).toContain("oj.sync")
    wrapper.unmount()
  })

  it("PENDING / REVOKED 状态与撤销入口：已撤销不再给撤销按钮", async () => {
    const pending = mount(PluginAuthorizationDetails, {
      props: {
        authorization: auth({ effective_status: "PENDING", status: "PENDING", expires_at: null }),
      },
    })
    const pendingStatus = pending.get('[data-testid="auth-detail-status"]')
    expect(pendingStatus.attributes("data-status")).toBe("PENDING")
    expect(pendingStatus.text().trim().length).toBeGreaterThan(0)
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
    expect(revokedStatus.text().trim().length).toBeGreaterThan(0)
    expect(revoked.find('[data-testid="revoke-auth"]').exists()).toBe(false)
    expect(revoked.text()).toContain("12-06 10:00")
    revoked.unmount()
  })

  it("不显示平台时只给状态与字段（由弹层标题给平台名）", () => {
    const wrapper = mount(PluginAuthorizationDetails, {
      props: { authorization: auth(), showPlatform: false },
    })
    expect(wrapper.find('[data-testid="auth-detail-platform"]').exists()).toBe(false)
    const status = wrapper.get('[data-testid="auth-detail-status"]')
    expect(status.attributes("data-status")).toBe("ACTIVE")
    expect(status.text().trim().length).toBeGreaterThan(0)
    wrapper.unmount()
  })
})
