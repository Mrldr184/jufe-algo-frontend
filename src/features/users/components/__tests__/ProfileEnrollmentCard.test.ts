/**
 * 学籍信息卡：班级 ClassRef | null → 暂无信息；学号/状态。
 */
import { describe, expect, it } from "vitest"
import { mount } from "@vue/test-utils"
import ProfileEnrollmentCard from "../ProfileEnrollmentCard.vue"

const ADMIN_CLASS = { id: "c1", name: "软件工程251" }
const STUDENT_ID = "2202506853"

const mountCard = (props: Record<string, unknown> = {}) =>
  mount(ProfileEnrollmentCard, {
    props: {
      adminClass: ADMIN_CLASS,
      electiveClass: null,
      studentId: STUDENT_ID,
      status: "ACTIVE",
      ...props,
    },
  })

describe("学籍信息卡", () => {
  it("有班级显示名称，null 显示「暂无信息」；副标题为教务处名单口径", () => {
    const wrapper = mountCard()
    expect(wrapper.get('[data-testid="enrollment-admin"]').text()).toBe(ADMIN_CLASS.name)
    expect(wrapper.get('[data-testid="enrollment-admin"]').attributes("data-empty")).toBe("false")
    const elective = wrapper.get('[data-testid="enrollment-elective"]')
    expect(elective.attributes("data-empty")).toBe("true")
    expect(elective.text().trim().length).toBeGreaterThan(0)
    expect(wrapper.get('[data-testid="enrollment-subtitle"]').text().trim().length).toBeGreaterThan(
      0,
    )
    expect(wrapper.get('[data-testid="enrollment-student-id"]').text()).toBe(STUDENT_ID)
    const status = wrapper.get('[data-testid="enrollment-status"]')
    expect(status.attributes("data-status")).toBe("ACTIVE")
    expect(status.text().trim().length).toBeGreaterThan(0)
    wrapper.unmount()
  })

  it("两个班级都为空时仍显示暂无信息，不把空值当异常", () => {
    const wrapper = mountCard({ adminClass: null, electiveClass: null })
    const admin = wrapper.get('[data-testid="enrollment-admin"]')
    const elective = wrapper.get('[data-testid="enrollment-elective"]')
    expect(admin.attributes("data-empty")).toBe("true")
    expect(elective.attributes("data-empty")).toBe("true")
    expect(admin.text()).toBe(elective.text())
    expect(wrapper.get('[data-testid="enrollment-student-id"]').text()).toBe(STUDENT_ID)
    wrapper.unmount()
  })

  it("学号为空显示「未绑定」，状态为空显示「—」", () => {
    const wrapper = mountCard({ studentId: null, status: null })
    const studentId = wrapper.get('[data-testid="enrollment-student-id"]')
    expect(studentId.attributes("data-bound")).toBe("false")
    expect(studentId.text().trim().length).toBeGreaterThan(0)
    const status = wrapper.get('[data-testid="enrollment-status"]')
    expect(status.attributes("data-status")).toBe("")
    expect(status.text()).toBe("—")
    wrapper.unmount()
  })
})
