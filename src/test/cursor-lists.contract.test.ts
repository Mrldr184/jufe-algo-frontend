/**
 * 游标列表的统一行为契约（方案 A）：14 处列表逐个跑同一组断言。
 *
 * 断言只看请求参数与数据，不锁 DOM：
 * 1) 首屏不带 cursor；
 * 2) 下一页只发链接里的 cursor（不是整条链接）；
 * 3) 上一页回到第一页且不带 cursor（后端回不回 prev 都一样）；
 * 4) 换筛选回到第一页（不带 cursor、depth=1）；
 * 5) 后发的请求先回时，先发的旧响应被丢弃（快速连点不闪回）。
 */
import { beforeEach, describe, expect, it } from "vitest"
import { createPinia, setActivePinia } from "pinia"
import { delay, http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import { useContestCalendar, useContests } from "@/features/contest"
import { useRankings } from "@/features/rank"
import { useTasks } from "@/features/task"
import { useAdminTeams, useTeamApplications, useTeamList } from "@/features/team"
import { useAdminUsers } from "@/features/admin-users"
import { useAdminClasses } from "@/features/admin-classes"
import { emptyOperationLogFilters, useOperationLogs } from "@/features/admin-ops"
import { useRosterImports, useRosterStudents } from "@/features/admin-roster"
import { useSyncJobs } from "@/features/oj"

/** base64url 形状的游标：不含 &、=、% */
const CURSOR_PAGE2 = "eyJ2IjoyLCJrIjoicGFnZTIifQ"

interface ListState {
  rows: { value: unknown[] }
  depth: { value: number }
  hasPrev: { value: boolean }
  load: (cursor?: string) => Promise<unknown>
  goNext: () => Promise<void>
  goPrev: () => Promise<void>
  reload: () => Promise<void>
}

interface ListCase {
  name: string
  path: string
  create: () => ListState
  /** 换筛选动作（没有筛选的列表不填） */
  filter?: (state: ListState) => Promise<unknown>
}

const caseOf = <S extends ListState>(
  name: string,
  path: string,
  create: () => S,
  filter?: (state: S) => Promise<unknown>,
): ListCase => ({
  name,
  path,
  create,
  filter: filter as unknown as ListCase["filter"] | undefined,
})

const CASES: ListCase[] = [
  caseOf(
    "比赛列表",
    "/api/contests",
    () => useContests(),
    (state) => state.applyQuery({ phase: "FINISHED" }),
  ),
  caseOf(
    "赛历",
    "/api/contest-calendar",
    () => useContestCalendar(),
    (state) => state.applyQuery({ phase: "RUNNING" }),
  ),
  caseOf(
    "排行榜",
    "/api/rankings",
    () => useRankings(),
    (state) => state.applyFilters({ period: "WEEK" }),
  ),
  caseOf(
    "任务列表",
    "/api/tasks",
    () => useTasks(),
    (state) => state.applyStatus("ARCHIVED"),
  ),
  caseOf(
    "团队列表",
    "/api/teams",
    () => useTeamList(),
    async (state) => {
      state.keyword.value = "算法"
      await state.search()
    },
  ),
  caseOf(
    "团队治理",
    "/api/teams",
    () => useAdminTeams(),
    (state) => state.setStatus("DISBANDED"),
  ),
  caseOf(
    "入队申请",
    "/api/team-applications",
    () => useTeamApplications(),
    (state) => state.setScope("REVIEW"),
  ),
  caseOf(
    "后台用户",
    "/api/users",
    () => useAdminUsers(),
    (state) => state.applyFilters({ keyword: "张" }),
  ),
  caseOf(
    "班级列表",
    "/api/classes",
    () => useAdminClasses(),
    (state) => state.applyQuery({ type: "ELECTIVE" }),
  ),
  caseOf(
    "操作日志",
    "/api/operation-logs",
    () => useOperationLogs(),
    (state) => state.applyFilters({ ...emptyOperationLogFilters(), action: "user.login" }),
  ),
  caseOf(
    "名单学生",
    "/api/roster-students",
    () => useRosterStudents(),
    (state) => state.applyQuery({ keyword: "2202" }),
  ),
  caseOf(
    "名单导入日志",
    "/api/roster-imports",
    () => useRosterImports(),
    (state) => state.applyQuery({ kind: "ELECTIVE" }),
  ),
  caseOf(
    "同步作业",
    "/api/sync-jobs",
    () => useSyncJobs(),
    (state) => state.applyQuery({ status: "FAILED" }),
  ),
]

const lastOf = (items: (string | null)[]): string | null => items[items.length - 1] ?? null

const markerOf = (state: ListState): string | undefined =>
  (state.rows.value[0] as { marker?: string } | undefined)?.marker

/** 两页数据：第一页 next 指向第二页；第二页慢 25ms（给竞态用） */
const handlerOf = (path: string, requests: (string | null)[]) =>
  http.get(path, async ({ request }) => {
    const cursor = new URL(request.url).searchParams.get("cursor")
    requests.push(cursor)
    if (cursor === CURSOR_PAGE2) {
      await delay(25)
      return HttpResponse.json({ items: [{ marker: "p2" }], next: null, prev: null })
    }
    return HttpResponse.json({
      items: [{ marker: "p1" }],
      next: `/api/whatever?cursor=${CURSOR_PAGE2}&limit=20`,
      prev: null,
    })
  })

describe.each(CASES)("$name 走统一游标列表", ({ path, create, filter }) => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it("翻页 / 回退 / 换筛选重置 / 竞态", async () => {
    const requests: (string | null)[] = []
    server.use(handlerOf(path, requests))

    const state = create()
    await state.load()
    expect(requests).toEqual([null])
    expect(markerOf(state)).toBe("p1")

    await state.goNext()
    expect(lastOf(requests)).toBe(CURSOR_PAGE2)
    expect(lastOf(requests)).not.toContain("&")
    expect(markerOf(state)).toBe("p2")
    expect(state.hasPrev.value).toBe(true)

    await state.goPrev()
    expect(lastOf(requests)).toBeNull()
    expect(markerOf(state)).toBe("p1")
    expect(state.hasPrev.value).toBe(false)

    if (filter) {
      await state.goNext()
      await filter(state)
      expect(lastOf(requests)).toBeNull()
      expect(state.depth.value).toBe(1)
      expect(markerOf(state)).toBe("p1")
    }

    // 竞态：第二页请求慢，紧接着回第一页；旧响应回来时不能覆盖新结果
    const stale = state.goNext()
    const fresh = state.reload()
    await Promise.all([stale, fresh])
    expect(markerOf(state)).toBe("p1")
    expect(state.depth.value).toBe(1)
  })
})
