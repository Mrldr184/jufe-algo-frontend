/**
 * 新增名单学生弹窗：只锁「能不能提交、提交了什么、失败了给不给下一步」。
 *
 * 契约来源：private.yaml postRosterStudent（学号 10 位、姓名 1..64、学院/专业必填可空串、
 * 两个班级列可各自为 null 但不能同时为 null；重复学号 409）。
 */
import { describe, expect, it, vi } from "vitest"
import { nextTick } from "vue"
import { mount } from "@vue/test-utils"
import RosterStudentCreateDialog from "../RosterStudentCreateDialog.vue"
import type { RosterClassOption, RosterStudentCreateRequest } from "../../api"

const CLASSES = [
  { id: "c-admin", type: "ADMIN", name: "2202 班", status: "ACTIVE" },
  { id: "c-elective", type: "ELECTIVE", name: "数据结构选课班", status: "ACTIVE" },
] as unknown as RosterClassOption[]

const STUDENT_ID = "2205910003"
const STUDENT_NAME = "丙三"

const mountDialog = (handler = vi.fn(async () => "")) =>
  mount(RosterStudentCreateDialog, {
    attachTo: document.body,
    props: { open: true, classes: CLASSES, submitHandler: handler },
    global: {
      stubs: {
        // AppModal 用 Teleport 到 body：测试里就地渲染，才好在 wrapper 上查元素
        teleport: true,
        AppButton: { template: '<button v-bind="$attrs"><slot /></button>' },
      },
    },
  })

const saveButton = (wrapper: ReturnType<typeof mountDialog>) =>
  wrapper.find('[data-testid="roster-create-save"]')

const fill = async (
  wrapper: ReturnType<typeof mountDialog>,
  values: { studentId?: string; name?: string; adminClass?: string } = {},
): Promise<void> => {
  await wrapper
    .find('[data-testid="roster-create-student-id"]')
    .setValue(values.studentId ?? STUDENT_ID)
  await wrapper.find('[data-testid="roster-create-name"]').setValue(values.name ?? STUDENT_NAME)
  if (values.adminClass) {
    await wrapper.find('[data-testid="roster-create-admin-class"]').setValue(values.adminClass)
  }
  await nextTick()
}

describe("新增名单学生弹窗", () => {
  it("学号不是 10 位数字：保存禁用，点也不发请求", async () => {
    const handler = vi.fn(async () => "")
    const wrapper = mountDialog(handler)
    await fill(wrapper, { studentId: "220591" })
    expect(saveButton(wrapper).attributes("disabled")).toBeDefined()
    await saveButton(wrapper).trigger("click")
    expect(handler).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it("两个班级都未分配：保存禁用并说明原因（后端同样 422）", async () => {
    const handler = vi.fn(async () => "")
    const wrapper = mountDialog(handler)
    await fill(wrapper)
    expect(saveButton(wrapper).attributes("disabled")).toBeDefined()
    expect(wrapper.find('[data-testid="roster-create-class-error"]').exists()).toBe(true)
    await saveButton(wrapper).trigger("click")
    expect(handler).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it("填了班级后可提交：请求体只带契约字段，成功后把学号交给页面定位", async () => {
    const calls: RosterStudentCreateRequest[] = []
    const handler = vi.fn(async (body: RosterStudentCreateRequest) => {
      calls.push(body)
      return ""
    })
    const wrapper = mountDialog(handler)
    await fill(wrapper, { adminClass: "c-admin" })
    await wrapper.find('[data-testid="roster-create-college"]').setValue(" 信息管理学院 ")
    await wrapper.find('[data-testid="roster-create-major"]').setValue(" 计算机科学与技术 ")

    expect(saveButton(wrapper).attributes("disabled")).toBeUndefined()
    await saveButton(wrapper).trigger("click")
    await vi.waitFor(() => expect(wrapper.emitted("created")).toBeTruthy())

    expect(calls).toHaveLength(1)
    expect(calls[0]).toEqual({
      student_id: STUDENT_ID,
      name: STUDENT_NAME,
      college: "信息管理学院",
      major: "计算机科学与技术",
      admin_class_id: "c-admin",
      elective_class_id: null,
    })
    // 只填行政班：选课班按 null 提交（不是空串，契约要求 string|null）
    expect(wrapper.emitted("created")?.[0]).toEqual([STUDENT_ID, STUDENT_NAME])
    wrapper.unmount()
  })

  it("只填选课班也能提交（两班至少一个）", async () => {
    const calls: RosterStudentCreateRequest[] = []
    const handler = vi.fn(async (body: RosterStudentCreateRequest) => {
      calls.push(body)
      return ""
    })
    const wrapper = mountDialog(handler)
    await fill(wrapper)
    await wrapper.find('[data-testid="roster-create-elective-class"]').setValue("c-elective")
    await saveButton(wrapper).trigger("click")
    await vi.waitFor(() => expect(calls).toHaveLength(1))
    expect(calls[0]?.admin_class_id).toBeNull()
    expect(calls[0]?.elective_class_id).toBe("c-elective")
    wrapper.unmount()
  })

  it("409（学号已存在）：展示可读提示、不关闭弹窗、不当作成功", async () => {
    const duplicateMessage = "该学号已在名单中，请到列表里用「编辑」修改，而不是再次新增。"
    const handler = vi.fn(async () => duplicateMessage)
    const wrapper = mountDialog(handler)
    await fill(wrapper, { adminClass: "c-admin" })
    await saveButton(wrapper).trigger("click")

    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="error-state"]').text()).toContain(duplicateMessage),
    )
    expect(wrapper.emitted("created")).toBeUndefined()
    expect(wrapper.emitted("close")).toBeUndefined()
    wrapper.unmount()
  })

  it("提交中重复点击只发一次请求", async () => {
    let resolves: (value: string) => void = () => {}
    const handler = vi.fn(
      () =>
        new Promise<string>((resolve) => {
          resolves = resolve
        }),
    )
    const wrapper = mountDialog(handler)
    await fill(wrapper, { adminClass: "c-admin" })
    await saveButton(wrapper).trigger("click")
    await saveButton(wrapper).trigger("click")
    expect(handler).toHaveBeenCalledTimes(1)
    resolves("")
    await vi.waitFor(() => expect(wrapper.emitted("created")).toBeTruthy())
    wrapper.unmount()
  })

  it("没有可选班级时给出去处的提示（这里不会自动建班）", async () => {
    const wrapper = mount(RosterStudentCreateDialog, {
      attachTo: document.body,
      props: { open: true, classes: [], submitHandler: vi.fn(async () => "") },
      global: {
        stubs: {
          teleport: true,
          AppButton: { template: '<button v-bind="$attrs"><slot /></button>' },
        },
      },
    })
    expect(wrapper.find('[data-testid="roster-create-no-class"]').exists()).toBe(true)
    wrapper.unmount()
  })
})
