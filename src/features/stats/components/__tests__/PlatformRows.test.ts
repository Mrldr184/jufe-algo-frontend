/**
 * W6-06：平台明细行（固定 6 平台顺序、缺失补 0、AC 占比条宽度）。
 */
import { describe, expect, it } from "vitest"
import { mount } from "@vue/test-utils"
import PlatformRows from "../PlatformRows.vue"

describe("平台明细行（W6-06）", () => {
  it("固定输出 6 行（AtCoder→QOJ），缺失平台显示 0，占比按总 AC 计算", () => {
    const wrapper = mount(PlatformRows, {
      props: {
        platforms: [
          { platform: "AtCoder", ac: 25, submit: 50 },
          { platform: "LeetCode", ac: 75, submit: 75 },
        ],
        totalAc: 100,
      },
    })
    const rows = wrapper.findAll(".prow:not(.ph)")
    expect(rows).toHaveLength(6)
    expect(rows.map((row) => row.find(".pn").text())).toEqual([
      "AtCoder",
      "CodeForces",
      "牛客",
      "洛谷",
      "力扣",
      "QOJ",
    ])
    // 未提供的平台补 0
    expect(rows[1]!.text()).toContain("0")
    // 25% / 75% 占比条
    expect(rows[0]!.find(".pb b").attributes("style")).toContain("width: 25%")
    expect(rows[4]!.find(".pb b").attributes("style")).toContain("width: 75%")
    wrapper.unmount()
  })

  it("不传 totalAc 时用 AC 之和做分母；dense 只加紧凑类", () => {
    const wrapper = mount(PlatformRows, {
      props: {
        platforms: [
          { platform: "AtCoder", ac: 1, submit: 2 },
          { platform: "CodeForces", ac: 3, submit: 4 },
        ],
        showHeader: false,
        dense: true,
      },
    })
    expect(wrapper.classes()).toContain("is-dense")
    expect(wrapper.find(".ph").exists()).toBe(false)
    expect(wrapper.findAll(".prow")).toHaveLength(6)
    // 1 / (1+3) = 25%
    expect(wrapper.findAll(".prow")[0]!.find(".pb b").attributes("style")).toContain("width: 25%")
    wrapper.unmount()
  })
})
