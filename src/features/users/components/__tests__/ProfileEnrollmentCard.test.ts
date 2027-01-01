/**
 * 学籍信息卡：班级 ClassRef | null → 暂无信息；学号/状态。
 */
import { describe, expect, it } from "vitest"
import { mount } from "@vue/test-utils"
import ProfileEnrollmentCard from "../ProfileEnrollmentCard.vue"

const mountCard = (props: Record<string, unknown> = {}) =>
  mount(ProfileEnrollmentCard, {
    props: {
      adminClass: { id: "c1", name: "软件工程251" },
      electiveClass: null,
      studentId: "2202506853",
      status: "ACTIVE",
      ...props,
    },
  })

describe("学籍信息卡", () => {
  it("有班级显示名称，null 显示「暂无信息」；副标题为教务处名单口径", () => {
    const wrapper = mountCard()
    expect(wrapper.get('[data-testid="enrollment-admin"]').text()).toBe("软件工程251")
    expect(wrapper.get('[data-testid="enrollment-elective"]').text()).toBe("暂无信息")
    expect(wrapper.get('[data-testid="enrollment-subtitle"]').text()).toBe(
      "来自教务处名单导入，如需调整请联系管理员",
    )
    expect(wrapper.get('[data-testid="enrollment-student-id"]').text()).toBe("2202506853")
    expect(wrapper.get('[data-testid="enrollment-status"]').text()).toBe("正常")
    wrapper.unmount()
  })

  it("两个班级都为空时仍显示暂无信息，不把空值当异常", () => {
    const wrapper = mountCard({ adminClass: null, electiveClass: null })
    expect(wrapper.get('[data-testid="enrollment-admin"]').text()).toBe("暂无信息")
    expect(wrapper.get('[data-testid="enrollment-elective"]').text()).toBe("暂无信息")
    expect(wrapper.get('[data-testid="enrollment-student-id"]').text()).toBe("2202506853")
    wrapper.unmount()
  })

  it("学号为空显示「未绑定」，状态为空显示「—」", () => {
    const wrapper = mountCard({ studentId: null, status: null })
    expect(wrapper.get('[data-testid="enrollment-student-id"]').text()).toBe("未绑定")
    expect(wrapper.get('[data-testid="enrollment-status"]').text()).toBe("—")
    wrapper.unmount()
  })
})
