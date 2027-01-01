/**
 * 任务详情：没有成员时的 0 分母不给「0/0 · 0.0%」。
 *
 * 契约把 0 分母定义成 0%，前端不能照抄成「完成率 0.0%」——
 * 没有可统计对象与「完成率真的是 0」是两件事（0 与没有数据必须可区分）。
 */
import { describe, expect, it } from "vitest"
import { mount } from "@vue/test-utils"
import TaskProgressTable from "../TaskProgressTable.vue"
import TaskStatisticsCard from "../TaskStatisticsCard.vue"

const TASK = { id: "01930000-0000-7000-8000-000000000901", items: [] }

const mountProgress = (total: number, members: unknown[] = []) =>
  mount(TaskProgressTable, {
    props: {
      task: TASK as never,
      progress: { totals: { done: 0, total, percent: total === 0 ? 0 : 0 }, members } as never,
    },
    global: {
      stubs: {
        RouterLink: { props: ["to"], template: '<a :href="String(to)"><slot /></a>' },
      },
    },
  })

const mountStats = (totalMembers: number) =>
  mount(TaskStatisticsCard, {
    props: {
      statistics: {
        done_members: 0,
        total_members: totalMembers,
        completion_rate: 0,
        generated_at: "2026-12-08T03:00:00Z",
        from_snapshot: false,
        items: [],
      } as never,
    },
  })

describe("任务详情的 0 分母", () => {
  it("没有成员：进度卡头给空态，不渲染 0/0 与 0.0%", () => {
    const wrapper = mountProgress(0)
    expect(wrapper.find('[data-testid="task-progress-no-members"]').exists()).toBe(true)
    expect(wrapper.text()).not.toContain("0/0")
    expect(wrapper.text()).not.toContain("0.0%")
    wrapper.unmount()
  })

  it("有成员：正常的 x/y 与百分比照常显示（对照组）", () => {
    const wrapper = mountProgress(4, [
      { user_id: "u1", name: "张三", class_name: null, team_name: null, items: [] },
    ])
    expect(wrapper.text()).toContain("0/4")
    expect(wrapper.text()).toContain("0.0%")
    expect(wrapper.find('[data-testid="task-progress-no-members"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it("没有成员：统计卡的完成率显示「—」，不显示 0.0%", () => {
    const wrapper = mountStats(0)
    expect(wrapper.get('[data-testid="task-stats-completion-rate"]').text()).toBe("—")
    expect(wrapper.text()).not.toContain("0.0%")
    wrapper.unmount()
  })

  it("有成员：完成率是真正的百分比（对照组）", () => {
    const wrapper = mountStats(4)
    expect(wrapper.get('[data-testid="task-stats-completion-rate"]').text()).toBe("0.0%")
    wrapper.unmount()
  })
})
