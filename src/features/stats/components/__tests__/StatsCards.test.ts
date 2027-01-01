/**
 * 统计三卡（战报/平台/热力图）的 null 语义与状态切换。
 */
import { describe, expect, it } from "vitest"
import { mount } from "@vue/test-utils"
import StatsSummaryCard from "../StatsSummaryCard.vue"
import PlatformStatsCard from "../PlatformStatsCard.vue"
import StatsHeatmapCard from "../StatsHeatmapCard.vue"
import { HEATMAP, PLATFORM_STATS, USER_STATISTICS } from "@/test/msw/handlers"
import { platformLabelOf } from "@/shared/utils/platform"

describe("统计战报卡（W6-06）", () => {
  it("CAREER：三数直出（已解决题数 / AC 次数 / 提交次数），并说明力扣缺席的范围", () => {
    const wrapper = mount(StatsSummaryCard, { props: { statistics: USER_STATISTICS as never } })
    expect(wrapper.find("[data-testid='stat-solved']").text()).toBe("420")
    expect(wrapper.find("[data-testid='stat-ac-submits']").text()).toBe("520")
    expect(wrapper.find("[data-testid='stat-submits']").text()).toBe("900")
    // CAREER 三数已含力扣，不再单列生涯口径
    const labels = wrapper.findAll('[data-testid="stat-label"]').map((node) => node.text())
    expect(labels).toHaveLength(5)
    expect(labels.every((label) => label.trim().length > 0)).toBe(true)
    expect(new Set(labels).size).toBe(labels.length)
    const excludedCode = USER_STATISTICS.availability.excluded_platforms[0]!
    const excludedLabel = platformLabelOf(excludedCode)
    const note = wrapper.find("[data-testid='availability-note']").text()
    expect(note).toContain(excludedLabel)
    expect(note.trim().length).toBeGreaterThan(excludedLabel.length)
    wrapper.unmount()
  })

  it("非生涯周期把周期名加到三数标签上；数据缺失给「—」而不是 0", () => {
    const career = mount(StatsSummaryCard, { props: { statistics: USER_STATISTICS as never } })
    const careerFirstLabel = career.findAll('[data-testid="stat-label"]')[0]!.text()
    career.unmount()
    const wrapper = mount(StatsSummaryCard, {
      props: {
        statistics: {
          ...USER_STATISTICS,
          period: "WEEK",
          solved_problems: null,
          ac_submits: null,
          submits: null,
        } as never,
      },
    })
    const weekFirstLabel = wrapper.findAll('[data-testid="stat-label"]')[0]!.text()
    expect(weekFirstLabel).not.toBe(careerFirstLabel)
    expect(weekFirstLabel.endsWith(careerFirstLabel)).toBe(true)
    expect(wrapper.find("[data-testid='stat-solved']").text()).toBe("—")
    expect(wrapper.find("[data-testid='stat-ac-submits']").text()).toBe("—")
    expect(wrapper.find("[data-testid='stat-submits']").text()).toBe("—")
    wrapper.unmount()
  })

  it("加载中/空/错误三态", async () => {
    const loading = mount(StatsSummaryCard, { props: { statistics: null, loading: true } })
    expect(loading.find('[data-testid="loading-state"]').exists()).toBe(true)
    loading.unmount()

    const empty = mount(StatsSummaryCard, { props: { statistics: null } })
    expect(empty.find('[data-testid="empty-state"]').exists()).toBe(true)
    empty.unmount()

    const failureDetail = "统计服务暂时不可用"
    const failed = mount(StatsSummaryCard, {
      props: { statistics: null, errorText: failureDetail },
    })
    expect(failed.get('[data-testid="error-state"]').text()).toContain(failureDetail)
    await failed.get('[data-testid="error-retry"]').trigger("click")
    expect(failed.emitted("retry")).toHaveLength(1)
    failed.unmount()
  })
})

describe("平台维度卡（W6-06）", () => {
  it("五列（平台/绑定/已解决/提交/AC 次数）：力扣三数与其它平台同权显示，绝不出现 0 兜底", () => {
    const wrapper = mount(PlatformStatsCard, {
      props: { platforms: PLATFORM_STATS as never },
    })
    expect(wrapper.findAll('[data-testid="data-header"]')).toHaveLength(5)
    const rows = wrapper.findAll('[data-testid="data-row"]')
    const lcItem = PLATFORM_STATS.items.find((item) => item.platform === "LEETCODE")!
    const lcLabel = platformLabelOf(lcItem.platform)
    const lc = rows.find((row) => row.text().includes(lcLabel))
    expect(lc).toBeTruthy()
    const cells = lc!.findAll('[data-testid="data-cell"]').map((cell) => cell.text())
    // 力扣三数来自平台快照：正常显示数字（不再「仅汇总」）
    expect(cells[0]).toBe(lcLabel)
    expect(cells[1]!.trim().length).toBeGreaterThan(0)
    expect(cells.slice(2)).toEqual(
      [lcItem.solved, lcItem.submits, lcItem.ac_submits].map((value) => String(value)),
    )
    wrapper.unmount()
  })

  it("未绑定平台三数为 null → 「—」，不用 0 或「仅汇总」冒充", () => {
    const luoguItem = PLATFORM_STATS.items[2]!
    const wrapper = mount(PlatformStatsCard, {
      props: { platforms: { items: [luoguItem] } as never },
    })
    const cells = wrapper
      .findAll('[data-testid="data-row"]')[0]!
      .findAll('[data-testid="data-cell"]')
      .map((cell) => cell.text())
    expect(cells[0]).toBe(platformLabelOf(luoguItem.platform))
    expect(cells[1]!.trim().length).toBeGreaterThan(0)
    expect(cells.slice(2)).toEqual(["—", "—", "—"])
    expect(cells).not.toContain("0")
    wrapper.unmount()
  })

  it("加载中显示占位；空列表给「还没有绑定账号」+ 可点的「去绑定 OJ」", async () => {
    const loading = mount(PlatformStatsCard, { props: { platforms: null, loading: true } })
    expect(loading.find('[data-testid="loading-state"]').exists()).toBe(true)
    loading.unmount()

    const empty = mount(PlatformStatsCard, {
      props: { platforms: { items: [] } as never },
    })
    expect(empty.find('[data-testid="empty-state"]').exists()).toBe(true)
    await empty.get('[data-testid="platform-empty-bind"]').trigger("click")
    expect(empty.emitted("bind")).toHaveLength(1)
    empty.unmount()
  })
})

describe("热力图卡（W6-06）", () => {
  it("AC 明细不可得时给出「仅汇总」说明，并可按模式切换派发事件", async () => {
    const wrapper = mount(StatsHeatmapCard, {
      props: { heatmap: HEATMAP as never, mode: "SUBMIT" },
    })
    expect(wrapper.find("[data-testid='heatmap-aggregate-note']").exists()).toBe(true)
    expect(wrapper.find("[data-testid='heatmap-totals-note']").exists()).toBe(false)
    await wrapper.find("[data-testid='heatmap-mode-ac']").trigger("click")
    expect(wrapper.emitted("mode")?.[0]).toEqual(["AC"])
    await wrapper.find("[data-testid='heatmap-mode-submit']").trigger("click")
    expect(wrapper.emitted("mode")?.[1]).toEqual(["SUBMIT"])
    wrapper.unmount()
  })

  it("已确认响应的口径同时决定按钮高亮、文案与格子取值，不被未确认的 mode 带偏", () => {
    const wrapper = mount(StatsHeatmapCard, {
      props: {
        heatmap: {
          ...HEATMAP,
          mode: "AC",
          days: [{ date: "2026-12-07", submits: 5, ac: 3 }],
          totals: { submits: 5, ac: 3 },
        } as never,
        mode: "SUBMIT",
      },
    })
    expect(wrapper.get('[data-testid="heatmap-mode-summary"]').attributes("data-mode")).toBe("AC")
    expect(wrapper.get('[data-testid="heatmap-mode-ac"]').attributes("aria-pressed")).toBe("true")
    expect(wrapper.get('[data-testid="heatmap-mode-submit"]').attributes("aria-pressed")).toBe(
      "false",
    )
    const titles = wrapper.findAll("[title]").map((node) => node.attributes("title") ?? "")
    expect(titles.some((title) => title.includes("2026-12-07") && /\b3\b/.test(title))).toBe(true)
    expect(titles.some((title) => title.includes("2026-12-07") && /\b5\b/.test(title))).toBe(false)
    wrapper.unmount()
  })

  it("没有热力图数据给空态；错误态可重试", async () => {
    const empty = mount(StatsHeatmapCard, { props: { heatmap: null } })
    expect(empty.find('[data-testid="empty-state"]').exists()).toBe(true)
    empty.unmount()

    const failed = mount(StatsHeatmapCard, {
      props: { heatmap: null, errorText: "热力图服务不可用" },
    })
    expect(failed.find('[data-testid="error-state"]').exists()).toBe(true)
    await failed.get('[data-testid="error-retry"]').trigger("click")
    expect(failed.emitted("retry")).toHaveLength(1)
    failed.unmount()
  })
})
