import { http, HttpResponse } from "msw"
import { problemResponse } from "./common"
import {
  TASK_ACTIVE,
  TASK_ARCHIVED,
  TASK_PROGRESS_ACTIVE,
  TASK_PROGRESS_ARCHIVED,
  TASK_SESSION_USER_ID,
  TASK_STATISTICS_ACTIVE,
  TASK_STATISTICS_ARCHIVED,
  resolveProblemsFixture,
  tasksPage,
} from "./tasks"
import { TEAMS_PAGE } from "./teams"

export const tasksHandlers = [
  http.get("/api/tasks", ({ request }) => {
    const url = new URL(request.url)
    const status = url.searchParams.get("status")
    if (status === "ARCHIVED") return HttpResponse.json(tasksPage([TASK_ARCHIVED]))
    if (status === "ALL") return HttpResponse.json(tasksPage([TASK_ACTIVE, TASK_ARCHIVED]))
    if (url.searchParams.get("target_id") === "empty") return HttpResponse.json(tasksPage([]))
    return HttpResponse.json(tasksPage([TASK_ACTIVE]))
  }),
  http.get("/api/tasks/:id", ({ params }) => {
    if (params.id === "missing") return problemResponse(404, "NOT_FOUND", "任务不存在。")
    if (params.id === "forbidden") return problemResponse(403, "FORBIDDEN", "没有访问权限。")
    if (params.id === TASK_ARCHIVED.id) return HttpResponse.json(TASK_ARCHIVED)
    return HttpResponse.json(TASK_ACTIVE)
  }),
  http.post("/api/tasks", () =>
    HttpResponse.json(
      { ...TASK_ACTIVE, id: "01930000-0000-7000-8000-000000001299" },
      { status: 201, headers: { Location: "/api/tasks/01930000-0000-7000-8000-000000001299" } },
    ),
  ),
  http.patch("/api/tasks/:id", () =>
    HttpResponse.json(
      {
        task: { ...TASK_ACTIVE, id: "01930000-0000-7000-8000-000000001298" },
        archived_task_id: TASK_ACTIVE.id,
      },
      { status: 201, headers: { Location: "/api/tasks/01930000-0000-7000-8000-000000001298" } },
    ),
  ),
  http.post("/api/tasks/:id/archive", ({ params }) =>
    HttpResponse.json({
      ...TASK_ACTIVE,
      id: params.id,
      status: "ARCHIVED",
      archived_at: "2026-12-08T03:00:00Z",
    }),
  ),
  http.get("/api/tasks/:id/statistics", ({ params }) =>
    HttpResponse.json(
      params.id === TASK_ARCHIVED.id ? TASK_STATISTICS_ARCHIVED : TASK_STATISTICS_ACTIVE,
    ),
  ),
  http.get("/api/tasks/:id/progress", ({ params }) =>
    HttpResponse.json(
      params.id === TASK_ARCHIVED.id ? TASK_PROGRESS_ARCHIVED : TASK_PROGRESS_ACTIVE,
    ),
  ),
  http.post("/api/tasks/:id/checks", async ({ request, params }) => {
    const body = (await request.json()) as {
      item_id?: string
      user_id?: string
      checked?: boolean
    }
    return HttpResponse.json({
      task_id: params.id,
      item_id: body?.item_id ?? "",
      user_id: body?.user_id ?? "",
      checked: body?.checked === true,
      checked_by: TASK_SESSION_USER_ID,
      checked_at: body?.checked ? "2026-12-08T03:05:00Z" : null,
      note: null,
    })
  }),
  http.get("/api/task-badge-counts", () => HttpResponse.json({ unfinished_count: 2 })),
  http.get("/api/task-targets/:type/:id/summary", () =>
    HttpResponse.json({
      items: [
        {
          task_id: TASK_ACTIVE.id,
          title: TASK_ACTIVE.title,
          status: "ACTIVE",
          due_at: TASK_ACTIVE.due_at,
          item_count: 3,
          total_members: 2,
          done_members: 1,
          completion_rate: 50,
        },
      ],
      self: "/api/task-targets/USER/x/summary?limit=20",
      first: "/api/task-targets/USER/x/summary?limit=20",
      prev: null,
      next: null,
      last: "/api/task-targets/USER/x/summary?limit=20",
    }),
  ),
  http.get("/api/teams", () => HttpResponse.json(TEAMS_PAGE)),
  http.post("/api/problems/resolve", async ({ request }) => {
    const body = (await request.json()) as { urls?: string[] }
    return HttpResponse.json(resolveProblemsFixture(body?.urls ?? []))
  }),
]
