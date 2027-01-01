/** 单卡状态机：hover 防抖 / focus / Enter-Space / Escape / 触屏钉住 / 卸载清理 / 刷新保持。 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { nextTick } from "vue"
import { mount, type VueWrapper } from "@vue/test-utils"
import DashboardStatCard from "../DashboardStatCard.vue"
import { buildDashboardCards, type DashboardCardItem } from "../format"
import type { DashboardMetrics, MetricComparison } from "../api"

const comparison = (
  current: number | null,
  previous: number | null,
  delta: number | null,
  deltaPercent: number | null,
  direction: MetricComparison["direction"],
): MetricComparison => ({ current, previous, delta, deltaPercent, direction })

const metrics = (overrides: Partial<DashboardMetrics> = {}): DashboardMetrics => ({
  careerAcSubmits: 373,
  careerSolvedProblems: 301,
  todayAcSubmits: 4,
  year: comparison(273, 60, 213, 355, "UP"),
  month: comparison(16, 22, -6, -27.3, "DOWN"),
  week: comparison(0, 4, -4, -100, "DOWN"),
  submits: {
    career: 622,
    today: 0,
    year: comparison(528, 94, 434, 461.7, "UP"),
    month: comparison(13, 81, -68, -84, "DOWN"),
    week: comparison(0, 7, -7, -100, "DOWN"),
  },
  excludedPlatforms: ["LEETCODE"],
  ...overrides,
})

const cardOf = (key: string, data: DashboardMetrics = metrics()): DashboardCardItem => {
  const item = buildDashboardCards(data).find((entry) => entry.key === key)
  if (!item) throw new Error("缺少卡片 " + key)
  return item
}

const mounted: VueWrapper[] = []
const mountCard = (item: DashboardCardItem, attach = false): VueWrapper => {
  const wrapper = mount(DashboardStatCard, {
    props: { item },
    ...(attach ? { attachTo: document.body } : {}),
  })
  mounted.push(wrapper)
  return wrapper
}
const rootOf = (wrapper: VueWrapper) => wrapper.get("[data-card]")
const activeFaceOf = (wrapper: VueWrapper) => wrapper.get(".home-stat-face[data-active='true']")
const inactiveFaceOf = (wrapper: VueWrapper) => wrapper.get(".home-stat-face[data-active='false']")
const labelOf = (wrapper: VueWrapper) => activeFaceOf(wrapper).get(".home-stat-label").text()
const valueOf = (wrapper: VueWrapper, testId: string) =>
  wrapper.get("[data-testid='" + testId + "']").text()

const enter = async (wrapper: VueWrapper, pointerType = "mouse") => {
  await rootOf(wrapper).trigger("pointerenter", { pointerType })
}
const leave = async (wrapper: VueWrapper, pointerType = "mouse") => {
  await rootOf(wrapper).trigger("pointerleave", { pointerType })
}
const tap = async (wrapper: VueWrapper) => {
  await rootOf(wrapper).trigger("pointerup", { pointerType: "touch" })
}
const advance = async (ms: number) => {
  vi.advanceTimersByTime(ms)
  await nextTick()
}

describe("DashboardStatCard", () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    for (const wrapper of mounted.splice(0)) wrapper.unmount()
    vi.useRealTimers()
    document.body.innerHTML = ""
  })

  it("默认显示 AC；五张可切换卡是 button 语义控件，总题数卡不可聚焦不切换", () => {
    for (const item of buildDashboardCards(metrics())) {
      const wrapper = mountCard(item)
      const root = rootOf(wrapper)
      expect(valueOf(wrapper, item.testId)).toBe(item.primary.valueText)
      expect(labelOf(wrapper)).toBe(item.primary.label)
      const switchEl = wrapper.find(".home-stat-switch")
      if (item.key === "career-solved") {
        expect(root.attributes("tabindex")).toBeUndefined()
        expect(root.attributes("role")).toBeUndefined()
        expect(root.attributes("aria-pressed")).toBeUndefined()
        const solvedLabel = root.attributes("aria-label") ?? ""
        expect(solvedLabel).toContain(item.primary.valueText)
        expect(solvedLabel).toContain(item.primary.label)
        expect(switchEl.exists()).toBe(false)
        expect(wrapper.findAll(".home-stat-face")).toHaveLength(1)
      } else {
        expect(root.attributes("role")).toBe("button")
        expect(root.attributes("tabindex")).toBe("0")
        expect(root.attributes("aria-pressed")).toBe("false")
        expect(root.attributes("data-showing")).toBe("ac")
        expect(root.attributes("aria-label")?.endsWith(item.primary.label)).toBe(true)
        // 有备选的卡才显示双面指示器，当前面停在 AC
        expect(switchEl.exists()).toBe(true)
        const options = switchEl.findAll(".home-stat-switch-opt")
        expect(options).toHaveLength(2)
        expect(options.every((node) => node.text().trim().length > 0)).toBe(true)
        expect(switchEl.get(".home-stat-switch-opt[data-on='true']").text()).toBe("AC")
        // 两面同格叠放：只有当前面暴露测试钩子与可访问树
        expect(wrapper.findAll(".home-stat-face")).toHaveLength(2)
        expect(activeFaceOf(wrapper).attributes("data-face")).toBe("ac")
        expect(inactiveFaceOf(wrapper).attributes("data-face")).toBe("submits")
        expect(inactiveFaceOf(wrapper).attributes("aria-hidden")).toBe("true")
        expect(activeFaceOf(wrapper).attributes("aria-hidden")).toBeUndefined()
        expect(
          activeFaceOf(wrapper)
            .find("[data-testid='" + item.testId + "']")
            .exists(),
        ).toBe(true)
        expect(
          inactiveFaceOf(wrapper)
            .find("[data-testid='" + item.testId + "']")
            .exists(),
        ).toBe(false)
      }
    }
  })

  it("鼠标 hover：80ms 进提交、120ms 回 AC，label / value / comparison / aria 一起换", async () => {
    const item = cardOf("year-ac")
    const wrapper = mountCard(item)
    const root = rootOf(wrapper)
    const delta = () => wrapper.get("[data-testid='dashboard-year-ac-delta']")
    expect(labelOf(wrapper)).toBe(item.primary.label)
    expect(delta().text()).toContain("+355.0%")

    await enter(wrapper)
    await advance(79)
    expect(valueOf(wrapper, "dashboard-year-ac")).toBe("273")
    expect(root.attributes("aria-pressed")).toBe("false")
    await advance(1)
    // 标签 / 数值 / 对比行 / 指示器 / ARIA 整组切到提交面
    expect(labelOf(wrapper)).toBe(item.alternate!.label)
    expect(valueOf(wrapper, "dashboard-year-ac")).toBe("528")
    expect(delta().text()).toContain("+461.7%")
    expect(delta().attributes("data-direction")).toBe("UP")
    expect(activeFaceOf(wrapper).text()).toContain(item.alternate!.comparison!.caption)
    expect(activeFaceOf(wrapper).text()).not.toContain("+355.0%")
    expect(inactiveFaceOf(wrapper).text()).toContain("+355.0%")
    expect(wrapper.findAll("[data-testid='dashboard-year-ac']")).toHaveLength(1)
    expect(wrapper.findAll("[data-testid='dashboard-year-ac-delta']")).toHaveLength(1)
    const activeOption = wrapper.get(".home-stat-switch-opt[data-on='true']")
    expect(activeOption.text().trim().length).toBeGreaterThan(0)
    expect(wrapper.findAll(".home-stat-switch-opt[data-on='true']")).toHaveLength(1)
    expect(root.attributes("aria-pressed")).toBe("true")
    expect(root.attributes("data-showing")).toBe("submits")
    const submitLabel = root.attributes("aria-label") ?? ""
    expect(submitLabel).toContain("528")
    expect(submitLabel.endsWith(item.alternate!.label)).toBe(true)

    await leave(wrapper)
    await advance(119)
    expect(valueOf(wrapper, "dashboard-year-ac")).toBe("528")
    await advance(1)
    expect(labelOf(wrapper)).toBe(item.primary.label)
    expect(valueOf(wrapper, "dashboard-year-ac")).toBe("273")
    expect(delta().text()).toContain("+355.0%")
    expect(wrapper.get(".home-stat-switch-opt[data-on='true']").text()).toBe("AC")
    expect(root.attributes("aria-pressed")).toBe("false")
    expect(root.attributes("aria-label")?.endsWith(item.primary.label)).toBe(true)
  })

  it("快速进入/离开会取消旧 timer，不卡在提交态也不闪现", async () => {
    const item = cardOf("career-ac")
    const wrapper = mountCard(item)
    const root = rootOf(wrapper)
    await enter(wrapper)
    await advance(40)
    await leave(wrapper)
    await advance(200)
    expect(labelOf(wrapper)).toBe(item.primary.label)
    expect(root.attributes("aria-pressed")).toBe("false")

    await enter(wrapper)
    await advance(80)
    expect(labelOf(wrapper)).toBe(item.alternate!.label)
    await leave(wrapper)
    await advance(60)
    await enter(wrapper)
    await advance(300)
    expect(labelOf(wrapper)).toBe(item.alternate!.label)
    expect(valueOf(wrapper, "dashboard-career-ac")).toBe("622")
    await leave(wrapper)
    await advance(119)
    expect(labelOf(wrapper)).toBe(item.alternate!.label)
    await advance(1)
    expect(labelOf(wrapper)).toBe(item.primary.label)
  })

  it("focus 立即显示提交，blur 恢复；鼠标仍悬停时 blur 保持提交", async () => {
    const item = cardOf("career-ac")
    const wrapper = mountCard(item)
    const root = rootOf(wrapper)
    await root.trigger("focus")
    await nextTick()
    expect(labelOf(wrapper)).toBe(item.alternate!.label)
    expect(valueOf(wrapper, "dashboard-career-ac")).toBe("622")
    expect(root.attributes("aria-pressed")).toBe("true")
    await root.trigger("blur")
    await nextTick()
    expect(labelOf(wrapper)).toBe(item.primary.label)
    expect(root.attributes("aria-pressed")).toBe("false")

    await enter(wrapper)
    await advance(80)
    await root.trigger("focus")
    await root.trigger("blur")
    await nextTick()
    expect(labelOf(wrapper)).toBe(item.alternate!.label)
    await leave(wrapper)
    await advance(120)
    expect(labelOf(wrapper)).toBe(item.primary.label)
  })

  it("Enter / Space 钉住并取消钉住，Escape 先回 AC", async () => {
    const item = cardOf("year-ac")
    const wrapper = mountCard(item)
    const root = rootOf(wrapper)
    await root.trigger("focus")
    await nextTick()
    expect(valueOf(wrapper, "dashboard-year-ac")).toBe("528")

    await root.trigger("keydown", { key: "Enter" })
    await root.trigger("blur")
    await nextTick()
    expect(valueOf(wrapper, "dashboard-year-ac")).toBe("528")
    expect(root.attributes("aria-pressed")).toBe("true")

    await root.trigger("focus")
    await nextTick()
    expect(valueOf(wrapper, "dashboard-year-ac")).toBe("528")
    await root.trigger("keydown", { key: "Enter" })
    await nextTick()
    expect(valueOf(wrapper, "dashboard-year-ac")).toBe("273")
    expect(root.attributes("aria-pressed")).toBe("false")

    await root.trigger("keydown", { key: " " })
    await nextTick()
    expect(labelOf(wrapper)).toBe(item.alternate!.label)
    expect(valueOf(wrapper, "dashboard-year-ac")).toBe("528")
    expect(root.attributes("aria-pressed")).toBe("true")
    await root.trigger("keydown", { key: "Escape" })
    await nextTick()
    expect(labelOf(wrapper)).toBe(item.primary.label)
    expect(valueOf(wrapper, "dashboard-year-ac")).toBe("273")
    expect(root.attributes("aria-pressed")).toBe("false")

    await root.trigger("keydown", { key: "Enter" })
    await root.trigger("keydown", { key: "Escape" })
    await nextTick()
    expect(labelOf(wrapper)).toBe(item.primary.label)
    expect(root.attributes("aria-pressed")).toBe("false")
  })

  it("触屏：tap 钉住、再点回 AC、点外复位，pointerenter 不触发", async () => {
    const item = cardOf("today-ac")
    const wrapper = mountCard(item, true)
    const root = rootOf(wrapper)
    await enter(wrapper, "touch")
    await advance(300)
    expect(labelOf(wrapper)).toBe(item.primary.label)
    expect(valueOf(wrapper, "dashboard-today-ac")).toBe("4")

    await tap(wrapper)
    await nextTick()
    expect(labelOf(wrapper)).toBe(item.alternate!.label)
    expect(valueOf(wrapper, "dashboard-today-ac")).toBe("0")
    expect(root.attributes("aria-pressed")).toBe("true")
    await root.trigger("blur")
    await nextTick()
    expect(labelOf(wrapper)).toBe(item.alternate!.label)

    await tap(wrapper)
    await nextTick()
    expect(labelOf(wrapper)).toBe(item.primary.label)
    expect(valueOf(wrapper, "dashboard-today-ac")).toBe("4")
    await tap(wrapper)
    await nextTick()
    expect(labelOf(wrapper)).toBe(item.alternate!.label)

    document.body.dispatchEvent(new Event("pointerdown", { bubbles: true }))
    await nextTick()
    expect(labelOf(wrapper)).toBe(item.primary.label)
    expect(root.attributes("aria-pressed")).toBe("false")
  })

  it("触屏 tap 的同时被 focus：第二次 tap 仍能回 AC；Escape 也复位", async () => {
    const item = cardOf("today-ac")
    const wrapper = mountCard(item, true)
    const root = rootOf(wrapper)
    await root.trigger("focus")
    await nextTick()
    expect(labelOf(wrapper)).toBe(item.alternate!.label)
    await tap(wrapper)
    await tap(wrapper)
    await nextTick()
    expect(labelOf(wrapper)).toBe(item.primary.label)
    expect(root.attributes("aria-pressed")).toBe("false")
    await tap(wrapper)
    await nextTick()
    expect(labelOf(wrapper)).toBe(item.alternate!.label)
    await root.trigger("keydown", { key: "Escape" })
    await nextTick()
    expect(labelOf(wrapper)).toBe(item.primary.label)
  })

  it("卸载清掉进入/离开 timer 与全局 pointerdown listener", async () => {
    const removeSpy = vi.spyOn(document, "removeEventListener")
    const wrapper = mountCard(cardOf("career-ac"))
    await enter(wrapper)
    expect(vi.getTimerCount()).toBeGreaterThan(0)
    wrapper.unmount()
    expect(vi.getTimerCount()).toBe(0)
    expect(removeSpy).toHaveBeenCalledWith("pointerdown", expect.any(Function), true)
    await advance(500)

    const secondItem = cardOf("year-ac")
    const second = mountCard(secondItem)
    await enter(second)
    await advance(80)
    expect(labelOf(second)).toBe(secondItem.alternate!.label)
    await leave(second)
    expect(vi.getTimerCount()).toBeGreaterThan(0)
    second.unmount()
    expect(vi.getTimerCount()).toBe(0)
  })

  it("数据刷新替换 item 不重置当前态，提交值跟着更新", async () => {
    const item = cardOf("career-ac")
    const wrapper = mountCard(item)
    const root = rootOf(wrapper)
    await root.trigger("focus")
    await nextTick()
    expect(labelOf(wrapper)).toBe(item.alternate!.label)
    expect(valueOf(wrapper, "dashboard-career-ac")).toBe("622")

    const refreshed = metrics({
      careerAcSubmits: 999,
      submits: { ...metrics().submits!, career: 777 },
    })
    const refreshedItem = cardOf("career-ac", refreshed)
    await wrapper.setProps({ item: refreshedItem })
    expect(labelOf(wrapper)).toBe(refreshedItem.alternate!.label)
    expect(valueOf(wrapper, "dashboard-career-ac")).toBe("777")
    expect(root.attributes("aria-pressed")).toBe("true")
    await root.trigger("keydown", { key: "Escape" })
    await nextTick()
    expect(labelOf(wrapper)).toBe(refreshedItem.primary.label)
    expect(valueOf(wrapper, "dashboard-career-ac")).toBe("999")
  })

  it("没有提交备选（旧后端）的卡：无提示、无控件语义，hover / focus / Enter 都不切", async () => {
    const item = cardOf("career-ac", metrics({ submits: null }))
    const wrapper = mountCard(item)
    const root = rootOf(wrapper)
    expect(root.attributes("role")).toBeUndefined()
    expect(root.attributes("tabindex")).toBeUndefined()
    expect(root.attributes("aria-pressed")).toBeUndefined()
    expect(root.attributes("data-showing")).toBeUndefined()
    expect(wrapper.find(".home-stat-switch").exists()).toBe(false)
    expect(wrapper.findAll(".home-stat-switch-opt")).toHaveLength(0)
    expect(wrapper.findAll(".home-stat-face")).toHaveLength(1)
    expect(wrapper.get(".home-stat-face").attributes("data-face")).toBe("ac")
    const ariaLabel = root.attributes("aria-label") ?? ""
    expect(ariaLabel).toContain(item.primary.valueText)
    expect(ariaLabel).toContain(item.primary.label)
    await enter(wrapper)
    await advance(300)
    expect(labelOf(wrapper)).toBe(item.primary.label)
    await root.trigger("focus")
    await nextTick()
    expect(labelOf(wrapper)).toBe(item.primary.label)
    await root.trigger("keydown", { key: "Enter" })
    await nextTick()
    expect(labelOf(wrapper)).toBe(item.primary.label)
    expect(valueOf(wrapper, "dashboard-career-ac")).toBe("373")
  })

  it("上期为 0 的面不渲染箭头/破折号与涨跌方向；非零上期仍显示方向与百分比", async () => {
    const zero = metrics({
      week: comparison(0, 0, 0, null, "UP"),
      submits: { ...metrics().submits!, week: comparison(30, 0, 30, null, "UP") },
    })
    const zeroItem = cardOf("week-ac", zero)
    const wrapper = mountCard(zeroItem)
    const root = rootOf(wrapper)
    expect(wrapper.find("[data-testid='dashboard-week-ac-delta']").exists()).toBe(false)
    expect(activeFaceOf(wrapper).text()).toContain(zeroItem.primary.comparison!.caption)
    expect(activeFaceOf(wrapper).text()).not.toContain("↑")
    expect(activeFaceOf(wrapper).text()).not.toContain("—")
    expect(activeFaceOf(wrapper).find(".home-stat-arrow").exists()).toBe(false)
    expect(root.attributes("data-direction")).toBe("NONE")
    expect(root.attributes("aria-label")).not.toContain("—")
    expect(root.attributes("aria-label")).not.toContain("↑")

    await root.trigger("focus")
    await nextTick()
    expect(valueOf(wrapper, "dashboard-week-ac")).toBe("30")
    expect(wrapper.find("[data-testid='dashboard-week-ac-delta']").exists()).toBe(false)
    expect(activeFaceOf(wrapper).text()).toContain(zeroItem.alternate!.comparison!.caption)
    expect(activeFaceOf(wrapper).text()).not.toContain("↑")
    expect(activeFaceOf(wrapper).text()).not.toContain("—")
    expect(root.attributes("data-direction")).toBe("NONE")
    expect(root.attributes("aria-label")).not.toContain("—")
    expect(root.attributes("aria-label")).not.toContain("↑")

    const up = mountCard(cardOf("year-ac"))
    expect(up.get("[data-testid='dashboard-year-ac-delta']").text()).toContain("+355.0%")
    expect(up.get("[data-testid='dashboard-year-ac-delta']").attributes("data-direction")).toBe(
      "UP",
    )
    await rootOf(up).trigger("focus")
    await nextTick()
    expect(up.get("[data-testid='dashboard-year-ac-delta']").text()).toContain("+461.7%")
    expect(up.get("[data-testid='dashboard-year-ac-delta']").attributes("data-direction")).toBe(
      "UP",
    )
  })
})
