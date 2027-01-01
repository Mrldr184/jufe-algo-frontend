/**
 * 布置对象选择器：班级按行政班 / 选课班分段，段内保持后端顺序；班级多时按班级名搜索。
 *
 * 只断言学生可观察的结果：每段里有哪些班、段内先后、搜索后还能看到谁、选中回传的 payload。
 * 不锁 DOM 结构与样式。
 */
import { describe, expect, it } from "vitest"
import { mount } from "@vue/test-utils"
import TaskTargetPicker from "../TaskTargetPicker.vue"
import type { TaskClass, TaskTarget } from "../../api"

const klass = (id: string, name: string, type: TaskClass["type"]): TaskClass => ({
  id,
  name,
  type,
  status: "ACTIVE",
  created_at: "2026-12-01T00:00:00Z",
  updated_at: "2026-12-01T00:00:00Z",
})

const CLASSES: TaskClass[] = [
  klass("c-admin-2202", "2202 班", "ADMIN"),
  klass("c-elective-ds", "数据结构选课班", "ELECTIVE"),
  klass("c-admin-2203", "2203 班", "ADMIN"),
]

const mountPicker = (props: Record<string, unknown> = {}) =>
  mount(TaskTargetPicker, {
    props: {
      modelValue: [] as TaskTarget[],
      selfTarget: null,
      classes: CLASSES,
      canCreateClass: true,
      ...props,
    },
  })

const groupText = (wrapper: ReturnType<typeof mountPicker>, type: string): string =>
  wrapper.find('[data-testid="target-class-group-' + type + '"]').text()

describe("布置对象选择器（班级分组 + 搜索）", () => {
  it("班级分成行政班 / 选课班两段，每段只放本类班级", () => {
    const wrapper = mountPicker()

    const admin = groupText(wrapper, "ADMIN")
    expect(admin).toContain(CLASSES[0]!.name)
    expect(admin).toContain(CLASSES[2]!.name)
    expect(admin).not.toContain(CLASSES[1]!.name)

    const elective = groupText(wrapper, "ELECTIVE")
    expect(elective).toContain(CLASSES[1]!.name)
    expect(elective).not.toContain(CLASSES[0]!.name)
    expect(elective).not.toContain(CLASSES[2]!.name)

    wrapper.unmount()
  })

  it("段内保持后端顺序：2202 在 2203 之前，前端不重排", () => {
    const wrapper = mountPicker()
    const admin = groupText(wrapper, "ADMIN")
    expect(admin.indexOf(CLASSES[0]!.name)).toBeLessThan(admin.indexOf(CLASSES[2]!.name))
    wrapper.unmount()
  })

  it("两段都能多选：跨段选中回传 CLASS 目标，payload 形状不变", async () => {
    const wrapper = mountPicker()
    await wrapper.find('[data-testid="target-class-c-admin-2202"]').trigger("change")
    expect(wrapper.emitted("update:modelValue")?.[0]?.[0]).toEqual([
      { type: "CLASS", target_id: "c-admin-2202", name: "2202 班" },
    ])

    await wrapper.setProps({
      modelValue: wrapper.emitted("update:modelValue")?.[0]?.[0] as TaskTarget[],
    })
    await wrapper.find('[data-testid="target-class-c-elective-ds"]').trigger("change")
    expect(wrapper.emitted("update:modelValue")?.[1]?.[0]).toEqual([
      { type: "CLASS", target_id: "c-admin-2202", name: "2202 班" },
      { type: "CLASS", target_id: "c-elective-ds", name: "数据结构选课班" },
    ])

    // 父组件把两次结果都回写后，两段的勾选状态同时成立
    await wrapper.setProps({
      modelValue: wrapper.emitted("update:modelValue")?.[1]?.[0] as TaskTarget[],
    })
    const adminBox = wrapper.find('[data-testid="target-class-c-admin-2202"]')
    const electiveBox = wrapper.find('[data-testid="target-class-c-elective-ds"]')
    expect((adminBox.element as HTMLInputElement).checked).toBe(true)
    expect((electiveBox.element as HTMLInputElement).checked).toBe(true)
    wrapper.unmount()
  })

  it("按班级名搜索：只剩命中的段，清空后两段都回来", async () => {
    const wrapper = mountPicker()
    const search = wrapper.find('[data-testid="target-class-search"]')

    await search.setValue("选课")
    expect(groupText(wrapper, "ELECTIVE")).toContain(CLASSES[1]!.name)
    expect(wrapper.find('[data-testid="target-class-group-ADMIN"]').exists()).toBe(false)

    await search.setValue("2202")
    const admin = groupText(wrapper, "ADMIN")
    expect(admin).toContain(CLASSES[0]!.name)
    expect(admin).not.toContain(CLASSES[2]!.name)
    expect(wrapper.find('[data-testid="target-class-group-ELECTIVE"]').exists()).toBe(false)

    await search.setValue("   ")
    expect(wrapper.find('[data-testid="target-class-group-ADMIN"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="target-class-group-ELECTIVE"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it("搜索无结果：给空态提示，且不再列出任何班级段", async () => {
    const wrapper = mountPicker()
    await wrapper.find('[data-testid="target-class-search"]').setValue("不存在的班")
    expect(wrapper.find('[data-testid="target-class-empty"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="target-class-group-ADMIN"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="target-class-group-ELECTIVE"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it("搜索只收窄可见范围：已选班级仍留在已选列表，可继续移除", async () => {
    const wrapper = mountPicker({
      modelValue: [{ type: "CLASS", target_id: "c-admin-2202", name: "2202 班" }] as TaskTarget[],
    })
    await wrapper.find('[data-testid="target-class-search"]').setValue("选课")
    expect(wrapper.find('[data-testid="target-class-group-ADMIN"]').exists()).toBe(false)

    const chips = wrapper.findAll('[data-testid="selected-target"]')
    expect(chips).toHaveLength(1)
    expect(chips[0]!.text()).toContain(CLASSES[0]!.name)
    wrapper.unmount()
  })
})
