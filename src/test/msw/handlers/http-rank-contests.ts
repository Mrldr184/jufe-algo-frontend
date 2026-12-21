import { http, HttpResponse } from "msw"
import { CLASS_STATS } from "./classes"
import { problemResponse } from "./common"
import { CONTEST_MATRIX, contestCalendarPage, contestsPage } from "./contests"
import { SYNC_JOB, SYNC_JOB_SUCCEEDED, syncJobsPage } from "./oj"
import { rankingsPage } from "./rankings"

export const rankContestsHandlers = [
  http.get("/api/rankings", ({ request }) => {
    const cursor = new URL(request.url).searchParams.get("cursor")
    if (cursor === "broken") {
      return problemResponse(400, "INVALID_ARGUMENT", "游标无效或已过期。")
    }
    return HttpResponse.json(rankingsPage(cursor === null))
  }),
  http.get("/api/classes/:id/statistics", () => HttpResponse.json(CLASS_STATS)),
  http.get("/api/contests", () => HttpResponse.json(contestsPage())),
  http.get("/api/contests/:id/matrix", () => HttpResponse.json(CONTEST_MATRIX)),
  http.get("/api/contest-calendar", () => HttpResponse.json(contestCalendarPage())),
  http.get("/api/sync-jobs", () => HttpResponse.json(syncJobsPage())),
  http.get("/api/sync-jobs/:id", () => HttpResponse.json(SYNC_JOB_SUCCEEDED)),
  http.post("/api/sync-jobs", () =>
    HttpResponse.json(SYNC_JOB, { status: 202, headers: { "Retry-After": "1" } }),
  ),
]
