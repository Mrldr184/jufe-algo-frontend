/**
 * 经费公示表（/support 的台账区，LedgerTable）：余额为负时必须显示负值。
 *
 * formatAmount 只表达金额绝对值（负数按 0），余额必须走 formatSignedAmount；
 * 否则 -20 会渲染成 ¥0，把「超支」掩盖成「刚好用完」。这里断言用户看到的文本，
 * 不断言 class / 布局 / 内部状态。
 */
import { describe, expect, it } from "vitest"
import { mount } from "@vue/test-utils"
import LedgerTable from "../LedgerTable.vue"
import type { LedgerSummary } from "../../tier"
import type { ExpenseEntry } from "../../types"

const expense = (over: Partial<ExpenseEntry>): ExpenseEntry => ({
  id: "e1",
  category: "SERVER",
  amount: 120,
  description: "云服务器续费（12 月）",
  operator: "财务组",
  occurredAt: "2026-12-01",
  receiptUrl: null,
  ...over,
})

const mountTable = (entries: ExpenseEntry[], summary: LedgerSummary) =>
  mount(LedgerTable, {
    props: { entries, summary },
    global: { stubs: { "font-awesome-icon": true } },
  })

describe("经费公示表余额（用户可见口径）", () => {
  it("余额为负：显示带负号的余额，不被 ¥0 吞掉", () => {
    const wrapper = mountTable([expense({})], { income: 100, expense: 120, balance: -20 })
    const text = wrapper.text()
    expect(text).toContain("-¥20")
    // 收入 / 支出仍按绝对值展示
    expect(text).toContain("¥100")
    expect(text).toContain("¥120")
    // 超支不能被展示成「刚好用完」（¥0 只会在余额被吞掉时出现）
    expect(text).not.toContain("¥0")
    wrapper.unmount()
  })

  it("余额为正：不带负号，每笔支出都可见", () => {
    const rows = [
      expense({ id: "e1" }),
      expense({
        id: "e2",
        category: "PRIZE",
        amount: 180,
        description: "新生赛奖品",
        operator: "赛事组",
        occurredAt: "2026-11-25",
      }),
    ]
    const wrapper = mountTable(rows, { income: 750, expense: 300, balance: 450 })
    const text = wrapper.text()
    expect(text).toContain("¥450")
    expect(text).not.toContain("-¥")
    for (const item of rows) {
      expect(text).toContain(item.description)
    }
    wrapper.unmount()
  })
})
