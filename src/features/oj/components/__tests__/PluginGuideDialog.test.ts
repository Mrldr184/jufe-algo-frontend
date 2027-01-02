/**
 * 页内插件引导弹窗：按平台与绑定态给标题，五步动作与关键说明齐全，链接到完整安装页并可关闭。
 */
import { describe, expect, it } from "vitest"
import { mount } from "@vue/test-utils"
import PluginGuideDialog from "../PluginGuideDialog.vue"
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

const mountDialog = (row: ReturnType<typeof rowOf> | null) =>
  mount(PluginGuideDialog, {
    props: { open: true, row },
    global: {
      stubs: {
        AppModal: {
          props: ["title"],
          template: '<div role="dialog" :aria-label="title"><slot /><slot name="footer" /></div>',
        },
        AppButton: { template: '<button v-bind="$attrs"><slot /></button>' },
        RouterLink: { props: ["to"], template: '<a :href="String(to)"><slot /></a>' },
      },
    },
  })

describe("PluginGuideDialog", () => {
  it("已绑定插件行：标题如何同步{平台}，五步动作与说明覆盖关键事实", async () => {
    const row = rowOf("ATCODER", {
      bound: true,
      binding_state: "BOUND",
      authorization: pluginAuthorization("ATCODER", "ACTIVE"),
      actions: ["VIEW_SYNC", "MANAGE_AUTHORIZATION", "PLUGIN_GUIDE", "UNBIND"],
    })
    const wrapper = mountDialog(row)
    expect(wrapper.get('[role="dialog"]').attributes("aria-label")).toBe("如何同步AtCoder")
    const steps = wrapper.findAll('[data-testid="plugin-guide-steps"] li')
    expect(steps).toHaveLength(5)
    const stepsText = steps.map((step) => step.text()).join("\n")
    expect(stepsText).toContain("安装并启用浏览器插件")
    expect(stepsText).toContain("打开并登录 AtCoder 官网")
    expect(stepsText).toContain("JUFE 同步")
    expect(stepsText).toContain("连接 JUFE Algo")
    expect(stepsText).toContain("确认平台是 AtCoder")
    expect(stepsText).toContain("发起授权")
    expect(stepsText).toContain("如已开启自动同步且到达设定间隔")
    expect(stepsText).toContain("在插件面板点「同步」立即继续")
    expect(stepsText).toContain("同步时请保持页面打开")
    expect(wrapper.get('[data-testid="plugin-guide-install-link"]').attributes("href")).toBe(
      "/userscript",
    )

    const notes = wrapper.get('[data-testid="plugin-guide-notes"]').text()
    expect(notes).toContain("不打开 OJ 页面时不会同步")
    expect(notes).toContain("如已开启自动同步且到达设定间隔")
    expect(notes).toContain("在插件面板点「同步」")
    expect(notes).toContain("30 分钟")
    expect(notes).toContain("不影响授权")
    expect(notes).toContain("下次打开页面时，如已开启自动同步且到达设定间隔，插件会自动同步")
    expect(notes).toContain("在插件面板点「同步」立即继续")
    expect(notes).toContain("只读取提交记录")
    expect(notes).toContain("题号、结果、语言、时间")
    expect(notes).toContain("不上传代码")
    expect(notes).toContain("不读取密码")
    expect(notes).toContain("授权一直有效")
    expect(notes).toContain("撤销或解绑")
    expect(notes).toContain("领取码 2 分钟内有效")
    expect(notes).toContain("已同步的数据保留")
    expect(notes).toContain("解绑")

    expect(wrapper.get('[data-testid="plugin-guide-full-link"]').attributes("href")).toBe(
      "/userscript",
    )
    expect(wrapper.get('[data-testid="plugin-guide-full-link"]').text()).toBe("查看完整安装说明")
    await wrapper.get('[data-testid="plugin-guide-close"]').trigger("click")
    expect(wrapper.emitted("close")).toHaveLength(1)
    wrapper.unmount()
  })

  it("未绑定插件行：标题如何绑定{平台}；平台名随行数据变化", () => {
    const row = rowOf("LUOGU", { actions: ["PLUGIN_GUIDE"] })
    const wrapper = mountDialog(row)
    expect(wrapper.get('[role="dialog"]').attributes("aria-label")).toBe("如何绑定洛谷")
    expect(wrapper.get('[data-testid="plugin-guide-dialog"]').text()).toContain("洛谷")
    expect(wrapper.get('[data-testid="plugin-guide-dialog"]').text()).toContain(
      "打开并登录 洛谷 官网",
    )
    wrapper.unmount()
  })

  it("无行数据时用通用标题且不渲染步骤内容", () => {
    const wrapper = mountDialog(null)
    expect(wrapper.get('[role="dialog"]').attributes("aria-label")).toBe("插件同步引导")
    expect(wrapper.find('[data-testid="plugin-guide-dialog"]').exists()).toBe(false)
    wrapper.unmount()
  })
})
