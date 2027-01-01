/**
 * 团队统计卡五态：loading / error+retry / empty / data / 缺失值「—」。
 */
import { describe, expect, it } from "vitest"
import { mount } from "@vue/test-utils"
import TeamStatsCard from "../TeamStatsCard.vue"
import { TEAM_STATISTICS } from "@/test/msw/teamHandlers"

const stubs = {
  "font-awesome-icon": true,
  AppButton: { template: '<button v-bind="$attrs"><slot /></button>' },
}

const mountCard = (props: Record<string, unknown>) =>
  mount(TeamStatsCard, { props, global: { stubs } })

describe("团队统计卡五态（W4-11）", () => {
  it("加载态：显示读取提示", () => {
    const wrapper = mountCard({ loading: true, error: "", statistics: null })
    expect(wrapper.find('[data-testid="loading-state"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it("错误态：展示错误文案并可重试", async () => {
    const failureDetail = "统计接口超时"
    const wrapper = mountCard({ loading: false, error: failureDetail, statistics: null })
    expect(wrapper.find('[data-testid="error-state"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="error-state"]').text()).toContain(failureDetail)
    const retry = wrapper.find('[data-testid="error-retry"]')
    expect(retry).toBeTruthy()
    await retry!.trigger("click")
    expect(wrapper.emitted("retry")).toBeTruthy()
    wrapper.unmount()
  })

  it("空态：无统计快照时给原因与动作位", () => {
    const wrapper = mountCard({ loading: false, error: "", statistics: null })
    expect(wrapper.find('[data-testid="empty-state"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it("数据态：成员/累计已解决/本周已解决/人均已解决/本周活跃", () => {
    const wrapper = mountCard({ loading: false, error: "", statistics: TEAM_STATISTICS })
    expect(wrapper.text()).toContain("1,234")
    expect(wrapper.text()).toContain("56")
    expect(wrapper.text()).toContain("411.3")
    expect(wrapper.text()).toContain("3")
    expect(wrapper.text()).toContain("2")
    wrapper.unmount()
  })

  it("缺失 active_members 显示「—」，不兜成 0", () => {
    const wrapper = mountCard({
      loading: false,
      error: "",
      statistics: { ...TEAM_STATISTICS, active_members: undefined },
    })
    expect(wrapper.text()).toContain("—")
    wrapper.unmount()
  })
})
