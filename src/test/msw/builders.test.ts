/**
 * 共享 MSW builder/fixture 的行为锁：响应构造、游标分页 envelope 与各域 fixture 的默认值/覆盖。
 */
import { describe, expect, it } from "vitest"
import {
  ADMIN_CLASS,
  ADMIN_HEALTH,
  CLASS_STATS,
  CULTURE_ARTICLE,
  CULTURE_HONOR,
  EXPORT_JOB,
  ROSTER_IMPORT,
  ROSTER_STUDENT,
  SUBMISSION_ROW,
  activeClassesPage,
  adminHealth,
  bulletinRow,
  classOptionsPage,
  classRow,
  classStatistics,
  classesPage,
  contestCalendarPage,
  contestsPage,
  cultureArticle,
  cultureArticleDetail,
  cultureHonor,
  emptyPage,
  exportJob,
  exportJobsPage,
  healthSource,
  heatmap,
  homeContestEntry,
  json,
  networkError,
  noContent,
  pageLinks,
  pageOf,
  rosterImportsPage,
  recentSubmission,
  rosterStudent,
  rosterStudentsPage,
  submissionRow,
  submissionsPage,
  userDetail,
  userStatistics,
} from "./handlers"

describe("json / noContent", () => {
  it("json 返回等价的 MSW JSON 响应，支持状态码与响应头", async () => {
    const response = json(
      { ok: true },
      { status: 201, headers: { Location: "/api/x/1", "Retry-After": "1" } },
    )
    expect(response.status).toBe(201)
    expect(response.headers.get("content-type")).toContain("application/json")
    expect(response.headers.get("location")).toBe("/api/x/1")
    expect(response.headers.get("retry-after")).toBe("1")
    await expect(response.json()).resolves.toEqual({ ok: true })
  })

  it("noContent 返回 204 空响应", async () => {
    const response = noContent()
    expect(response.status).toBe(204)
    expect(await response.text()).toBe("")
  })

  it("networkError 返回网络错误响应（无 HTTP 状态）", () => {
    const response = networkError()
    expect(response.type).toBe("error")
    expect(response.status).toBe(0)
  })
})

describe("游标分页 envelope", () => {
  it("默认 self/first 同 path，prev/next 为 null，last 为空串", () => {
    expect(pageLinks("/api/items?limit=20")).toEqual({
      self: "/api/items?limit=20",
      first: "/api/items?limit=20",
      prev: null,
      next: null,
      last: "",
    })
  })

  it("支持覆盖当前页/首末页与前后链接", () => {
    expect(
      pageLinks("/api/rankings?limit=20", {
        self: "/api/rankings?limit=20&cursor=p2",
        first: "/api/rankings?limit=20",
        prev: "/api/rankings?limit=20",
        next: "/api/rankings?limit=20&cursor=p3",
        last: "/api/rankings?limit=20&cursor=p9",
      }),
    ).toEqual({
      self: "/api/rankings?limit=20&cursor=p2",
      first: "/api/rankings?limit=20",
      prev: "/api/rankings?limit=20",
      next: "/api/rankings?limit=20&cursor=p3",
      last: "/api/rankings?limit=20&cursor=p9",
    })
  })

  it("pageOf / emptyPage 带上 items 与链接字段", () => {
    expect(
      pageOf([{ id: "a" }], "/api/things?limit=20", { next: "/api/things?limit=20&cursor=c" }),
    ).toEqual({
      items: [{ id: "a" }],
      self: "/api/things?limit=20",
      first: "/api/things?limit=20",
      prev: null,
      next: "/api/things?limit=20&cursor=c",
      last: "",
    })
    expect(emptyPage("/api/things?limit=20")).toEqual({
      items: [],
      self: "/api/things?limit=20",
      first: "/api/things?limit=20",
      prev: null,
      next: null,
      last: "",
    })
  })
})

describe("领域 fixture builder", () => {
  it("cultureArticle / cultureArticleDetail / cultureHonor 返回契约形状且覆盖不污染基准", () => {
    expect(cultureArticle()).toEqual(CULTURE_ARTICLE)
    const pending = cultureArticle({ id: "a1", status: "PENDING", tags: [] })
    expect(pending).toMatchObject({ id: "a1", status: "PENDING", tags: [] })
    expect(pending.author_name).toBe(CULTURE_ARTICLE.author_name)
    expect(CULTURE_ARTICLE.id).toBe("01930000-0000-7000-8000-000000000911")
    expect(CULTURE_ARTICLE).not.toHaveProperty("content_md")

    const detail = cultureArticleDetail({ content_md: "# 正文", liked: true })
    expect(detail).toMatchObject({
      id: CULTURE_ARTICLE.id,
      content_md: "# 正文",
      liked: true,
      favorited: false,
    })
    expect(detail).not.toEqual(cultureArticle())
    expect(cultureHonor({ link: "https://example.com/icpc" }).link).toBe("https://example.com/icpc")
    expect(CULTURE_HONOR.link).toBeNull()
  })

  it("exportJob / exportJobsPage 支持状态与分页覆盖", () => {
    expect(exportJob()).toEqual(EXPORT_JOB)
    expect(exportJob({ id: "e2", status: "SUCCEEDED", downloadable: true })).toMatchObject({
      id: "e2",
      status: "SUCCEEDED",
      downloadable: true,
      target_type: "USER",
    })
    expect(exportJobsPage([exportJob()])).toMatchObject({
      items: [EXPORT_JOB],
      self: "/api/export-jobs?limit=20",
      next: null,
    })
    expect(exportJobsPage([], { next: "/api/export-jobs?limit=20&cursor=p2" }).next).toBe(
      "/api/export-jobs?limit=20&cursor=p2",
    )
  })

  it("adminHealth / healthSource 保留五字段与可选 sources", () => {
    expect(adminHealth()).toEqual(ADMIN_HEALTH)
    expect(adminHealth({ status: "degraded", db: "down", river: { queued: 12 } })).toMatchObject({
      status: "degraded",
      db: "down",
      migration: { version: 20261201000000, ok: true },
      river: { queued: 12 },
      version: "v0.4.0",
    })
    expect(healthSource("ATCODER")).toMatchObject({ platform: "ATCODER", status: "stale" })
    expect(healthSource("LUOGU")).toMatchObject({ platform: "LUOGU", status: "unknown" })
    expect(healthSource("QOJ", { status: "ok", consecutive_empty: 2 })).toMatchObject({
      platform: "QOJ",
      status: "ok",
      consecutive_empty: 2,
      last_error: null,
    })
  })

  it("submissionRow / submissionsPage 保留 availability 与自定义路径", () => {
    expect(submissionRow()).toEqual(SUBMISSION_ROW)
    expect(submissionRow({ verdict: "WRONG_ANSWER", id: "s2" })).toMatchObject({
      verdict: "WRONG_ANSWER",
      id: "s2",
      platform: "CODEFORCES",
    })
    expect(submissionsPage([SUBMISSION_ROW])).toEqual({
      items: [SUBMISSION_ROW],
      availability: { history_available: true, excluded_platforms: [], reason: null },
      self: "/api/submissions",
      first: "/api/submissions",
      prev: null,
      next: null,
      last: "",
    })
    expect(
      submissionsPage([], {
        path: "/api/submissions?limit=5",
        availability: { history_available: false, excluded_platforms: ["LEETCODE"] },
      }),
    ).toMatchObject({
      availability: { history_available: false, excluded_platforms: ["LEETCODE"] },
      self: "/api/submissions?limit=5",
    })
    expect(
      Object.prototype.hasOwnProperty.call(
        submissionsPage([], {
          availability: { history_available: true, excluded_platforms: [] },
        }).availability,
        "reason",
      ),
    ).toBe(false)
  })

  it("公告/首页最近比赛/最近提交 builder 保持默认形状", () => {
    expect(bulletinRow()).toMatchObject({
      title: "置顶公告",
      is_pinned: true,
      author_name: "李老师",
    })
    expect(bulletinRow({ id: "b-2", title: "普通公告", is_pinned: false })).toMatchObject({
      id: "b-2",
      title: "普通公告",
      is_pinned: false,
      author_name: "李老师",
    })
    expect(homeContestEntry(2, "第二场")).toMatchObject({
      id: "01930000-0000-7000-8000-000000002102",
      external_contest_id: "1902",
      title: "第二场",
      start_at: "2026-12-12T12:00:00Z",
      phase: "UPCOMING",
    })
    const contestTitle = "第三场"
    expect(homeContestEntry(3, contestTitle, { phase: "RUNNING" }).phase).toBe("RUNNING")
    expect(recentSubmission(1, "AC")).toEqual({
      id: "01930000-0000-7000-8000-000000001101",
      user_id: "01930000-0000-7000-8000-000000000101",
      platform: "CODEFORCES",
      problem_key: "1901A",
      problem_name: "测试题 1",
      verdict: "AC",
      language: "GNU C++17",
      submitted_at: "2026-12-08T01:00:00Z",
    })
    expect(recentSubmission(2, "WRONG_ANSWER", { problem_name: "另一题" })).toMatchObject({
      id: "01930000-0000-7000-8000-000000001102",
      verdict: "WRONG_ANSWER",
      problem_name: "另一题",
    })
  })

  it("userDetail 支持覆盖班级为空/改名等字段", () => {
    expect(userDetail()).toMatchObject({
      id: "01930000-0000-7000-8000-000000000101",
      username: "s20230001",
      admin_class: { id: "01930000-0000-7000-8000-000000000301", name: "2202 班" },
    })
    expect(
      userDetail({ username: "new_name", admin_class: null, elective_class: null }),
    ).toMatchObject({ username: "new_name", admin_class: null, elective_class: null })
  })

  it("userStatistics / heatmap 支持局部覆盖且不改基准", () => {
    expect(userStatistics()).toMatchObject({
      user_id: "01930000-0000-7000-8000-000000000101",
      period: "CAREER",
      solved_problems: 420,
      active_days: 88,
    })
    expect(userStatistics({ user_id: "u-2", solved_problems: 999 })).toMatchObject({
      user_id: "u-2",
      solved_problems: 999,
      availability: { submit_history_available: true },
    })
    expect(heatmap({ totals: { submits: 9, ac: 4 } })).toMatchObject({
      from: "2026-01-01",
      totals: { submits: 9, ac: 4 },
      days: [
        { date: "2026-12-07", submits: 5, ac: null },
        { date: "2026-12-08", submits: 2, ac: null },
      ],
    })
  })

  it("班级/名单 fixture 扩展参数保持旧默认输出", () => {
    expect(classRow()).toMatchObject({
      id: ADMIN_CLASS.id,
      type: "ADMIN",
      name: "2202 班",
      college: "",
      major: "",
      member_count: 0,
      created_at: "2026-12-01T00:00:00Z",
    })
    expect(
      classRow({ id: "cls-b", type: "ELECTIVE", name: "选课班", member_count: 5 }),
    ).toMatchObject({ id: "cls-b", type: "ELECTIVE", name: "选课班", member_count: 5 })
    expect(classesPage()).toEqual({
      items: [ADMIN_CLASS],
      self: "/api/classes?limit=20",
      first: "/api/classes?limit=20",
      prev: null,
      next: null,
      last: "",
    })
    expect(classOptionsPage([])).toMatchObject({
      items: [],
      self: "/api/classes?limit=100",
      first: "/api/classes?limit=100",
    })
    expect(activeClassesPage([])).toMatchObject({
      items: [],
      self: "/api/classes?limit=100&status=ACTIVE",
      first: "/api/classes?limit=100&status=ACTIVE",
    })
    expect(classStatistics({ class_id: "cls-a", avg_ac: 11.1 })).toMatchObject({
      class_id: "cls-a",
      class_name: CLASS_STATS.class_name,
      avg_ac: 11.1,
      member_count: CLASS_STATS.member_count,
    })
    expect(rosterStudent()).toEqual(ROSTER_STUDENT)
    expect(rosterStudent({ student_id: "2205910003", claimed: true }).student_id).toBe("2205910003")
    expect(rosterStudentsPage([ROSTER_STUDENT])).toEqual({
      items: [ROSTER_STUDENT],
      self: "/api/roster-students?limit=20",
      first: "/api/roster-students?limit=20",
      prev: null,
      next: null,
      last: "",
    })
    expect(
      rosterImportsPage([ROSTER_IMPORT], { next: "/api/roster-imports?limit=20&cursor=c" }),
    ).toMatchObject({ next: "/api/roster-imports?limit=20&cursor=c" })
    expect(contestsPage([])).toMatchObject({ items: [], self: "/api/contests?limit=20" })
    expect(contestCalendarPage([])).toMatchObject({
      items: [],
      self: "/api/contest-calendar?limit=20",
    })
  })
})
