/**
 * W6-06：OJ 绑定表（6 平台固定行、需插件/仅中国站提示、绑定/换绑/解绑/同步状态事件）。
 */
import { describe, expect, it } from "vitest"
import { mount } from "@vue/test-utils"
import OjAccountTable from "../OjAccountTable.vue"
import { PLATFORM_META } from "../../constants"
import { OJ_ACCOUNT_CF, OJ_ACCOUNT_LUOGU } from "@/test/msw/handlers"

const rowsOf = (accounts: Array<Record<string, unknown>>) =>
  PLATFORM_META.map((meta) => ({
    meta,
    account: (accounts.find((item) => item.platform === meta.platform) as never) ?? null,
  }))

describe("OJ 绑定表（W6-06）", () => {
  it("6 个平台都出现；已绑定行显示用户名/模式，未绑定行给「绑定」入口", () => {
    const wrapper = mount(OjAccountTable, {
      props: { rows: rowsOf([OJ_ACCOUNT_CF, OJ_ACCOUNT_LUOGU]) },
    })
    const ojRows = wrapper.findAll(".oj-row")
    expect(ojRows).toHaveLength(6)
    expect(wrapper.text()).toContain("tourist")
    expect(wrapper.text()).toContain("服务端抓取")
    expect(wrapper.text()).toContain("插件同步")
    // 洛谷/QOJ 两个「需插件」标签
    expect(wrapper.findAll("[data-testid='needs-plugin']")).toHaveLength(2)
    expect(wrapper.text()).toContain("仅支持中国站")
    expect(wrapper.text()).toContain("等待全量同步")
    // CF 已绑定 → 解绑按钮；AtCoder 未绑定 → 绑定按钮
    expect(wrapper.find("[data-testid='oj-unbind']").exists()).toBe(true)
    expect(wrapper.findAll("[data-testid='oj-bind']").length).toBe(4)
    wrapper.unmount()
  })

  it("点绑定/换绑/解绑/同步状态分别派发带平台或账号的事件", async () => {
    const wrapper = mount(OjAccountTable, {
      props: { rows: rowsOf([OJ_ACCOUNT_CF]) },
    })
    await wrapper.findAll("[data-testid='oj-bind']")[0]!.trigger("click")
    const bindMeta = wrapper.emitted("bind")?.[0]?.[0] as { platform: string }
    expect(bindMeta.platform).toBe("ATCODER")

    await wrapper.find("[data-testid='oj-unbind']").trigger("click")
    expect((wrapper.emitted("unbind")?.[0]?.[0] as { platform: string }).platform).toBe(
      "CODEFORCES",
    )
    await wrapper.find("[data-testid='oj-rebind']").trigger("click")
    expect(wrapper.emitted("rebind")).toHaveLength(1)
    await wrapper.find("[data-testid='oj-sync-state']").trigger("click")
    expect(wrapper.emitted("syncState")).toHaveLength(1)
    wrapper.unmount()
  })
})
