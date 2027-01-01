/**
 * 游标列表契约：本文件逐个覆盖 13 个页面级 useCursorList 状态，加 1 个手动「加载更多」的提交列表，共 14 项；
 * 班级成员弹窗等组件级列表由各自组件测试覆盖。
 * 每一项都走完整分页链接（next 为带 cursor 且保留筛选的相对 URL，末页 next=null），
 * 至少 sync-jobs / admin users / submissions / classes 使用真实响应形状；不再用固定 /api/whatever。
 *
 * 断言只看请求参数与数据，不锁 DOM：
 * 1) 首屏不带 cursor；2) next 保留当前全部筛选并带 cursor，下一页只发链接里的 cursor；
 * 3) 末页 next=null 时禁用继续翻页；上一页回第一页且保留筛选；4) 换筛选回第一页并重置距离；
 * 5) 后发请求先回时，旧响应不覆盖新结果。
 */
import { beforeEach, describe, expect, it } from "vitest"
import { createPinia, setActivePinia } from "pinia"
import { delay, http } from "msw"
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
import { useSubmissions } from "@/features/stats"
import {
  classesPage,
  contestsPage,
  rankingsPage,
  rosterImportsPage,
  syncJobsPage,
  tasksPage,
  usersPage,
  json,
} from "@/test/msw/handlers"

/** base64url 形状的游标：不含 &、=、% */
const CURSOR_PAGE2 = "eyJ2IjoyLCJrIjoicGFnZTIifQ"
const SUBMISSION_CURSOR = "eyJ2IjoyLCJrIjoic3VibWlzc2lvbi1wYWdlMiJ9"
const ORIGIN = "http://localhost:3000"

interface ListState {
  rows: { value: unknown[] }
  depth: { value: number }
  hasPrev: { value: boolean }
  hasNext?: { value: boolean }
  page?: { value: { next?: string | null } | null }
  load: (cursor?: string) => Promise<unknown>
  goNext: () => Promise<void>
  goPrev: () => Promise<void>
  reload: () => Promise<void>
}

interface ListCase {
  name: string
  path: string
  create: () => ListState
  filter?: (state: ListState) => Promise<unknown>
  /** 换筛选后请求与下一页链接必须保留的 query */
  expectedFilters?: Record<string, string>
}

const caseOf = <S extends ListState>(
  name: string,
  path: string,
  create: () => S,
  filter?: (state: S) => Promise<unknown>,
  expectedFilters?: Record<string, string>,
): ListCase => ({
  name,
  path,
  create,
  filter: filter as unknown as ListCase["filter"] | undefined,
  expectedFilters,
})

const CASES: ListCase[] = [
  caseOf(
    "比赛列表",
    "/api/contests",
    () => useContests(),
    (state) => state.applyQuery({ phase: "FINISHED" }),
    { phase: "FINISHED" },
  ),
  caseOf(
    "赛历",
    "/api/contest-calendar",
    () => useContestCalendar(),
    (state) => state.applyQuery({ phase: "RUNNING" }),
    { phase: "RUNNING" },
  ),
  caseOf(
    "排行榜",
    "/api/rankings",
    () => useRankings(),
    (state) => state.applyFilters({ period: "WEEK" }),
    { period: "WEEK" },
  ),
  caseOf(
    "任务列表",
    "/api/tasks",
    () => useTasks(),
    (state) => state.applyStatus("ARCHIVED"),
    { status: "ARCHIVED" },
  ),
  caseOf(
    "团队列表",
    "/api/teams",
    () => useTeamList(),
    async (state) => {
      state.keyword.value = "算法"
      await state.search()
    },
    { keyword: "算法" },
  ),
  caseOf(
    "团队治理",
    "/api/teams",
    () => useAdminTeams(),
    (state) => state.setStatus("DISBANDED"),
    { status: "DISBANDED" },
  ),
  caseOf(
    "入队申请",
    "/api/team-applications",
    () => useTeamApplications(),
    (state) => state.setScope("REVIEW"),
    { scope: "REVIEW" },
  ),
  caseOf(
    "后台用户",
    "/api/users",
    () => useAdminUsers(),
    (state) => state.applyFilters({ keyword: "张" }),
    { keyword: "张" },
  ),
  caseOf(
    "班级列表",
    "/api/classes",
    () => useAdminClasses(),
    (state) => state.applyQuery({ type: "ELECTIVE" }),
    { type: "ELECTIVE" },
  ),
  caseOf(
    "操作日志",
    "/api/operation-logs",
    () => useOperationLogs(),
    (state) => state.applyFilters({ ...emptyOperationLogFilters(), action: "user.login" }),
    { action: "user.login" },
  ),
  caseOf(
    "名单学生",
    "/api/roster-students",
    () => useRosterStudents(),
    (state) => state.applyQuery({ keyword: "2202" }),
    { keyword: "2202" },
  ),
  caseOf(
    "名单导入日志",
    "/api/roster-imports",
    () => useRosterImports(),
    (state) => state.applyQuery({ kind: "ELECTIVE" }),
    { kind: "ELECTIVE" },
  ),
  caseOf(
    "同步作业",
    "/api/sync-jobs",
    () => useSyncJobs(),
    (state) => state.applyQuery({ status: "FAILED", user: "张三" }),
    { status: "FAILED", user: "张三" },
  ),
]

interface SeenRequest {
  url: URL
  cursor: string | null
}

const markerOf = (state: ListState): string | undefined =>
  (state.rows.value[0] as { marker?: string } | undefined)?.marker

const lastSeen = (requests: SeenRequest[]): SeenRequest => requests[requests.length - 1]!

const templateFor = (path: string): Record<string, unknown> => {
  if (path === "/api/contests") return contestsPage() as unknown as Record<string, unknown>
  if (path === "/api/rankings") return rankingsPage(false) as unknown as Record<string, unknown>
  if (path === "/api/tasks") return tasksPage() as unknown as Record<string, unknown>
  if (path === "/api/classes") return classesPage() as unknown as Record<string, unknown>
  if (path === "/api/users") return usersPage(false) as unknown as Record<string, unknown>
  if (path === "/api/sync-jobs") return syncJobsPage() as unknown as Record<string, unknown>
  if (path === "/api/roster-imports")
    return rosterImportsPage() as unknown as Record<string, unknown>
  return {}
}

const SUBMISSION_ROW = {
  id: "01930000-0000-7000-8000-000000001401",
  user_id: "01930000-0000-7000-8000-000000000001",
  platform: "CODEFORCES",
  problem_key: "1900A",
  problem_name: "测试题 A",
  external_submit_id: "10001",
  verdict: "AC",
  language: "C++17",
  submitted_at: "2026-12-08T02:00:00Z",
  created_at: "2026-12-08T02:00:01Z",
}

const pageBody = (current: URL, nextCursor: string | null, marker: string) => {
  const template = templateFor(current.pathname)
  const templateItems = Array.isArray(template.items)
    ? (template.items as Record<string, unknown>[])
    : []
  const baseItem =
    current.pathname === "/api/submissions"
      ? SUBMISSION_ROW
      : (templateItems[0] ?? { id: "01930000-0000-7000-8000-000000000001" })
  const firstUrl = new URL(current)
  firstUrl.searchParams.delete("cursor")
  const nextUrl = new URL(current)
  if (nextCursor) nextUrl.searchParams.set("cursor", nextCursor)
  else nextUrl.searchParams.delete("cursor")
  const self = current.pathname + current.search
  const first = firstUrl.pathname + firstUrl.search
  const next = nextCursor ? nextUrl.pathname + nextUrl.search : null
  // 排行榜能给出真实末页 URL；其余页面都是前向 keyset，末页位置不可知时为空字符串。
  const last =
    current.pathname === "/api/rankings"
      ? nextCursor
        ? nextUrl.pathname + nextUrl.search
        : self
      : ""
  const body: Record<string, unknown> = {
    ...template,
    items: [{ ...baseItem, marker }],
    self,
    first,
    prev: null,
    next,
    last,
  }
  if (current.pathname === "/api/submissions") {
    body.availability = {
      history_available: true,
      excluded_platforms: [],
      reason: null,
    }
  }
  return body
}

/** 两页数据：第一页 next 是保留当前全部筛选的完整 URL；第二页慢 25ms（给竞态用）且 next=null。 */
const handlerOf = (path: string, requests: SeenRequest[]) =>
  http.get(path, async ({ request }) => {
    const url = new URL(request.url)
    const cursor = url.searchParams.get("cursor")
    requests.push({ url, cursor })
    if (cursor === CURSOR_PAGE2) {
      await delay(25)
      return json(pageBody(url, null, "p2"))
    }
    return json(pageBody(url, CURSOR_PAGE2, "p1"))
  })

const assertNextLink = (next: string | null | undefined, current: URL, path: string): void => {
  expect(next, "第一页应有下一页链接").toBeTruthy()
  const nextUrl = new URL(next!, ORIGIN)
  expect(nextUrl.pathname).toBe(path)
  expect(nextUrl.searchParams.get("cursor")).toBe(CURSOR_PAGE2)
  for (const [key, value] of current.searchParams) {
    if (key === "cursor") continue
    const keepReason = "next 应保留 " + key
    expect(nextUrl.searchParams.get(key), keepReason).toBe(value)
  }
}

describe.each(CASES)("$name 走统一游标列表", ({ path, create, filter, expectedFilters }) => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it("完整 next 翻页 / 回退 / 换筛选重置并保留筛选 / 竞态", async () => {
    const requests: SeenRequest[] = []
    server.use(handlerOf(path, requests))

    const state = create()
    await state.load()
    expect(requests).toHaveLength(1)
    expect(requests[0]!.cursor).toBeNull()
    expect(markerOf(state)).toBe("p1")
    assertNextLink(state.page?.value?.next, requests[0]!.url, path)

    await state.goNext()
    expect(lastSeen(requests).cursor).toBe(CURSOR_PAGE2)
    expect(lastSeen(requests).cursor).not.toContain("&")
    for (const [key, value] of requests[0]!.url.searchParams) {
      if (key === "cursor") continue
      const keepReason = "翻页应保留 " + key
      expect(lastSeen(requests).url.searchParams.get(key), keepReason).toBe(value)
    }
    expect(markerOf(state)).toBe("p2")
    expect(state.hasPrev.value).toBe(true)
    expect(state.hasNext?.value).toBe(false)

    await state.goPrev()
    expect(lastSeen(requests).cursor).toBeNull()
    expect(markerOf(state)).toBe("p1")
    expect(state.hasPrev.value).toBe(false)

    if (filter) {
      await state.goNext()
      await filter(state)
      const filtered = lastSeen(requests)
      expect(filtered.cursor).toBeNull()
      expect(state.depth.value).toBe(1)
      expect(markerOf(state)).toBe("p1")
      for (const [key, value] of Object.entries(expectedFilters ?? {})) {
        const filterReason = "筛选参数 " + key
        expect(filtered.url.searchParams.get(key), filterReason).toBe(value)
      }
      assertNextLink(state.page?.value?.next, filtered.url, path)
    }

    // 竞态：第二页请求慢，紧接着回第一页；旧响应回来时不能覆盖新结果
    const stale = state.goNext()
    const fresh = state.reload()
    await Promise.all([stale, fresh])
    expect(markerOf(state)).toBe("p1")
    expect(state.depth.value).toBe(1)
  })
})

describe("提交列表走手动加载更多（第 14 项）", () => {
  it("首屏与 loadMore 都保留 platform/verdict/limit，只带 next 里的 cursor，末页不再请求", async () => {
    const requests: SeenRequest[] = []
    server.use(
      http.get("/api/submissions", async ({ request }) => {
        const url = new URL(request.url)
        const cursor = url.searchParams.get("cursor")
        requests.push({ url, cursor })
        if (cursor === SUBMISSION_CURSOR) {
          return json(
            pageBodyWithNext(
              url,
              [
                {
                  ...SUBMISSION_ROW,
                  id: "01930000-0000-7000-8000-000000001402",
                  external_submit_id: "10002",
                },
              ],
              null,
            ),
          )
        }
        return json(
          pageBodyWithNext(
            url,
            [SUBMISSION_ROW],
            "/api/submissions?cursor=" +
              SUBMISSION_CURSOR +
              "&limit=5&platform=CODEFORCES&verdict=AC",
          ),
        )
      }),
    )
    const state = useSubmissions({ limit: 5, platform: "CODEFORCES", verdict: "AC" })
    await state.load()
    expect(requests[0]!.cursor).toBeNull()
    expect(requests[0]!.url.searchParams.get("limit")).toBe("5")
    expect(requests[0]!.url.searchParams.get("platform")).toBe("CODEFORCES")
    expect(requests[0]!.url.searchParams.get("verdict")).toBe("AC")
    expect(state.rows.value.map((row) => row.id)).toEqual([SUBMISSION_ROW.id])
    expect(state.availability.value?.history_available).toBe(true)
    expect(state.hasMore.value).toBe(true)
    const next = state.page.value?.next
    expect(next).toBeTruthy()
    const nextUrl = new URL(next!, ORIGIN)
    expect(nextUrl.searchParams.get("cursor")).toBe(SUBMISSION_CURSOR)
    expect(nextUrl.searchParams.get("platform")).toBe("CODEFORCES")
    expect(nextUrl.searchParams.get("verdict")).toBe("AC")
    expect(nextUrl.searchParams.get("limit")).toBe("5")

    await state.loadMore()
    const second = requests[1]!
    expect(second.cursor).toBe(SUBMISSION_CURSOR)
    expect(second.url.searchParams.get("limit")).toBe("5")
    expect(second.url.searchParams.get("platform")).toBe("CODEFORCES")
    expect(second.url.searchParams.get("verdict")).toBe("AC")
    expect(state.rows.value.map((row) => row.id)).toEqual([
      SUBMISSION_ROW.id,
      "01930000-0000-7000-8000-000000001402",
    ])
    expect(state.hasMore.value).toBe(false)
    await state.loadMore()
    expect(requests).toHaveLength(2)
  })
})

function pageBodyWithNext(url: URL, items: unknown[], next: string | null) {
  const firstUrl = new URL(url)
  firstUrl.searchParams.delete("cursor")
  const self = url.pathname + url.search
  return {
    items,
    availability: { history_available: true, excluded_platforms: [], reason: null },
    self,
    first: firstUrl.pathname + firstUrl.search,
    prev: null,
    next,
    last: "",
  }
}
