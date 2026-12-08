/**
 * W6-06：名单 diff 预览面板（新增/变更文案、不自动移除提示、提交按钮只在 PREVIEWED 出现）。
 */
import { describe, expect, it } from "vitest"
import { mount } from "@vue/test-utils"
import RosterDiffPanel from "../RosterDiffPanel.vue"
import { ROSTER_BATCH } from "@/test/msw/handlers"

const mountPanel = (batch: Record<string, unknown> | null = ROSTER_BATCH) =>
  mount(RosterDiffPanel, { props: { batch } })

describe("名单 diff 预览面板（W6-06）", () => {
  it("PREVIEWED：展示行数统计/新增/变更、明确「还没有写库」「不会被移除」，提交派发批次", async () => {
    const wrapper = mountPanel()
    expect(wrapper.text()).toContain("rosters-2202.xlsx")
    expect(wrapper.text()).toContain("共 3 行")
    expect(wrapper.text()).toContain("新增 2")
    expect(wrapper.text()).toContain("变更 1")
    expect(wrapper.text()).toContain("还没有写库")
    expect(wrapper.text()).toContain("不会被移除")
    // 变更列是中文口径，不是后端枚举原文
    expect(wrapper.text()).toContain("新增")
    expect(wrapper.text()).not.toContain("ADDED")

    await wrapper.find("[data-testid='commit-roster']").trigger("click")
    expect(wrapper.emitted("commit")?.[0]?.[0]).toMatchObject({ id: ROSTER_BATCH.id })
    wrapper.unmount()
  })

  it("COMMITTED：显示提交时间，且不再提供提交按钮", () => {
    const wrapper = mountPanel({
      ...ROSTER_BATCH,
      status: "COMMITTED",
      committed_at: "2026-12-08T08:20:00Z",
    })
    expect(wrapper.text()).toContain("该批次已提交")
    expect(wrapper.text()).not.toContain("还没有写库")
    expect(wrapper.find("[data-testid='commit-roster']").exists()).toBe(false)
    wrapper.unmount()
  })

  it("diff 为空给明确的空态；batch 为 null 时整个面板不渲染", () => {
    const empty = mountPanel({
      ...ROSTER_BATCH,
      diff: { total: 0, added: 0, updated: 0, unchanged: 0, changes: [] },
    })
    expect(empty.text()).toContain("这个文件没有可展示的变更明细")
    expect(empty.find("[data-testid='commit-roster']").exists()).toBe(true)

    const none = mountPanel(null)
    expect(none.text()).toBe("")
    none.unmount()
    empty.unmount()
  })
})
