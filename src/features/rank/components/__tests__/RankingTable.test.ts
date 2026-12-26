/**
 * W6-06：排行榜表格（null 周增量 → 「—」、空态、错误重试）。
 */
import { describe, expect, it } from "vitest"
import { h } from "vue"
import { mount } from "@vue/test-utils"
import RankingTable from "../RankingTable.vue"
import { rankingsPage } from "@/test/msw/handlers"

const routerStubs = {
  RouterLink: { props: ["to"], template: '<a :href="String(to)"><slot /></a>' },
}

describe("排行榜表格（W6-06）", () => {
  it("null 周增量显示「—」而不是 0；名次/分数/班级/团队正常渲染", () => {
    const wrapper = mount(RankingTable, {
      props: { rows: rankingsPage().items as unknown as Record<string, unknown>[] },
      global: { stubs: routerStubs },
    })
    const rows = wrapper.findAll('[data-testid="data-row"]')
    expect(rows[0]!.text()).toContain("张三")
    expect(rows[0]!.text()).toContain("2202 班")
    expect(rows[0]!.text()).toContain("队 A")
    expect(rows[0]!.text()).toContain("420")

    const li = rows[1]!.findAll('[data-testid="data-cell"]').map((cell) => cell.text())
    // 李四没有团队、没有周增量、没有最近提交
    expect(li).toContain("—")
    expect(li).not.toContain("0")
    wrapper.unmount()
  })

  it("名次 / 已解决题数缺失显示「—」，不兜 0（先判空再转数字）", () => {
    const wrapper = mount(RankingTable, {
      props: {
        rows: [
          {
            rank: null,
            score: null,
            name: "王五",
            username: "s20230003",
            class_name: null,
            team_name: null,
            week_score: null,
            last_submit_at: null,
            user_id: "01930000-0000-7000-8000-000000000703",
          },
        ] as unknown as Record<string, unknown>[],
      },
      global: { stubs: routerStubs },
    })
    const cells = wrapper.findAll('[data-testid="data-cell"]').map((cell) => cell.text())
    expect(cells).toContain("—")
    expect(cells).not.toContain("0")
    wrapper.unmount()
  })

  it("榜单列名按新口径：已解决题数（score 字段语义不变）", () => {
    const wrapper = mount(RankingTable, { props: { rows: [] } })
    const headers = wrapper.findAll('[data-testid="data-header"]').map((node) => node.text())
    expect(headers).toContain("已解决题数")
    wrapper.unmount()
  })

  it("空列表给空态；有 #empty 插槽时由页面补动作", () => {
    const empty = mount(RankingTable, { props: { rows: [] } })
    expect(empty.find('[data-testid="table-empty"]').exists()).toBe(true)
    empty.unmount()

    const withAction = mount(RankingTable, {
      props: { rows: [] },
      slots: { empty: () => h("button", { class: "refresh-rank" }, "刷新") },
    })
    expect(withAction.find('[data-testid="table-empty"]').exists()).toBe(true)
    expect(withAction.find("button.refresh-rank").exists()).toBe(true)
    withAction.unmount()
  })

  it("错误态给重试并派发 retry", async () => {
    const failed = mount(RankingTable, { props: { rows: [], errorText: "榜单服务暂时不可用" } })
    expect(failed.text()).toContain("榜单服务暂时不可用")
    await failed.get('[data-testid="error-retry"]').trigger("click")
    expect(failed.emitted("retry")).toHaveLength(1)
    failed.unmount()
  })

  it("每行姓名与头像链接到该用户主页，user_id 空白时不生成链接", () => {
    const wrapper = mount(RankingTable, {
      props: { rows: rankingsPage().items as unknown as Record<string, unknown>[] },
      global: { stubs: routerStubs },
    })
    const links = wrapper.findAll('a[href^="/users/"]')
    expect(links.map((link) => link.attributes("href"))).toEqual([
      "/users/01930000-0000-7000-8000-000000000701",
      "/users/01930000-0000-7000-8000-000000000702",
    ])
    expect(links[0]!.attributes("aria-label")).toBe("查看 张三 的主页")
    expect(links[0]!.text()).toContain("张三")
    wrapper.unmount()

    const missing = mount(RankingTable, {
      props: {
        rows: [
          { ...rankingsPage().items[0], user_id: "   " } as unknown as Record<string, unknown>,
        ],
      },
      global: { stubs: routerStubs },
    })
    expect(missing.findAll('a[href^="/users/"]')).toHaveLength(0)
    expect(missing.text()).toContain("张三")
    missing.unmount()
  })
})
