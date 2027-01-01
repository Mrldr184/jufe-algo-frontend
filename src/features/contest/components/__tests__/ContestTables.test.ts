/**
 * 比赛/站内榜/赛历三个展示组件（null 官方名次 → 「—」、空态、错误重试）。
 */
import { describe, expect, it } from "vitest"
import { mount } from "@vue/test-utils"
import ContestTable from "../ContestTable.vue"
import ContestMatrixTable from "../ContestMatrixTable.vue"
import ContestCalendarTable from "../ContestCalendarTable.vue"
import {
  CONTEST_MATRIX,
  CONTEST_MATRIX_WITH_OFFICIAL,
  contestCalendarPage,
  contestsPage,
} from "@/test/msw/handlers"

const stubs = {
  RouterLink: { props: ["to"], template: '<a :href="String(to)"><slot /></a>' },
}

const PLATFORM_LABELS: Record<string, string> = { LEETCODE: "力扣" }

describe("比赛列表（W6-06）", () => {
  it("平台显示中文名、阶段显示中文；官方名次/AC 为 null 时是「—」不是 0", () => {
    const wrapper = mount(ContestTable, {
      props: { rows: contestsPage().items as unknown as Record<string, unknown>[] },
      global: { stubs },
    })
    const rows = wrapper.findAll('[data-testid="data-row"]')
    expect(rows[0]!.text()).toContain("Codeforces Round 1900")
    expect(rows[0]!.text()).toContain("CodeForces")
    const phase = rows[0]!.get('[data-testid="contest-phase"]')
    expect(phase.attributes("data-phase")).toBe("FINISHED")
    expect(phase.text().trim().length).toBeGreaterThan(0)
    expect(rows[0]!.text()).toContain("12")

    const lcCells = rows[1]!.findAll('[data-testid="data-cell"]').map((cell) => cell.text())
    expect(lcCells[1]).toBe(PLATFORM_LABELS.LEETCODE)
    // 官方名次、AC 题数两列都是「—」（不渲染成 0）
    const [rankCell, acCell] = lcCells.slice(-2)
    expect(rankCell).toBe("—")
    expect(acCell).toBe("—")
    expect(rankCell).not.toBe("0")
    expect(acCell).not.toBe("0")
    wrapper.unmount()
  })

  it("空列表给空态；加载失败给错误条并可重试", async () => {
    const empty = mount(ContestTable, { props: { rows: [] }, global: { stubs } })
    expect(empty.find('[data-testid="table-empty"]').exists()).toBe(true)
    empty.unmount()

    const failureDetail = "比赛服务暂时不可用"
    const failed = mount(ContestTable, {
      props: { rows: [], errorText: failureDetail },
      global: { stubs },
    })
    expect(failed.get('[data-testid="table-error"]').text()).toContain(failureDetail)
    const retry = failed.find('[data-testid="error-retry"]')
    await retry.trigger("click")
    expect(failed.emitted("refresh")).toHaveLength(1)
    failed.unmount()
  })
})

describe("比赛站内榜（W6-06）", () => {
  it("官方名次不可得：说明文字 + 每行「—」；站内排名仍是真实数字", () => {
    const wrapper = mount(ContestMatrixTable, {
      props: { matrix: CONTEST_MATRIX as never },
    })
    const rankNote = wrapper.find("[data-testid='official-rank-note']")
    expect(rankNote.exists()).toBe(true)
    expect(rankNote.text().trim().length).toBeGreaterThan(0)
    const ranks = wrapper.findAll("[data-testid='official-rank']").map((cell) => cell.text())
    expect(ranks).toEqual(["—", "—"])
    const headers = wrapper.findAll('[data-testid="data-header"]')
    expect(headers.map((node) => node.attributes("data-column-key"))).toEqual([
      "name",
      "class",
      "ac",
      "rank",
      "official",
    ])
    expect(
      headers
        .find((node) => node.attributes("data-column-key") === "rank")!
        .text()
        .trim().length,
    ).toBeGreaterThan(0)
    expect(
      wrapper.get('[data-testid="contest-problems-label"]').text().trim().length,
    ).toBeGreaterThan(0)
    wrapper.unmount()
  })

  it("有官方名次时显示真实数字，且不再出现「不提供官方名次」说明", () => {
    const wrapper = mount(ContestMatrixTable, {
      props: { matrix: CONTEST_MATRIX_WITH_OFFICIAL as never },
    })
    const ranks = wrapper.findAll("[data-testid='official-rank']").map((cell) => cell.text())
    expect(ranks).toEqual(["12", "88"])
    expect(wrapper.find("[data-testid='official-rank-note']").exists()).toBe(false)
    wrapper.unmount()
  })
})

describe("比赛赛历（W6-06）", () => {
  it("渲染阶段/时长/外链；空列表给空态", () => {
    const wrapper = mount(ContestCalendarTable, {
      props: { rows: contestCalendarPage().items as unknown as Record<string, unknown>[] },
    })
    expect(wrapper.text()).toContain("Codeforces Round 1901")
    const row = wrapper.get('[data-testid="data-row"]')
    const phase = row.get('[data-testid="contest-phase"]')
    expect(phase.attributes("data-phase")).toBe("UPCOMING")
    expect(phase.text().trim().length).toBeGreaterThan(0)
    const cells = row.findAll('[data-testid="data-cell"]').map((cell) => cell.text())
    expect(cells[4]).toMatch(/2.*15/)
    expect(wrapper.findAll("a")[0]!.attributes("href")).toBe("https://codeforces.com/contest/1901")

    const empty = mount(ContestCalendarTable, { props: { rows: [] } })
    expect(empty.find('[data-testid="table-empty"]').exists()).toBe(true)
    wrapper.unmount()
    empty.unmount()
  })

  it("错误态：展示 detail 并派发 refresh", async () => {
    const failureDetail = "赛历服务不可用"
    const wrapper = mount(ContestCalendarTable, {
      props: { rows: [], errorText: failureDetail },
    })
    expect(wrapper.get('[data-testid="table-error"]').text()).toContain(failureDetail)
    const retry = wrapper.find('[data-testid="error-retry"]')
    await retry.trigger("click")
    expect(wrapper.emitted("refresh")).toHaveLength(1)
    wrapper.unmount()
  })
})
