/**
 * W6-06：排行榜表格（null 周增量 → 「—」、空态、错误重试）。
 */
import { describe, expect, it } from "vitest"
import { mount } from "@vue/test-utils"
import RankingTable from "../RankingTable.vue"
import { rankingsPage } from "@/test/msw/handlers"

describe("排行榜表格（W6-06）", () => {
  it("null 周增量显示「—」而不是 0；名次/分数/班级/团队正常渲染", () => {
    const wrapper = mount(RankingTable, {
      props: { rows: rankingsPage().items as unknown as Record<string, unknown>[] },
    })
    const rows = wrapper.findAll("tbody tr")
    expect(rows[0]!.text()).toContain("张三")
    expect(rows[0]!.text()).toContain("2202 班")
    expect(rows[0]!.text()).toContain("队 A")
    expect(rows[0]!.text()).toContain("420")

    const li = rows[1]!.findAll("td").map((cell) => cell.text())
    // 李四没有团队、没有周增量、没有最近提交
    expect(li).toContain("—")
    expect(li).not.toContain("0")
    wrapper.unmount()
  })

  it("空列表给空态；错误态给重试并派发 retry", async () => {
    const empty = mount(RankingTable, { props: { rows: [] } })
    expect(empty.text()).toContain("榜单暂无数据")
    empty.unmount()

    const failed = mount(RankingTable, { props: { rows: [], errorText: "榜单服务暂时不可用" } })
    expect(failed.text()).toContain("榜单服务暂时不可用")
    const retry = failed.findAll("button").find((button) => button.text().includes("重试"))
    await retry!.trigger("click")
    expect(failed.emitted("retry")).toHaveLength(1)
    failed.unmount()
  })
})
