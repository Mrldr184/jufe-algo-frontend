/**
 * W6-06：OJ 绑定表（6 平台固定行、需插件/仅中国站提示、绑定/换绑/解绑/同步状态事件）。
 */
import { describe, expect, it } from "vitest"
import { mount } from "@vue/test-utils"
import OjAccountTable from "../OjAccountTable.vue"
import { PLATFORM_META } from "../../constants"
import { OJ_ACCOUNT_CF, OJ_ACCOUNT_LUOGU } from "@/test/msw/handlers"

const rowsOf = (accounts: Array<Record<string, unknown>>, authorizedPlatforms: string[] = []) =>
  PLATFORM_META.map((meta) => {
    const account = (accounts.find((item) => item.platform === meta.platform) as never) ?? null
    return {
      meta,
      account,
      authorizationActive: account === null && authorizedPlatforms.includes(meta.platform),
    }
  })

describe("OJ 绑定表（W6-06）", () => {
  it("6 个平台都出现；已绑定行显示用户名/模式，未绑定行给「绑定」入口", () => {
    const wrapper = mount(OjAccountTable, {
      props: { rows: rowsOf([OJ_ACCOUNT_CF, OJ_ACCOUNT_LUOGU]) },
    })
    const ojRows = wrapper.findAll('[data-testid="oj-row"]')
    expect(ojRows).toHaveLength(6)
    expect(wrapper.text()).toContain("tourist")
    expect(wrapper.text()).toContain("服务端抓取")
    expect(wrapper.text()).toContain("插件同步")
    // 洛谷/QOJ/AtCoder 三个「需插件」标签
    expect(wrapper.findAll("[data-testid='needs-plugin']")).toHaveLength(3)
    expect(wrapper.text()).toContain("仅支持中国站")
    expect(wrapper.text()).toContain("等待全量同步")
    // CF 已绑定 → 解绑按钮；AtCoder 未绑定 → 绑定按钮
    expect(wrapper.find("[data-testid='oj-unbind']").exists()).toBe(true)
    expect(wrapper.findAll("[data-testid='oj-bind']").length).toBe(4)
    wrapper.unmount()
  })

  it("三态：仅插件授权行显示「已绑定 · 插件同步」，不给「绑定」按钮，给「管理授权」", async () => {
    const wrapper = mount(OjAccountTable, {
      props: { rows: rowsOf([OJ_ACCOUNT_CF], ["LUOGU"]) },
    })
    const rows = wrapper.findAll('[data-testid="oj-row"]')
    const rowOf = (platform: string) =>
      rows.find((row) => row.attributes("data-platform") === platform)!
    const luogu = rowOf("LUOGU")
    expect(luogu.text()).toContain("已绑定 · 插件同步")
    expect(luogu.text()).not.toContain("未绑定")
    expect(luogu.find('[data-testid="oj-bind"]').exists()).toBe(false)
    const manage = luogu.find('[data-testid="oj-manage-auth"]')
    expect(manage.exists()).toBe(true)
    await manage.trigger("click")
    expect((wrapper.emitted("manageAuth")?.[0]?.[0] as { platform: string }).platform).toBe("LUOGU")

    // 服务端绑定行仍是用户名 + 解绑；真正未绑定的行仍是「绑定」
    expect(rowOf("CODEFORCES").text()).toContain("tourist")
    expect(rowOf("CODEFORCES").find('[data-testid="oj-unbind"]').exists()).toBe(true)
    expect(rowOf("ATCODER").text()).toContain("未绑定")
    expect(rowOf("ATCODER").find('[data-testid="oj-bind"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it("AtCoder 走插件授权：仅生效授权时显示「已绑定 · 插件同步」与管理授权，不给绑定按钮", async () => {
    const wrapper = mount(OjAccountTable, {
      props: { rows: rowsOf([], ["ATCODER"]) },
    })
    const row = wrapper
      .findAll('[data-testid="oj-row"]')
      .find((item) => item.attributes("data-platform") === "ATCODER")!
    expect(row.find("[data-testid='needs-plugin']").exists()).toBe(true)
    expect(row.text()).toContain("已绑定 · 插件同步")
    expect(row.find('[data-testid="oj-bind"]').exists()).toBe(false)
    const manage = row.find('[data-testid="oj-manage-auth"]')
    expect(manage.exists()).toBe(true)
    await manage.trigger("click")
    expect((wrapper.emitted("manageAuth")?.[0]?.[0] as { platform: string }).platform).toBe(
      "ATCODER",
    )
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
