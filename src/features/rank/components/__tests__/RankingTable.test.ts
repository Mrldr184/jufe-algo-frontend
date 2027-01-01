/**
 * 排行榜表格（null 周增量 → 「—」、空态、错误重试）。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { h } from "vue"
import { flushPromises } from "@vue/test-utils"
import { ROUTER_LINK_STUB, createTestPinia, mountWithPinia, signIn } from "@/test/helpers"
import RankingTable from "../RankingTable.vue"
import { rankingsPage } from "@/test/msw/handlers"
import type { RankingRow } from "../../api"

const stubs = { RouterLink: ROUTER_LINK_STUB }

const SELF_ID = "01930000-0000-7000-8000-000000000001"

const signInSelf = (id = SELF_ID, name = "张三"): void => {
  signIn("STUDENT", { user: { id, name } })
}

const makeRow = (overrides: Record<string, unknown> = {}): Record<string, unknown> => ({
  rank: 65,
  user_id: SELF_ID,
  username: "s20230001",
  name: "张三",
  role: "STUDENT",
  class_name: "2202 班",
  team_name: null,
  score: 420,
  week_score: 12,
  last_submit_at: null,
  ...overrides,
})

const myRankOf = (overrides: Record<string, unknown> = {}): RankingRow =>
  makeRow(overrides) as unknown as RankingRow

describe("排行榜表格（W6-06）", () => {
  beforeEach(() => {
    createTestPinia()
  })

  it("null 周增量显示「—」而不是 0；名次/分数/班级/团队正常渲染", () => {
    const wrapper = mountWithPinia(RankingTable, {
      props: { rows: rankingsPage().items as unknown as Record<string, unknown>[] },
      stubs,
    })
    const items = rankingsPage().items
    const rows = wrapper.findAll('[data-testid="data-row"]')
    expect(rows[0]!.text()).toContain(items[0]!.name)
    expect(rows[0]!.text()).toContain(items[0]!.class_name)
    expect(rows[0]!.text()).toContain(items[0]!.team_name)
    expect(rows[0]!.text()).toContain("420")

    const li = rows[1]!.findAll('[data-testid="data-cell"]').map((cell) => cell.text())
    // 李四没有团队、没有周增量、没有最近提交
    expect(li).toContain("—")
    expect(li).not.toContain("0")
    wrapper.unmount()
  })

  it("名次 / 已解决题数缺失显示「—」，不兜 0（先判空再转数字）", () => {
    const wrapper = mountWithPinia(RankingTable, {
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
      stubs,
    })
    const cells = wrapper.findAll('[data-testid="data-cell"]').map((cell) => cell.text())
    expect(cells).toContain("—")
    expect(cells).not.toContain("0")
    wrapper.unmount()
  })

  it("榜单列名按新口径：已解决题数（score 字段语义不变）", () => {
    const wrapper = mountWithPinia(RankingTable, { props: { rows: [] } })
    const scoreHeader = wrapper.get('[data-testid="data-header"][data-column-key="score"]')
    expect(scoreHeader.text().trim().length).toBeGreaterThan(0)
    wrapper.unmount()
  })

  it("空列表给空态；有 #empty 插槽时由页面补动作", () => {
    const empty = mountWithPinia(RankingTable, { props: { rows: [] } })
    expect(empty.find('[data-testid="table-empty"]').exists()).toBe(true)
    empty.unmount()

    const withAction = mountWithPinia(RankingTable, {
      props: { rows: [] },
      slots: { empty: () => h("button", { class: "refresh-rank" }, "刷新") },
    })
    expect(withAction.find('[data-testid="table-empty"]').exists()).toBe(true)
    expect(withAction.find("button.refresh-rank").exists()).toBe(true)
    withAction.unmount()
  })

  it("错误态给重试并派发 retry", async () => {
    const failed = mountWithPinia(RankingTable, {
      props: { rows: [], errorText: "rank-service-down" },
    })
    const errorState = failed.get('[data-testid="error-state"]')
    expect(errorState.text()).toContain("rank-service-down")
    await failed.get('[data-testid="error-retry"]').trigger("click")
    expect(failed.emitted("retry")).toHaveLength(1)
    failed.unmount()
  })

  it("每行姓名与头像链接到该用户主页，user_id 空白时不生成链接", () => {
    const wrapper = mountWithPinia(RankingTable, {
      props: { rows: rankingsPage().items as unknown as Record<string, unknown>[] },
      stubs,
    })
    const items = rankingsPage().items
    const links = wrapper.findAll('a[href^="/users/"]')
    expect(links.map((link) => link.attributes("href"))).toEqual([
      "/users/01930000-0000-7000-8000-000000000701",
      "/users/01930000-0000-7000-8000-000000000702",
    ])
    expect(links[0]!.attributes("aria-label")).toContain(items[0]!.name)
    expect(links[0]!.text()).toContain(items[0]!.name)
    wrapper.unmount()

    const missing = mountWithPinia(RankingTable, {
      props: {
        rows: [
          { ...rankingsPage().items[0], user_id: "   " } as unknown as Record<string, unknown>,
        ],
      },
      stubs,
    })
    expect(missing.findAll('a[href^="/users/"]')).toHaveLength(0)
    expect(missing.text()).toContain(items[0]!.name)
    missing.unmount()
  })
})

describe("排行榜表格 · 我的排名与本人标记", () => {
  beforeEach(() => {
    createTestPinia()
  })

  it("myRank 非空：置顶条给出名次、姓名、[我]、score 与本周值，并链接本人主页", () => {
    signInSelf()
    const myRank = myRankOf()
    const wrapper = mountWithPinia(RankingTable, {
      props: {
        rows: [makeRow({ rank: 1, user_id: "other", name: "李四" })],
        myRank,
      },
      stubs,
    })
    const bar = wrapper.get('[data-testid="my-rank-bar"]')
    expect(bar.attributes("aria-label")).toBeTruthy()
    expect(bar.text()).toContain("65")
    expect(bar.text()).toContain(myRank.name)
    expect(bar.find('[data-testid="me-badge"]').exists()).toBe(true)
    const labels = bar.findAll("dt").map((node) => node.text())
    expect(labels).toHaveLength(2)
    expect(labels.every((label) => label.trim().length > 0)).toBe(true)
    expect(new Set(labels).size).toBe(2)
    expect(bar.text()).toContain("420")
    expect(bar.text()).toContain("12")
    const link = bar.get('a[href="/users/' + SELF_ID + '"]')
    expect(link.attributes("aria-label")).toContain(myRank.name)
    expect(link.text()).toContain(myRank.name)
    wrapper.unmount()
  })

  it("myRank 为 null 或未传：不渲染置顶条，空态/错误仍照常显示", () => {
    const empty = mountWithPinia(RankingTable, { props: { rows: [], myRank: null } })
    expect(empty.find('[data-testid="my-rank-bar"]').exists()).toBe(false)
    expect(empty.find('[data-testid="table-empty"]').exists()).toBe(true)
    empty.unmount()

    const missing = mountWithPinia(RankingTable, {
      props: { rows: rankingsPage().items as unknown as Record<string, unknown>[] },
      stubs,
    })
    expect(missing.find('[data-testid="my-rank-bar"]').exists()).toBe(false)
    expect(missing.findAll('[data-testid="data-row"]')).toHaveLength(2)
    missing.unmount()

    const failed = mountWithPinia(RankingTable, {
      props: { rows: [], errorText: "rank-service-down" },
    })
    expect(failed.find('[data-testid="my-rank-bar"]').exists()).toBe(false)
    expect(failed.get('[data-testid="error-state"]').text()).toContain("rank-service-down")
    failed.unmount()
  })

  it("myRank 有值但当前页为空：置顶条仍在，不挤掉空态", () => {
    const wrapper = mountWithPinia(RankingTable, {
      props: { rows: [], myRank: myRankOf({ rank: 65, score: 7, week_score: 3 }) },
      stubs,
    })
    expect(wrapper.find('[data-testid="my-rank-bar"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="table-empty"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it("当前页有本人：置顶条与本人行同时出现，只有本人行标「我」并高亮", () => {
    signInSelf(SELF_ID, "张三")
    const wrapper = mountWithPinia(RankingTable, {
      props: {
        rows: [
          // 同名不同人：不能按姓名误标
          makeRow({ rank: 1, user_id: "other", name: "张三" }),
          makeRow({ rank: 2, user_id: SELF_ID, name: "张同学" }),
        ],
        myRank: myRankOf({ name: "张同学" }),
      },
      stubs,
    })
    const rows = wrapper.findAll('[data-testid="data-row"]')
    expect(rows).toHaveLength(2)
    expect(rows[0]!.find('[data-testid="me-badge"]').exists()).toBe(false)
    expect(rows[1]!.find('[data-testid="me-badge"]').exists()).toBe(true)
    // 本人行高亮状态类，属行为状态断言
    expect(rows[0]!.classes()).not.toContain("rank-self-row")
    expect(rows[1]!.classes()).toContain("rank-self-row")
    expect(wrapper.find('[data-testid="my-rank-bar"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it("本人不在当前页：置顶条仍显示，但没有任何行被标成自己", () => {
    signInSelf(SELF_ID)
    const wrapper = mountWithPinia(RankingTable, {
      props: {
        rows: [
          makeRow({ rank: 1, user_id: "other-1", name: "李四" }),
          makeRow({ rank: 2, user_id: "other-2", name: "王五" }),
        ],
        myRank: myRankOf({ rank: 65 }),
      },
      stubs,
    })
    for (const row of wrapper.findAll('[data-testid="data-row"]')) {
      expect(row.find('[data-testid="me-badge"]').exists()).toBe(false)
      expect(row.classes()).not.toContain("rank-self-row")
    }
    const bar = wrapper.get('[data-testid="my-rank-bar"]')
    expect(bar.text()).toContain("65")
    // 不在当前页就没有可定位的行：不显示无效按钮
    expect(wrapper.find('[data-testid="my-rank-locate"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it("本人行在当前页才显示「定位到我」；点击滚动本人行并短暂高亮", async () => {
    signInSelf(SELF_ID, "张三")
    const scroll = vi.fn()
    const original = Element.prototype.scrollIntoView
    Element.prototype.scrollIntoView = scroll as unknown as typeof Element.prototype.scrollIntoView
    try {
      const wrapper = mountWithPinia(RankingTable, {
        props: {
          rows: [
            makeRow({ rank: 1, user_id: "other", name: "李四" }),
            makeRow({ rank: 2, user_id: SELF_ID, name: "张三" }),
          ],
          myRank: myRankOf({ rank: 2 }),
        },
        stubs,
      })
      const locate = wrapper.get('[data-testid="my-rank-locate"]')
      expect(locate.text().trim().length).toBeGreaterThan(0)
      expect(locate.attributes("aria-hidden")).toBeUndefined()
      expect(locate.attributes("disabled")).toBeUndefined()
      vi.useFakeTimers()
      await locate.trigger("click")
      await flushPromises()
      expect(scroll).toHaveBeenCalledTimes(1)
      const row = wrapper.findAll('[data-testid="data-row"]')[1]!
      // 定位后的短暂高亮状态类
      expect(row.classes()).toContain("rank-self-located")
      vi.advanceTimersByTime(700)
      await flushPromises()
      expect(row.classes()).not.toContain("rank-self-located")
      wrapper.unmount()
    } finally {
      vi.useRealTimers()
      Element.prototype.scrollIntoView = original
    }
  })

  it("旧后端没有 my_rank：不显示置顶条，但当前页的自己仍被标记", () => {
    signInSelf(SELF_ID)
    const wrapper = mountWithPinia(RankingTable, {
      props: { rows: [makeRow({ rank: 1, user_id: SELF_ID, name: "张三" })] },
      stubs,
    })
    expect(wrapper.find('[data-testid="my-rank-bar"]').exists()).toBe(false)
    const row = wrapper.get('[data-testid="data-row"]')
    expect(row.find('[data-testid="me-badge"]').exists()).toBe(true)
    expect(row.classes()).toContain("rank-self-row")
    wrapper.unmount()
  })

  it("未登录时不误标任何行", () => {
    const wrapper = mountWithPinia(RankingTable, {
      props: { rows: [makeRow({ user_id: "other", name: "李四" })] },
      stubs,
    })
    const row = wrapper.get('[data-testid="data-row"]')
    expect(row.find('[data-testid="me-badge"]').exists()).toBe(false)
    expect(row.classes()).not.toContain("rank-self-row")
    wrapper.unmount()
  })

  it("置顶条的名次/分数缺失时显示「—」而不是 0", () => {
    signInSelf()
    const wrapper = mountWithPinia(RankingTable, {
      props: {
        rows: [],
        myRank: myRankOf({ name: "王五", rank: null, score: null, week_score: null }),
      },
      stubs,
    })
    const bar = wrapper.get('[data-testid="my-rank-bar"]')
    expect(bar.text().match(/—/g)).toHaveLength(3)
    expect(bar.text()).not.toMatch(/(^|\s)0(\s|$)/)
    wrapper.unmount()
  })
})
