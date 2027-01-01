/**
 * 任务详情（成员状态来源 / 归档快照只读 / staff 人工确认）。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { http } from "msw"
import { server } from "@/test/msw/server"
import { createTestPinia, mountPage, signIn } from "@/test/helpers"
import TaskDetailPage from "@/pages/tasks/TaskDetailPage.vue"
import {
  TASK_ACTIVE,
  TASK_ARCHIVED,
  TASK_ITEM_MANUAL_ID,
  TASK_OTHER_MEMBER_ID,
  TASK_PROGRESS_ACTIVE,
  TASK_PROGRESS_ARCHIVED,
  TASK_SESSION_USER_ID,
  problemResponse,
  json,
} from "@/test/msw/handlers"

const routeState = vi.hoisted(() => ({ id: "" }))

vi.mock("vue-router", async (importOriginal) => {
  const { mockRouterModule } = await import("@/test/helpers")
  return mockRouterModule(importOriginal, {
    route: () => ({ params: { id: routeState.id } }),
    currentRoute: { value: { name: "TaskDetail" } },
  })
})

const seed = (role: "STUDENT" | "ASSISTANT" = "STUDENT"): void => {
  signIn(role, { user: { id: TASK_SESSION_USER_ID, username: "dev_user", name: "开发用户" } })
}

describe("任务详情（W4-10）", () => {
  beforeEach(() => {
    createTestPinia()
    routeState.id = TASK_ACTIVE.id
  })

  it("成员视角：我的完成状态来源（自动判定/未完成）", async () => {
    seed("STUDENT")
    routeState.id = TASK_ACTIVE.id
    server.use(
      http.get("/api/tasks/:id", () => json(TASK_ACTIVE)),
      http.get("/api/tasks/:id/statistics", () => json({ from_snapshot: false })),
      http.get("/api/tasks/:id/progress", () => json(TASK_PROGRESS_ACTIVE)),
    )
    const wrapper = mountPage(TaskDetailPage)
    await vi.waitFor(() => expect(wrapper.text()).toContain(TASK_ACTIVE.title))
    await vi.waitFor(() =>
      expect(wrapper.findAll('[data-testid="task-item-source"]').length).toBe(3),
    )
    const sources = wrapper
      .findAll('[data-testid="task-item-source"]')
      .map((node) => node.attributes("data-source") ?? "")
    expect(sources).toHaveLength(3)
    expect(sources.every((source) => source.length > 0)).toBe(true)
    expect(sources).toContain("auto")
    expect(sources).toContain("none")
    expect(
      wrapper
        .findAll('[data-testid="task-item-source"]')
        .every((node) => node.text().trim().length > 0),
    ).toBe(true)
    expect(wrapper.get('[data-testid="task-creator"]').text()).toBe(TASK_ACTIVE.creator_name)
    expect(wrapper.text()).not.toContain(
      TASK_ACTIVE.creator_role + " · " + TASK_ACTIVE.creator_id.slice(0, 8),
    )
    // 学生非 staff：不显示统计卡，也没有人工确认 checkbox
    expect(wrapper.find('[data-testid="task-stats"]').exists()).toBe(false)
    expect(wrapper.findAll('[data-testid="task-check"]').length).toBe(0)
    expect(wrapper.find('[data-testid="task-member-student-id"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it("归档快照：只读，不显示实时/重新判定来源，也没有人工确认", async () => {
    seed("STUDENT")
    routeState.id = TASK_ARCHIVED.id
    server.use(
      http.get("/api/tasks/:id", () => json(TASK_ARCHIVED)),
      http.get("/api/tasks/:id/progress", () => json(TASK_PROGRESS_ARCHIVED)),
    )
    const wrapper = mountPage(TaskDetailPage)
    await vi.waitFor(() => expect(wrapper.text()).toContain(TASK_ARCHIVED.title))
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="task-archived-note"]').exists()).toBe(true),
    )
    expect(wrapper.findAll('[data-testid="task-check"]').length).toBe(0)
    expect(wrapper.find('[data-testid="task-archive"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it("staff：显示统计与人工确认；勾选发出 POST /checks", async () => {
    seed("ASSISTANT")
    routeState.id = TASK_ACTIVE.id
    let checksBody: Record<string, unknown> | null = null
    server.use(
      http.get("/api/tasks/:id", () => json(TASK_ACTIVE)),
      http.get("/api/tasks/:id/progress", () => json(TASK_PROGRESS_ACTIVE)),
      http.post("/api/tasks/:id/checks", async ({ request }) => {
        checksBody = (await request.json()) as Record<string, unknown>
        return json({
          task_id: TASK_ACTIVE.id,
          item_id: TASK_ITEM_MANUAL_ID,
          user_id: TASK_OTHER_MEMBER_ID,
          checked: true,
          checked_by: TASK_SESSION_USER_ID,
          checked_at: "2026-12-08T03:05:00Z",
          note: null,
        })
      }),
    )
    const wrapper = mountPage(TaskDetailPage)
    await vi.waitFor(() => expect(wrapper.find('[data-testid="task-stats"]').exists()).toBe(true))
    await vi.waitFor(() =>
      expect(wrapper.findAll('[data-testid="task-check"]').length).toBeGreaterThan(0),
    )
    await wrapper.findAll('[data-testid="task-check"]')[0]!.setValue(true)
    await vi.waitFor(() => expect(checksBody).not.toBeNull())
    expect(checksBody).toMatchObject({
      item_id: TASK_ITEM_MANUAL_ID,
      user_id: TASK_SESSION_USER_ID,
      checked: true,
    })
    wrapper.unmount()
  })

  it("staff：学号只透传服务端返回的非空 student_id，null 不显示占位", async () => {
    seed("ASSISTANT")
    routeState.id = TASK_ACTIVE.id
    const staffProgress = {
      ...TASK_PROGRESS_ACTIVE,
      members: TASK_PROGRESS_ACTIVE.members.map((member, index) => ({
        ...member,
        student_id: index === 0 ? "2202506853" : null,
      })),
    }
    server.use(
      http.get("/api/tasks/:id", () => json(TASK_ACTIVE)),
      http.get("/api/tasks/:id/progress", () => json(staffProgress)),
    )
    const wrapper = mountPage(TaskDetailPage)
    await vi.waitFor(() => expect(wrapper.text()).toContain("2202506853"))
    const ids = wrapper.findAll('[data-testid="task-member-student-id"]')
    expect(ids).toHaveLength(1)
    expect(ids[0]!.text()).toBe("2202506853")
    wrapper.unmount()
  })

  it("404：任务不存在五态", async () => {
    seed("STUDENT")
    routeState.id = "missing"
    server.use(http.get("/api/tasks/:id", () => problemResponse(404, "NOT_FOUND", "任务不存在。")))
    const wrapper = mountPage(TaskDetailPage)
    await vi.waitFor(() => expect(wrapper.find('[data-testid="empty-state"]').exists()).toBe(true))
    wrapper.unmount()
  })
})
