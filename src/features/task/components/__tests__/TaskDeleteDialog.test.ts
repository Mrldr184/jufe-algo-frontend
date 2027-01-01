/**
 * 任务永久删除确认框：只锁「删的是什么 / 不可恢复 / 怎么确认」这三层。
 *
 * - 标题原文、状态、对象与数字可见；
 * - 必须手工输入标题才能确认，不一致不发请求；
 * - 404（已在别处删掉）由 handler 返回 alreadyDeleted，弹窗按「已删」上报而不是失败。
 */
import { describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import TaskDeleteDialog from "../TaskDeleteDialog.vue"
import type { Task, TaskProgress } from "../../api"
import type { TaskRemoveResult } from "../../useTaskDetail"

const TASK = {
  id: "t-1",
  title: "第 13 周训练任务",
  description: "说明",
  creator_id: "u-1",
  creator_role: "TEACHER",
  start_at: "2026-12-01T00:00:00Z",
  due_at: "2026-12-08T00:00:00Z",
  status: "ACTIVE",
  created_at: "2026-11-30T00:00:00Z",
  updated_at: "2026-11-30T00:00:00Z",
  archived_at: null,
  targets: [{ type: "CLASS", target_id: "c-1", name: "2202 班" }],
  items: [],
  item_count: 2,
  my_completed: null,
} as unknown as Task

const PROGRESS = {
  task_id: "t-1",
  status: "ACTIVE",
  totals: { done: 1, total: 3, percent: 33.3 },
  members: [],
  from_snapshot: false,
  generated_at: "2026-12-09T00:00:00Z",
} as unknown as TaskProgress

const mountDialog = (
  submitHandler: (confirmTitle: string) => Promise<TaskRemoveResult>,
  overrides: Record<string, unknown> = {},
) =>
  mount(TaskDeleteDialog, {
    attachTo: document.body,
    props: {
      open: true,
      task: TASK,
      progress: PROGRESS,
      submitHandler,
      ...overrides,
    },
    global: {
      stubs: {
        teleport: true,
        AppButton: { template: '<button v-bind="$attrs"><slot /></button>' },
      },
    },
  })

const confirmButton = (wrapper: ReturnType<typeof mountDialog>) =>
  wrapper.find('[data-testid="task-delete-confirm"]')

describe("任务永久删除确认框", () => {
  it("写清删了什么与不可恢复，并显示数字", () => {
    const wrapper = mountDialog(async () => ({ message: "", removed: true, alreadyDeleted: false }))
    expect(
      wrapper.find('[data-testid="task-delete-irreversible"]').text().trim().length,
    ).toBeGreaterThan(0)
    expect(wrapper.text()).toContain(TASK.title)
    const counts = wrapper.get('[data-testid="task-delete-counts"]')
    expect(counts.attributes("data-item-count")).toBe(String(TASK.item_count))
    expect(counts.attributes("data-target-count")).toBe(String(TASK.targets.length))
    expect(wrapper.find('[data-testid="task-delete-progress"]').text()).toContain(
      PROGRESS.totals.done + " / " + PROGRESS.totals.total,
    )
    wrapper.unmount()
  })

  it("必须输入标题原文才能删：不一致时按钮禁用且不发请求", async () => {
    const submit = vi.fn(async () => ({ message: "", removed: true, alreadyDeleted: false }))
    const wrapper = mountDialog(submit)

    expect(confirmButton(wrapper).attributes("disabled")).toBeDefined()
    await wrapper
      .find('[data-testid="task-delete-confirm-title"]')
      .setValue(TASK.title.slice(0, -1))
    await wrapper.find('[data-testid="task-delete-confirm"]').trigger("click")
    expect(submit).not.toHaveBeenCalled()

    await wrapper
      .find('[data-testid="task-delete-confirm-title"]')
      .setValue("  " + TASK.title + "  ")
    expect(confirmButton(wrapper).attributes("disabled")).toBeUndefined()
    await wrapper.find('[data-testid="task-delete-confirm"]').trigger("click")
    await vi.waitFor(() => expect(submit).toHaveBeenCalledWith(TASK.title))
    await vi.waitFor(() => expect(wrapper.emitted("deleted")?.[0]).toEqual([false]))
    wrapper.unmount()
  })

  it("404 视为已被删除：按「已删」上报，而不是报删除失败", async () => {
    const wrapper = mountDialog(async () => ({ message: "", removed: true, alreadyDeleted: true }))
    await wrapper.find('[data-testid="task-delete-confirm-title"]').setValue(TASK.title)
    await wrapper.find('[data-testid="task-delete-confirm"]').trigger("click")
    await vi.waitFor(() => expect(wrapper.emitted("deleted")?.[0]).toEqual([true]))
    wrapper.unmount()
  })
})
