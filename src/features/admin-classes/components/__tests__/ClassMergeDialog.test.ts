/**
 * 班级合并弹窗（目标班只列同类型在用班、提交成功提示、409 冲突回显）。
 */
import { beforeEach, describe, expect, it } from "vitest"
import { nextTick } from "vue"
import { mount } from "@vue/test-utils"
import { http } from "msw"
import { server } from "@/test/msw/server"
import ClassMergeDialog from "../ClassMergeDialog.vue"
import { ADMIN_CLASS, problemResponse, json } from "@/test/msw/handlers"

const ELECTIVE_CLASS = {
  ...ADMIN_CLASS,
  id: "01930000-0000-7000-8000-000000000302",
  type: "ELECTIVE",
  name: "算法选班",
}

const ARCHIVED_CLASS = {
  ...ADMIN_CLASS,
  id: "01930000-0000-7000-8000-000000000303",
  name: "2101 班（已归档）",
  status: "ARCHIVED",
}

const TARGET_CLASS = {
  ...ADMIN_CLASS,
  id: "01930000-0000-7000-8000-000000000304",
  name: "2201 班",
  member_count: 5,
}

const mountDialog = () =>
  mount(ClassMergeDialog, {
    attachTo: document.body,
    props: { open: true, classes: [ADMIN_CLASS, TARGET_CLASS, ELECTIVE_CLASS, ARCHIVED_CLASS] },
  })

const selectOption = async (testid: string, value: string): Promise<void> => {
  const select = document.querySelector("[data-testid='" + testid + "']") as HTMLSelectElement
  expect(select).toBeTruthy()
  select.value = value
  select.dispatchEvent(new Event("change"))
  await nextTick()
}

describe("班级合并弹窗（W6-06）", () => {
  beforeEach(() => {
    document.body.style.overflow = ""
  })

  it("源班只列在用班；目标班再按同类型 + 排除源班收窄", async () => {
    const wrapper = mountDialog()
    await nextTick()
    const source = document.querySelector("[data-testid='merge-source']") as HTMLSelectElement
    const sourceOptions = Array.from(source.options).map((option) => option.value)
    expect(sourceOptions).toContain(ADMIN_CLASS.id)
    expect(sourceOptions).toContain(TARGET_CLASS.id)
    expect(sourceOptions).not.toContain(ARCHIVED_CLASS.id)
    // 源班可以是任一在用班（含选课班）；目标班才按同类型收窄
    expect(sourceOptions).toContain(ELECTIVE_CLASS.id)

    await selectOption("merge-source", ADMIN_CLASS.id)
    const target = document.querySelector("[data-testid='merge-target']") as HTMLSelectElement
    const targetOptions = Array.from(target.options).map((option) => option.value)
    expect(targetOptions).toContain(TARGET_CLASS.id)
    expect(targetOptions).not.toContain(ADMIN_CLASS.id)
    expect(targetOptions).not.toContain(ELECTIVE_CLASS.id)
    expect(targetOptions).not.toContain(ARCHIVED_CLASS.id)
    wrapper.unmount()
  })

  it("提交成功：POST 带源/目标 ID，展示迁移人数并派发 merged", async () => {
    let body: Record<string, unknown> | null = null
    server.use(
      http.post("/api/class-merges", async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>
        return json({
          source_class: ADMIN_CLASS,
          target_class: TARGET_CLASS,
          moved_members: 2,
        })
      }),
    )
    const wrapper = mountDialog()
    await nextTick()
    await selectOption("merge-source", ADMIN_CLASS.id)
    await selectOption("merge-target", TARGET_CLASS.id)

    const confirm = document.querySelector("[data-testid='confirm-merge']") as HTMLButtonElement
    expect(confirm.disabled).toBe(false)
    confirm.dispatchEvent(new MouseEvent("click", { bubbles: true }))

    await vi.waitFor(() =>
      expect(document.querySelector('[data-testid="merge-done"]')).toBeTruthy(),
    )
    expect(document.querySelector('[data-testid="merge-done"]')?.textContent).toContain("2")
    expect(body).toEqual({
      source_class_id: ADMIN_CLASS.id,
      target_class_id: TARGET_CLASS.id,
    })
    expect(wrapper.emitted("merged")).toHaveLength(1)
    wrapper.unmount()
  })

  it("失败 409（重复合并/状态不符）：展示 problem.detail，不谎报成功", async () => {
    server.use(
      http.post("/api/class-merges", () =>
        problemResponse(409, "FAILED_PRECONDITION", "ERR_MERGE_CONFLICT"),
      ),
    )
    const wrapper = mountDialog()
    await nextTick()
    await selectOption("merge-source", ADMIN_CLASS.id)
    await selectOption("merge-target", TARGET_CLASS.id)
    ;(document.querySelector("[data-testid='confirm-merge']") as HTMLButtonElement).dispatchEvent(
      new MouseEvent("click", { bubbles: true }),
    )
    await vi.waitFor(() =>
      expect(document.querySelector('[data-testid="error-state"]')).toBeTruthy(),
    )
    expect(document.querySelector('[data-testid="error-state"]')?.textContent).toContain(
      "ERR_MERGE_CONFLICT",
    )
    expect(document.querySelector('[data-testid="merge-done"]')).toBeNull()
    expect(wrapper.emitted("merged")).toBeUndefined()
    wrapper.unmount()
  })
})
