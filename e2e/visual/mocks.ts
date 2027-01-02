/**
 * W6-02/03/05 的确定性 API fixture（Playwright page.route）。
 *
 * 为什么拦截 /api/** 而不是起后端：视觉回归/可访问性回归要的是「页面结构与样式」，
 * 不能依赖数据库、seed 与真实会话；这里把页面需要的 GET 全部用固定数据喂饱，
 * 浏览器侧完全离线、可重复。写操作只在人工点击时发生，这里也给合理响应（200/201/204），
 * 保证未来把用例扩成交互回归时不会突然 404。
 *
 * 约定：
 * - 路径统一用 pathname 正则匹配（不用 glob，避免误伤 /src/... 源码模块）；
 * - 未覆盖的 /api/** 返回 200 空 Page 并 console.warn，避免页面因 404 崩溃；
 * - 数据一律固定日期/固定文案，配合 openVisualRoute() 的固定时钟，截图可重复；
 * - 路由清单 VISUAL_ROUTES 放在本文件（含数据就绪标记），visual.spec 与其它视觉用例共用一份，避免漂移。
 */
import { expect, type Locator, type Page } from "@playwright/test"
import { THEME_STORAGE_KEY } from "../../src/shared/utils/theme"
import { PERIOD_REPORT_VISUAL } from "./reportMocks"
import { OJ_OVERVIEW_DEFAULT } from "./ojOverviewFixtures"

/* ------------------------------------------------------------------ *
 * 主题 / 路由清单
 * ------------------------------------------------------------------ */

export const VISUAL_THEMES = ["light", "dark", "jufe"] as const
export type VisualTheme = (typeof VISUAL_THEMES)[number]

export type SessionKind = "anonymous" | "student" | "teacher" | "admin"

/** 固定“现在”（上海 2026-12-09 10:00），让热力图/赛历/相对时间稳定 */
export const FIXED_NOW_ISO = "2026-12-09T02:00:00Z"

const FIXED_TODAY = "2026-12-09"

/** 固定 ID（页面路由参数与 fixture 共用；必须在 VISUAL_ROUTES 之前定义） */
export const MOCK_IDS = {
  student: "0192f0c4-0000-7000-8000-000000000001",
  admin: "0192f0c4-0000-7000-8000-000000000002",
  teacher: "0192f0c4-0000-7000-8000-000000000003",
  classId: "0192f0c4-0000-7000-8000-000000000101",
  contestId: "0192f0c4-0000-7000-8000-000000000201",
  taskId: "0192f0c4-0000-7e00-8000-000000000001",
} as const

export interface VisualRoute {
  /** 用例名 + 截图文件名（短、唯一） */
  name: string
  path: string
  session: SessionKind
  /** 视觉回归关注点（报告里可读） */
  note: string
  /** 页面骨架 landmark：打开后必须可见（数据未到也应可见的页头/刷新按钮） */
  landmark: (page: Page) => Locator
  /** 数据就绪标记：fixture 响应渲染完成后才出现的元素（替代 networkidle 空等） */
  ready: (page: Page) => Locator | Locator[]
}

const byTestId = (id: string) => (page: Page) => page.getByTestId(id)
const byHeading = (name: string) => (page: Page) => page.getByRole("heading", { name })
const firstDataRow = (page: Page) => page.getByTestId("data-row").first()

/** 现有全部路由（W6-02 清单；新增页面只需在此追加一行） */
export const VISUAL_ROUTES: VisualRoute[] = [
  {
    name: "home",
    path: "/",
    session: "student",
    note: "主页：六项数据统计（含上期对比）+ 年度热力图 + 我的提交 / 平台最近比赛 + 全站排行榜前 10 窗口 / 公告 + 新手引导",
    landmark: byTestId("home-dashboard"),
    ready: (page) => [
      page.getByTestId("dashboard-career-ac"),
      page.getByTestId("home-heatmap-grid"),
      page.getByTestId("home-contest-row").first(),
      page.getByTestId("home-submission-row").first(),
      page.getByTestId("home-ranking-row").first(),
      page.getByTestId("home-announcement-row").first(),
    ],
  },
  {
    name: "rank",
    path: "/rank",
    session: "student",
    note: "排行榜 12 行 + 游标分页 + 长姓名省略",
    landmark: byTestId("rank-refresh"),
    ready: firstDataRow,
  },
  {
    name: "rank-classes",
    path: "/rank?tab=classes",
    session: "student",
    note: "班级总览（公开）：班级列表 + 班级统计 KPI + 班内榜",
    landmark: byTestId("rank-tab-classes"),
    ready: (page) => page.getByTestId("coach-class-ranking").getByTestId("data-row").first(),
  },
  {
    name: "class-detail",
    path: "/classes/" + MOCK_IDS.classId,
    session: "student",
    note: "班级成员榜 / 热力图 / 团队表（长班级名）",
    landmark: byTestId("class-refresh"),
    ready: firstDataRow,
  },
  {
    name: "contests",
    path: "/contests",
    session: "student",
    note: "比赛页：比赛记录 / 比赛日历两视图；记录默认全部比赛、可搜索与按平台 / 时间筛选并切换我参加的，12 张比赛卡片（长比赛名、平台、时间、题数、外部 OJ 入口、个人名次 nullable）",
    landmark: byTestId("contest-refresh"),
    ready: (page) => page.getByTestId("contest-card").first(),
  },
  {
    name: "contest-detail",
    path: "/contests/" + MOCK_IDS.contestId,
    session: "student",
    note: "比赛排行榜矩阵（10 题 × 12 人）+ 官方名次不可得提示",
    landmark: byTestId("matrix-refresh"),
    ready: firstDataRow,
  },
  {
    name: "contests-calendar",
    path: "/contests?tab=calendar",
    session: "student",
    note: "比赛页比赛日历视图（20 张赛程卡片、长标题、平台 / 阶段筛选、时长）",
    landmark: byTestId("calendar-platform"),
    ready: (page) => page.getByTestId("calendar-card").first(),
  },
  {
    name: "profile",
    path: "/me/profile",
    session: "student",
    note: "用户名/姓名/学籍卡 + 改密表单（无邮箱）",
    landmark: (page) => page.getByText("账号信息", { exact: true }),
    ready: byTestId("profile-form"),
  },
  {
    name: "me-oj",
    path: "/me/oj",
    session: "student",
    note: "6 平台统一同步行（渠道/绑定状态/同步摘要/后端动作）；多状态矩阵见 me-oj-states.spec.ts",
    landmark: byTestId("oj-refresh"),
    ready: (page) => page.getByTestId("oj-row").first(),
  },
  {
    name: "admin-users-roster",
    path: "/dashboard/users-roster",
    session: "admin",
    note: "用户与名单 · 用户管理：用户表（12 行、角色/状态）+ 筛选",
    landmark: byTestId("filter-role-select"),
    ready: firstDataRow,
  },
  {
    name: "admin-teachers",
    path: "/dashboard/teachers",
    session: "admin",
    note: "教师账号表（role=TEACHER 过滤）",
    landmark: byHeading("教师账号"),
    ready: firstDataRow,
  },
  {
    name: "admin-users-roster-import",
    path: "/dashboard/users-roster?tab=import",
    session: "admin",
    note: "用户与名单 · 导入名单：上传卡 + 导入日志表",
    landmark: byTestId("roster-log-list"),
    ready: (page) => page.getByTestId("roster-log-list").getByTestId("data-row").first(),
  },
  {
    name: "admin-users-roster-students",
    path: "/dashboard/users-roster?tab=students",
    session: "admin",
    note: "用户与名单 · 学生名单：筛选 + 名单表",
    landmark: byTestId("roster-student-table"),
    ready: (page) => page.getByTestId("roster-student-table").getByTestId("data-row").first(),
  },
  {
    name: "admin-classes",
    path: "/dashboard/classes",
    session: "admin",
    note: "班级管理表 + 新建/合并按钮",
    landmark: byTestId("create-class"),
    ready: firstDataRow,
  },
  {
    name: "dashboard-teams",
    path: "/dashboard/teams",
    session: "admin",
    note: "后台团队管理 A07：全部团队 + 强制解散/移出成员",
    landmark: byHeading("团队治理"),
    ready: firstDataRow,
  },
  {
    name: "admin-sync-jobs",
    path: "/dashboard/sync-jobs",
    session: "admin",
    note: "同步作业表（12 行、失败原因长文本）",
    landmark: byTestId("jobs-refresh"),
    ready: firstDataRow,
  },
  {
    name: "training",
    path: "/training",
    session: "student",
    note: "训练：战报 + 365 天热力图 + 按月趋势（长标题/空态）",
    landmark: byHeading("训练"),
    ready: (page) => page.locator('[data-testid="stats-heatmap"] .heat'),
  },
  {
    name: "user-profile",
    path: "/users/" + MOCK_IDS.student,
    session: "student",
    note: "本人主页：身份头 + 六平台 OJ 账号（含 64 字符长 handle）+ 统计 + 班级卡 + 团队归属",
    landmark: byTestId("user-profile-card"),
    ready: (page) => [
      page.getByTestId("user-oj-card"),
      page.locator('[data-testid="stats-heatmap"] .heat'),
    ],
  },
  {
    name: "user-profile-other",
    path: "/users/0192f0c4-0000-7000-8000-000000000010",
    session: "student",
    note: "他人主页：空 OJ 账号 + 长姓名 + 无班级",
    landmark: byTestId("user-profile-card"),
    ready: (page) => [
      page.getByTestId("user-oj-card"),
      page.locator('[data-testid="stats-heatmap"] .heat'),
    ],
  },
  {
    name: "me-submissions",
    path: "/me/submissions",
    session: "student",
    note: "我的提交：游标列表 + 力扣无流水说明 + 长题名",
    landmark: byTestId("submissions-refresh"),
    ready: firstDataRow,
  },
  {
    name: "me-favorites",
    path: "/me/favorites",
    session: "student",
    note: "我的收藏：本机快照空态 + 契约缺口说明",
    landmark: byHeading("我的收藏"),
    ready: (page) =>
      page.locator('[data-testid="favorites-empty"], [data-testid="favorites-list"]'),
  },
  {
    name: "userscript",
    path: "/userscript",
    session: "student",
    note: "插件安装说明：版本/协议 + 步骤 + 隐私边界",
    landmark: byHeading("插件安装说明"),
    ready: byTestId("userscript-steps"),
  },
  {
    name: "task-detail",
    path: "/tasks/" + MOCK_IDS.taskId,
    session: "teacher",
    note: "任务详情：24 题项两列 + 80 人成员进度矩阵（限高滚动 / 表头与成员列 sticky）",
    landmark: byTestId("task-progress"),
    ready: (page) => [
      page.getByTestId("task-progress-row").first(),
      page.getByTestId("task-item").first(),
    ],
  },
  {
    name: "dashboard-home",
    path: "/dashboard",
    session: "admin",
    note: "后台首页 A01：文化待审 + 失败导入 + 快捷入口",
    landmark: byHeading("后台首页"),
    ready: (page) => [
      page.getByTestId("admin-home-pending-count"),
      page.getByTestId("admin-home-failed-count"),
    ],
  },
  {
    name: "content-reports",
    path: "/content/reports?period=MONTH",
    session: "admin",
    note: "内容管理周报 / 月报（此处为月报 31 个 section，周报 30 个）：控制区 + 报告头 + 行政班表现 / 选课班表现两节 + 4 kind / EMPTY / 长表 + 导出 PDF",
    landmark: byTestId("report-summary"),
    ready: (page) => page.getByTestId("report-section").first(),
  },
  {
    name: "culture",
    path: "/culture",
    session: "student",
    note: "文化天地列表：栏目 tabs + 提示 + 文章卡片（置顶/长标题/标签）+ 底部加载状态",
    landmark: byHeading("文化天地"),
    ready: (page) => page.getByTestId("culture-card").first(),
  },
  {
    name: "dashboard-culture",
    path: "/dashboard/culture",
    session: "admin",
    // 后台这条复用审核台但开了 adminMode：面包屑是「文化文章管理」，与 staff 的 /culture/review 不同
    note: "后台文化文章管理 A08：状态 Tab + 任意状态删除",
    landmark: byHeading("文化文章管理"),
    ready: (page) => page.locator('[data-testid="review-list"], [data-testid="review-empty"]'),
  },
  {
    name: "dashboard-system",
    path: "/dashboard/system",
    session: "admin",
    note: "运维与系统 A11：健康快照（GET /api/admin/system/health）+ 日志/配置分区",
    landmark: byHeading("运维与系统"),
    ready: byTestId("system-health-status"),
  },
  {
    name: "dashboard-bulletins",
    path: "/dashboard/bulletins",
    session: "admin",
    note: "公告管理 A10：复用公告列表（置顶/编辑/删除）",
    landmark: byHeading("公告"),
    ready: (page) => page.getByTestId("bulletin-row").first(),
  },
  {
    name: "dashboard-tasks",
    path: "/dashboard/tasks",
    session: "admin",
    note: "任务管理 A09：全部任务 + 归档确认",
    landmark: byTestId("admin-task-refresh"),
    ready: firstDataRow,
  },
  {
    name: "forbidden",
    path: "/403",
    session: "student",
    note: "403 五态页（两个出口按钮）",
    landmark: (page) => page.locator(".no-permission"),
    ready: (page) => page.locator(".no-permission"),
  },
  {
    name: "login",
    path: "/login",
    session: "anonymous",
    note: "登录卡（未登录唯一可达的公开页）",
    landmark: (page) => page.getByRole("button", { name: "登录" }),
    ready: (page) => page.getByRole("button", { name: "登录" }),
  },
  {
    name: "register",
    path: "/register",
    session: "anonymous",
    note: "注册双 Tab（学生认领表单）",
    landmark: (page) => page.getByRole("tab", { name: "学生认领" }),
    ready: (page) => page.getByRole("tab", { name: "学生认领" }),
  },
  {
    name: "plugin-authorize",
    path: "/plugin/authorize",
    session: "student",
    note: "插件授权页（非弹窗上下文的阻断卡）",
    landmark: byHeading("插件授权"),
    ready: byTestId("plugin-authorizations"),
  },
]

/* ------------------------------------------------------------------ *
 * 固定 ID / 日期
 * ------------------------------------------------------------------ */

const ACCOUNT_ID = "0192f0c4-0000-7000-8000-000000000301"

const TS = {
  lastSubmit: "2026-12-08T13:45:00Z",
  lastSync: "2026-12-09T01:20:00Z",
  generatedAt: "2026-12-09T01:30:00Z",
  expiresAt: "2026-12-09T02:30:00Z",
}

const DAY_MS = 24 * 60 * 60 * 1000

const addDays = (date: string, delta: number): string => {
  const [year, month, day] = date.split("-").map(Number)
  return new Date(Date.UTC(year, month - 1, day) + delta * DAY_MS).toISOString().slice(0, 10)
}

const isDate = (value: string | null): value is string =>
  Boolean(value && /^\d{4}-\d{2}-\d{2}$/.test(value))

/** 闭区间日期列表（最多 400 天，防坏参数把 fixture 撑爆） */
const dateRange = (from: string, to: string): string[] => {
  const dates: string[] = []
  let cursor = from
  while (cursor <= to && dates.length < 400) {
    dates.push(cursor)
    cursor = addDays(cursor, 1)
  }
  return dates
}

const at = (date: string, time: string): string => date + "T" + time + "Z"

/* ------------------------------------------------------------------ *
 * 通用响应
 * ------------------------------------------------------------------ */

interface PageEnvelope {
  items: unknown[]
  self: string
  first: string
  prev: string | null
  next: string | null
  last: string
}

const pageOf = (items: unknown[], path: string, last = ""): PageEnvelope => ({
  items,
  self: path,
  first: path,
  prev: null,
  next: null,
  last,
})

const emptyPage = (path: string): PageEnvelope => pageOf([], path)

const problemOf = (status: number, code: string, detail: string) => ({
  type: "about:blank",
  title: status === 401 ? "UNAUTHENTICATED" : "请求失败",
  status,
  code,
  detail,
  trace_id: "mock-visual-trace",
})

/* ------------------------------------------------------------------ *
 * 用户 / 会话
 * ------------------------------------------------------------------ */

interface MockUser {
  id: string
  username: string
  name: string
  role: "STUDENT" | "ASSISTANT" | "ADMIN" | "TEACHER"
  status: "ACTIVE" | "LEFT" | "GRADUATED" | "DISABLED"
  student_id?: string | null
  avatar_url?: string
  admin_class?: { id: string; name: string } | null
  elective_class?: { id: string; name: string } | null
  created_at?: string
  oj_accounts?: Array<{ platform: string; username: string }>
}

const SESSION_USER: Record<Exclude<SessionKind, "anonymous">, MockUser> = {
  student: {
    id: MOCK_IDS.student,
    username: "s2024001",
    name: "林晓",
    role: "STUDENT",
    status: "ACTIVE",
    student_id: "2024001234",
    avatar_url: "",
    admin_class: {
      id: MOCK_IDS.classId,
      name: "计算机科学与技术 2401 班（算法方向·示范班）",
    },
    elective_class: null,
    created_at: "2026-09-01T00:00:00Z",
    oj_accounts: [
      { platform: "ATCODER", username: "linxiao" },
      { platform: "CODEFORCES", username: "linxiao_2024" },
      { platform: "NOWCODER", username: "12345678" },
      { platform: "LUOGU", username: "12345" },
      { platform: "LEETCODE", username: "linxiao" },
      { platform: "QOJ", username: "linxiao_" + "x".repeat(56) },
    ],
  },
  teacher: {
    id: MOCK_IDS.teacher,
    username: "t_wanghy",
    name: "王海燕",
    role: "TEACHER",
    status: "ACTIVE",
    student_id: null,
    avatar_url: "",
    created_at: "2026-06-01T00:00:00Z",
  },
  admin: {
    id: MOCK_IDS.admin,
    username: "jufe_admin",
    name: "系统管理员",
    role: "ADMIN",
    status: "ACTIVE",
    student_id: null,
    avatar_url: "",
    created_at: "2026-01-01T00:00:00Z",
  },
}

const USERS: MockUser[] = [
  SESSION_USER.student,
  SESSION_USER.admin,
  SESSION_USER.teacher,
  {
    id: "0192f0c4-0000-7000-8000-000000000004",
    username: "t_limz",
    name: "李明哲",
    role: "TEACHER",
    status: "ACTIVE",
    student_id: null,
    created_at: "2026-06-02T00:00:00Z",
  },
  {
    id: "0192f0c4-0000-7000-8000-000000000005",
    username: "t_zhaozh",
    name: "赵子涵",
    role: "TEACHER",
    status: "ACTIVE",
    student_id: null,
    created_at: "2026-06-03T00:00:00Z",
  },
  {
    id: "0192f0c4-0000-7000-8000-000000000006",
    username: "t_chensy",
    name: "陈思远",
    role: "TEACHER",
    status: "ACTIVE",
    student_id: null,
    created_at: "2026-06-04T00:00:00Z",
  },
  {
    id: "0192f0c4-0000-7000-8000-000000000007",
    username: "t_zhouyt",
    name: "周雨桐",
    role: "TEACHER",
    status: "DISABLED",
    student_id: null,
    created_at: "2026-06-05T00:00:00Z",
  },
  {
    id: "0192f0c4-0000-7000-8000-000000000008",
    username: "t_sunhr",
    name: "孙浩然",
    role: "TEACHER",
    status: "ACTIVE",
    student_id: null,
    created_at: "2026-06-06T00:00:00Z",
  },
  {
    id: "0192f0c4-0000-7000-8000-000000000009",
    username: "a_qiandd",
    name: "钱多多",
    role: "ASSISTANT",
    status: "ACTIVE",
    student_id: "2023000789",
    created_at: "2026-09-01T00:00:00Z",
  },
  {
    id: "0192f0c4-0000-7000-8000-000000000010",
    username: "s2024002",
    name: "阿卜杜热合曼·买买提艾力",
    role: "STUDENT",
    status: "ACTIVE",
    student_id: "2024002001",
    avatar_url: "",
    admin_class: null,
    elective_class: null,
    oj_accounts: [],
    created_at: "2026-09-01T00:00:00Z",
  },
  {
    id: "0192f0c4-0000-7000-8000-000000000011",
    username: "s2024003",
    name: "欧阳娜娜",
    role: "STUDENT",
    status: "ACTIVE",
    student_id: "2024003002",
    created_at: "2026-09-01T00:00:00Z",
  },
  {
    id: "0192f0c4-0000-7000-8000-000000000012",
    username: "s2024004",
    name: "司马长风",
    role: "STUDENT",
    status: "GRADUATED",
    student_id: "2021000456",
    created_at: "2024-09-01T00:00:00Z",
  },
]

const userFor = (kind: Exclude<SessionKind, "anonymous">): MockUser => SESSION_USER[kind]

const sessionBody = (kind: Exclude<SessionKind, "anonymous">) => {
  const user = userFor(kind)
  return {
    user: {
      id: user.id,
      username: user.username,
      name: user.name,
      role: user.role,
      student_id: user.student_id ?? null,
      avatar_url: user.avatar_url ?? "",
    },
    csrf_token: "mock-visual-csrf-token",
    must_change_password: false,
  }
}

const userDetail = (id: string, _session: SessionKind): MockUser | undefined => {
  const found = USERS.find((item) => item.id === id)
  if (!found) return undefined
  return { ...found }
}

/* ------------------------------------------------------------------ *
 * 统计 / 热力图 / 平台 / 班级
 * ------------------------------------------------------------------ */

const availability = {
  submit_history_available: true,
  ac_detail_available: false,
  excluded_platforms: ["LEETCODE"],
}

const statistics = (userId: string, period = "CAREER") => ({
  user_id: userId,
  period,
  // CAREER 三数含力扣；TODAY / WEEK 三数由窗口流水现算（不含力扣）
  solved_problems: period === "TODAY" ? 23 : period === "WEEK" ? 168 : 642,
  ac_submits: period === "TODAY" ? 31 : period === "WEEK" ? 236 : 712,
  submits: period === "TODAY" ? 41 : period === "WEEK" ? 386 : 1024,
  active_days: 118,
  last_submit_at: TS.lastSubmit,
  availability,
})

const overview = (userId: string) => ({
  user_id: userId,
  career_ac_submits: 712,
  career_solved_problems: 642,
  today_ac_submits: 31,
  year: {
    ac_submits: 236,
    previous_ac_submits: 200,
    delta: 36,
    delta_percent: 18,
    direction: "UP",
  },
  month: { ac_submits: 80, previous_ac_submits: 80, delta: 0, delta_percent: 0, direction: "FLAT" },
  week: { ac_submits: 12, previous_ac_submits: 0, delta: 12, delta_percent: null, direction: "UP" },
  // 提交口径与 AC 同口径：提交次数不低于 AC 次数，三周期对比来自同一份快照。
  submits: {
    career: 1024,
    today: 41,
    year: { submits: 386, previous_submits: 300, delta: 86, delta_percent: 28.7, direction: "UP" },
    month: {
      submits: 120,
      previous_submits: 120,
      delta: 0,
      delta_percent: 0,
      direction: "FLAT",
    },
    week: { submits: 30, previous_submits: 0, delta: 30, delta_percent: null, direction: "UP" },
  },
  availability,
})

const heatmapDayCounts = (index: number) => ({
  submits: [0, 2, 1, 4, 3, 0, 5, 2, 7, 1, 0, 3][index % 12],
  ac: index % 9 === 0 ? null : [0, 1, 0, 2, 1, 0, 3, 1, 4, 0, 0, 2][index % 12],
})

const buildHeatmap = (from: string, to: string, mode: string) => {
  const days = dateRange(from, to).map((date, index) => ({ date, ...heatmapDayCounts(index) }))
  const submits = days.reduce((sum, day) => sum + day.submits, 0)
  const ac = days.reduce((sum, day) => sum + (day.ac ?? 0), 0)
  return { from, to, mode, days, totals: { submits, ac }, availability }
}

const platforms = {
  items: [
    {
      platform: "CODEFORCES",
      bound: true,
      solved: 812,
      ac_submits: 812,
      submits: 1520,
      submit_history_available: true,
      daily_ac_available: true,
      observed_at: null,
      previous_observed_at: null,
      previous_solved: null,
      delta_24h: null,
    },
    {
      platform: "ATCODER",
      bound: true,
      solved: 231,
      ac_submits: 231,
      submits: 410,
      submit_history_available: true,
      daily_ac_available: true,
      observed_at: null,
      previous_observed_at: null,
      previous_solved: null,
      delta_24h: null,
    },
    {
      platform: "NOWCODER",
      bound: true,
      solved: 128,
      ac_submits: 128,
      submits: 301,
      submit_history_available: true,
      daily_ac_available: true,
      observed_at: null,
      previous_observed_at: null,
      previous_solved: null,
      delta_24h: null,
    },
    {
      platform: "LUOGU",
      bound: true,
      solved: 96,
      ac_submits: 112,
      submits: 301,
      submit_history_available: true,
      daily_ac_available: true,
      observed_at: null,
      previous_observed_at: null,
      previous_solved: null,
      delta_24h: null,
    },
    {
      platform: "LEETCODE",
      bound: true,
      solved: 87,
      ac_submits: 140,
      submits: 160,
      submit_history_available: false,
      daily_ac_available: false,
      observed_at: TS.lastSync,
      previous_observed_at: "2026-12-08T01:20:00Z",
      previous_solved: 75,
      delta_24h: 12,
    },
    {
      platform: "QOJ",
      bound: false,
      solved: null,
      ac_submits: null,
      submits: null,
      submit_history_available: true,
      daily_ac_available: true,
      observed_at: null,
      previous_observed_at: null,
      previous_solved: null,
      delta_24h: null,
    },
  ],
}

interface MockClass {
  id: string
  type: "ADMIN" | "ELECTIVE"
  name: string
  college: string
  major: string
  status: "ACTIVE" | "ARCHIVED"
  member_count: number
  created_at: string
  updated_at: string
}

const CLASSES: MockClass[] = [
  {
    id: MOCK_IDS.classId,
    type: "ADMIN",
    name: "计算机科学与技术 2401 班（算法方向·示范班）",
    college: "信息管理学院",
    major: "计算机科学与技术",
    status: "ACTIVE",
    member_count: 12,
    created_at: "2026-09-01T00:00:00Z",
    updated_at: TS.lastSync,
  },
  {
    id: "0192f0c4-0000-7000-8000-000000000102",
    type: "ADMIN",
    name: "软件工程 2402 班（卓越工程师方向）",
    college: "信息管理学院",
    major: "软件工程",
    status: "ACTIVE",
    member_count: 41,
    created_at: "2026-09-01T00:00:00Z",
    updated_at: TS.lastSync,
  },
  {
    id: "0192f0c4-0000-7000-8000-000000000103",
    type: "ADMIN",
    name: "信息安全 2401 班",
    college: "信息管理学院",
    major: "信息安全",
    status: "ACTIVE",
    member_count: 38,
    created_at: "2026-09-01T00:00:00Z",
    updated_at: TS.lastSync,
  },
  {
    id: "0192f0c4-0000-7000-8000-000000000104",
    type: "ELECTIVE",
    name: "算法竞赛选班（2026 秋季）",
    college: "信息管理学院",
    major: "不限",
    status: "ACTIVE",
    member_count: 27,
    created_at: "2026-09-10T00:00:00Z",
    updated_at: TS.lastSync,
  },
  {
    id: "0192f0c4-0000-7000-8000-000000000105",
    type: "ELECTIVE",
    name: "数据结构与算法实验班（周末班·2026 秋）",
    college: "信息管理学院",
    major: "计算机类",
    status: "ACTIVE",
    member_count: 19,
    created_at: "2026-09-12T00:00:00Z",
    updated_at: TS.lastSync,
  },
  {
    id: "0192f0c4-0000-7000-8000-000000000106",
    type: "ADMIN",
    name: "计算机科学与技术 2301 班",
    college: "信息管理学院",
    major: "计算机科学与技术",
    status: "ARCHIVED",
    member_count: 44,
    created_at: "2025-09-01T00:00:00Z",
    updated_at: TS.lastSync,
  },
  {
    id: "0192f0c4-0000-7000-8000-000000000107",
    type: "ADMIN",
    name: "数据科学与大数据技术 2401 班",
    college: "信息管理学院",
    major: "数据科学与大数据技术",
    status: "ACTIVE",
    member_count: 36,
    created_at: "2026-09-01T00:00:00Z",
    updated_at: TS.lastSync,
  },
  {
    id: "0192f0c4-0000-7000-8000-000000000108",
    type: "ADMIN",
    name: "人工智能 2401 班",
    college: "信息管理学院",
    major: "人工智能",
    status: "ACTIVE",
    member_count: 33,
    created_at: "2026-09-01T00:00:00Z",
    updated_at: TS.lastSync,
  },
  {
    id: "0192f0c4-0000-7000-8000-000000000109",
    type: "ELECTIVE",
    name: "ACM 集训队预备班（2026 冬训）",
    college: "信息管理学院",
    major: "不限",
    status: "ACTIVE",
    member_count: 12,
    created_at: "2026-11-20T00:00:00Z",
    updated_at: TS.lastSync,
  },
  {
    id: "0192f0c4-0000-7000-8000-000000000110",
    type: "ELECTIVE",
    name: "程序设计基础（Python）选班",
    college: "信息管理学院",
    major: "全校通识",
    status: "ACTIVE",
    member_count: 58,
    created_at: "2026-09-15T00:00:00Z",
    updated_at: TS.lastSync,
  },
  {
    id: "0192f0c4-0000-7000-8000-000000000111",
    type: "ADMIN",
    name: "网络工程 2401 班",
    college: "信息管理学院",
    major: "网络工程",
    status: "ACTIVE",
    member_count: 40,
    created_at: "2026-09-01T00:00:00Z",
    updated_at: TS.lastSync,
  },
  {
    id: "0192f0c4-0000-7000-8000-000000000112",
    type: "ADMIN",
    name: "数字媒体技术 2401 班",
    college: "信息管理学院",
    major: "数字媒体技术",
    status: "ACTIVE",
    member_count: 35,
    created_at: "2026-09-01T00:00:00Z",
    updated_at: TS.lastSync,
  },
]

const classBrief = (id: string): MockClass => CLASSES.find((item) => item.id === id) ?? CLASSES[0]

const MEMBER_NAMES = [
  "陈嘉豪",
  "刘雨欣",
  "王志强",
  "张梦琪",
  "李昊然",
  "阿卜杜热合曼·买买提艾力",
  "赵一鸣",
  "孙佳怡",
  "周子轩",
  "吴诗涵",
  "郑凯文",
  "林晓",
]

const classMembers = MEMBER_NAMES.map((name, index) => ({
  user_id: "0192f0c4-0000-7100-8000-0000000000" + String(10 + index),
  username: "s2024" + String(100 + index),
  name,
  role: index === 11 ? "ASSISTANT" : "STUDENT",
  total_ac: 1287 - index * 97,
  week_ac: index % 4 === 0 ? null : 132 - index * 9,
  rank: index + 1,
  last_submit_at: index % 5 === 0 ? null : TS.lastSubmit,
}))

const dailySeries = (endDate: string, days: number) =>
  dateRange(addDays(endDate, -(days - 1)), endDate).map((date, index) => ({
    date,
    ac: [0, 1, 3, 0, 2, 5, 4, 1, 0, 6, 2, 3][index % 12],
    active_users: [0, 1, 2, 0, 1, 3, 2, 1, 0, 4, 2, 2][index % 12],
  }))

const classStatistics = (id: string) => {
  const klass = classBrief(id)
  return {
    class_id: klass.id,
    class_name: klass.name,
    member_count: 12,
    total_ac: 5230,
    avg_ac: 435.83,
    week_ac: 412,
    active_members: 9,
    members: classMembers,
    daily_series: dailySeries(FIXED_TODAY, 365),
    teams: [
      {
        team_id: "0192f0c4-0000-7200-8000-000000000001",
        team_name: "AC 自动机",
        members: 3,
        total_ac: 2103,
        week_ac: 187,
        avg_ac: 701,
      },
      {
        team_id: "0192f0c4-0000-7200-8000-000000000002",
        team_name: "红黑树护卫队（2026 冬季集训）",
        members: 3,
        total_ac: 1802,
        week_ac: 154,
        avg_ac: 600.67,
      },
      {
        team_id: "0192f0c4-0000-7200-8000-000000000003",
        team_name: "NaN 队",
        members: 2,
        total_ac: 1344,
        week_ac: 98,
        avg_ac: 672,
      },
      {
        team_id: "0192f0c4-0000-7200-8000-000000000004",
        team_name: "动态规划一日游",
        members: 2,
        total_ac: 987,
        week_ac: 63,
        avg_ac: 493.5,
      },
    ],
    availability,
  }
}

/* ------------------------------------------------------------------ *
 * 排行榜 / 比赛 / 赛历
 * ------------------------------------------------------------------ */

const RANK_NAMES = [
  "陈嘉豪",
  "刘雨欣",
  "王志强",
  "张梦琪",
  "李昊然",
  "阿卜杜热合曼·买买提艾力",
  "赵一鸣",
  "孙佳怡",
  "周子轩",
  "吴诗涵",
  "郑凯文",
  "何思远",
]

const RANK_CLASSES = [
  "计算机科学与技术 2401 班（算法方向·示范班）",
  "软件工程 2402 班（卓越工程师方向）",
  "信息安全 2401 班",
  "数据科学与大数据技术 2401 班",
  "人工智能 2401 班",
  null,
  "计算机科学与技术 2301 班",
  "网络工程 2401 班",
  "数字媒体技术 2401 班",
  null,
  "ACM 集训队预备班（2026 冬训）",
  "计算机科学与技术 2401 班（算法方向·示范班）",
]

const RANK_TEAMS = ["AC 自动机", "红黑树护卫队（2026 冬季集训）", "NaN 队", null, "动态规划一日游"]

const rankingRows = RANK_NAMES.map((name, index) => ({
  rank: index + 1,
  user_id: "0192f0c4-0000-7300-8000-0000000000" + String(10 + index),
  username: "s2024" + String(100 + index),
  name,
  role: "STUDENT",
  class_id: index % 6 === 0 ? MOCK_IDS.classId : null,
  class_name: RANK_CLASSES[index],
  team_id: index % 3 === 0 ? "0192f0c4-0000-7200-8000-000000000001" : null,
  team_name: RANK_TEAMS[index % RANK_TEAMS.length],
  score: 1287 - index * 97,
  week_score: index % 4 === 0 ? null : 132 - index * 9,
  last_submit_at: index % 5 === 0 ? null : TS.lastSubmit,
}))

/** 默认登录学生（林晓）的完整榜单行；my_rank 只描述登录者本人，字段与 items 同形。 */
const studentRankingRow = (
  rank: number,
  score: number,
  weekScore: number | null,
): (typeof rankingRows)[number] => ({
  rank,
  user_id: SESSION_USER.student.id,
  username: SESSION_USER.student.username,
  name: SESSION_USER.student.name,
  role: SESSION_USER.student.role,
  class_id: MOCK_IDS.classId,
  class_name: RANK_CLASSES[0],
  team_id: TEAMS_FIXTURE[0].id,
  team_name: TEAMS_FIXTURE[0].name,
  score,
  week_score: weekScore,
  last_submit_at: TS.lastSubmit,
})

/** 周榜快照：按 week_score 降序重排名，score 与周口径同值。 */
const weeklyRankingRows = [...rankingRows]
  .map((row) => ({ ...row, week_score: row.week_score ?? 0 }))
  .sort((a, b) => b.week_score - a.week_score)
  .map((row, index) => ({ ...row, rank: index + 1, score: row.week_score }))

const reranked = <T extends { rank: number }>(rows: T[]): T[] =>
  rows.map((row, index) => ({ ...row, rank: index + 1 }))

const insertAt = <T>(rows: T[], index: number, row: T): T[] => [
  ...rows.slice(0, index),
  row,
  ...rows.slice(index),
]

interface RankingSnapshot {
  items: (typeof rankingRows)[number][]
  my_rank: (typeof rankingRows)[number] | null
}

/** 按范围/周期返回与登录身份一致的 items + my_rank（同一对象，字段完整）。 */
const rankingSnapshot = (
  session: SessionKind,
  scope: string,
  period: string,
  scopeId: string | null,
): RankingSnapshot => {
  const weekly = period === "WEEK"

  if (scope === "CLASS" || scope === "TEAM") {
    const ownScope =
      scope === "CLASS" ? scopeId === MOCK_IDS.classId : scopeId === TEAMS_FIXTURE[0].id
    const pool = weekly ? weeklyRankingRows.slice(0, 6) : rankingRows.slice(0, 6)
    if (session === "student" && ownScope) {
      const self = studentRankingRow(0, weekly ? 50 : 700, weekly ? 50 : 55)
      const items = reranked([...pool, self])
      return { items, my_rank: items[items.length - 1] }
    }
    return { items: reranked(pool), my_rank: null }
  }

  if (weekly) {
    if (session !== "student") return { items: weeklyRankingRows, my_rank: null }
    const self = studentRankingRow(0, 101, 101)
    const items = reranked(insertAt(weeklyRankingRows, 3, self))
    return { items, my_rank: items[3] }
  }

  const items = rankingRows
  if (session !== "student") return { items, my_rank: null }
  // 全站生涯榜首屏只放前 12 名：登录者不在当前页（第 65 名），my_rank 独立于 items。
  return { items, my_rank: studentRankingRow(65, 182, 12) }
}

const CONTEST_NAMES = [
  "Codeforces Round 1001 (Div. 2) · 2026 冬季热身赛（江财专场）",
  "AtCoder Beginner Contest 412",
  "牛客练习赛 148 · 校内选拔同步场",
  "Codeforces Round 1002 (Div. 1 + Div. 2)",
  "力扣周赛第 428 场（中国站）",
  "QOJ 2026 冬季公开赛 Round 1",
  "Codeforces Educational Round 191",
  "AtCoder Regular Contest 201",
  "牛客小白月赛 92",
  "2026 江西省大学生程序设计竞赛 · 校内预选",
  "Codeforces Round 1003 (Div. 3)",
  "QOJ 2026 冬季公开赛 Round 2",
]

const contestPlatforms = ["CODEFORCES", "ATCODER", "NOWCODER", "LEETCODE", "QOJ"]

const contests = CONTEST_NAMES.map((name, index) => {
  const phase = index % 3 === 0 ? "FINISHED" : index % 3 === 1 ? "RUNNING" : "UPCOMING"
  return {
    id:
      index === 0 ? MOCK_IDS.contestId : "0192f0c4-0000-7400-8000-0000000000" + String(10 + index),
    platform: contestPlatforms[index % contestPlatforms.length],
    external_contest_id: "ext-" + String(2001 + index),
    name,
    url: "https://example.com/contest/" + String(2001 + index),
    start_at: at(addDays(FIXED_TODAY, index - 6), "12:05:00"),
    end_at: index % 4 === 0 ? null : at(addDays(FIXED_TODAY, index - 6), "14:05:00"),
    phase,
    total_count: 6 + (index % 4),
    rank: index % 3 === 0 ? null : index + 1,
    ac_count: index % 5 === 0 ? null : 2 + (index % 4),
    official_rank_available: index % 3 !== 0,
  }
})

const contestMatrix = (id: string) => ({
  contest_id: id,
  platform: "CODEFORCES",
  problems: [
    "A. 数组与双指针（入门）",
    "B. 前缀和与差分",
    "C. 树状数组上二分",
    "D. 动态规划优化（单调队列）",
    "E. 图论建模与最短路",
    "F. 可持久化线段树",
    "G. 字符串哈希与回文自动机",
    "H. 计算几何：半平面交",
    "I. 网络流与最小割",
    "J. 生成函数与多项式求逆",
  ].map((problemName, index) => ({
    problem_key: "CF1001" + String.fromCharCode(65 + index),
    problem_name: problemName,
    ac_count: 12 - index,
  })),
  rows: rankingRows.map((row, index) => ({
    user_id: row.user_id,
    username: row.username,
    name: row.name,
    class_name: row.class_name,
    ac_count: 10 - index,
    rank: index + 1,
    official_rank: null,
  })),
  official_rank_available: false,
  generated_at: TS.generatedAt,
})

const calendarEntries = Array.from({ length: 20 }, (_, index) => ({
  id: "0192f0c4-0000-7500-8000-0000000000" + String(10 + index),
  platform: contestPlatforms[index % contestPlatforms.length],
  external_contest_id: "cal-" + String(3001 + index),
  title:
    index % 3 === 0
      ? "2026 年江西省大学生程序设计竞赛 · 网络预选赛（江西财经大学赛点）"
      : CONTEST_NAMES[index % CONTEST_NAMES.length] + " · 第 " + String(index + 1) + " 场",
  url: "https://example.com/calendar/" + String(3001 + index),
  start_at: at(addDays(FIXED_TODAY, index - 5), "11:00:00"),
  end_at: at(addDays(FIXED_TODAY, index - 5), "13:00:00"),
  duration_seconds: 7200,
  phase: index < 5 ? "FINISHED" : index < 7 ? "RUNNING" : "UPCOMING",
  rule_type: index % 2 === 0 ? "CF" : "ICPC",
  kind: index % 4 === 0 ? "RATED" : "UNRATED",
  last_seen_at: TS.lastSync,
}))

/* ------------------------------------------------------------------ *
 * OJ / 插件授权 / 同步作业
 * ------------------------------------------------------------------ */

const ojAccounts = {
  items: [
    {
      id: ACCOUNT_ID,
      platform: "CODEFORCES",
      username: "jufe_linxiao",
      binding_version: 2,
      bound_at: "2026-09-02T00:00:00Z",
      mode: "SERVER",
      status: "SUCCEEDED",
      pending_full_sync: false,
      last_success_at: TS.lastSync,
      last_fetched_count: 379,
      consecutive_failure: 0,
    },
    {
      id: "0192f0c4-0000-7000-8000-000000000302",
      platform: "ATCODER",
      username: "jufe_lx",
      binding_version: 1,
      bound_at: "2026-09-03T00:00:00Z",
      mode: "SERVER",
      status: "IDLE",
      pending_full_sync: false,
      last_success_at: "2026-12-08T22:10:00Z",
      last_fetched_count: 118,
      consecutive_failure: 0,
    },
    {
      id: "0192f0c4-0000-7000-8000-000000000303",
      platform: "NOWCODER",
      username: "jufe_lx_nc",
      binding_version: 1,
      bound_at: "2026-09-04T00:00:00Z",
      mode: "SERVER",
      status: "FAILED",
      pending_full_sync: false,
      last_success_at: "2026-12-07T18:00:00Z",
      last_fetched_count: null,
      consecutive_failure: 2,
    },
    {
      id: "0192f0c4-0000-7000-8000-000000000304",
      platform: "LUOGU",
      username: "linxiao_lg",
      binding_version: 1,
      bound_at: "2026-09-05T00:00:00Z",
      mode: "PLUGIN",
      status: "QUEUED",
      pending_full_sync: true,
      last_success_at: null,
      last_fetched_count: null,
      consecutive_failure: 0,
    },
  ],
}

const pluginAuthorizations = {
  items: [
    {
      id: "0192f0c4-0000-7600-8000-000000000001",
      platform: "LUOGU",
      status: "ACTIVE",
      effective_status: "ACTIVE",
      scope: "sync:submit sync:profile",
      created_at: "2026-11-01T00:00:00Z",
      expires_at: "2027-03-01T00:00:00Z",
      last_used_at: TS.lastSync,
      revoked_at: null,
      client_kind: "userscript",
      client_version: "0.1.5",
      risk_version: "2026-12-04",
    },
    {
      id: "0192f0c4-0000-7600-8000-000000000002",
      platform: "QOJ",
      status: "PENDING",
      effective_status: "PENDING",
      scope: "sync:submit",
      created_at: TS.lastSync,
      expires_at: "2026-12-09T02:10:00Z",
      last_used_at: null,
      revoked_at: null,
      client_kind: "userscript",
      client_version: "0.1.5",
      risk_version: "2026-12-04",
    },
    {
      id: "0192f0c4-0000-7600-8000-000000000003",
      platform: "LUOGU",
      status: "REVOKED",
      effective_status: "REVOKED",
      scope: "sync:submit",
      created_at: "2026-10-01T00:00:00Z",
      expires_at: null,
      last_used_at: "2026-10-02T00:00:00Z",
      revoked_at: "2026-10-03T00:00:00Z",
      client_kind: "userscript",
      client_version: "0.1.4",
      risk_version: "2026-09-01",
    },
  ],
}

const syncState = {
  account_id: ACCOUNT_ID,
  platform: "CODEFORCES",
  mode: "SERVER",
  status: "RUNNING",
  checkpoint: "page=7",
  pending_full_sync: false,
  last_started_at: TS.lastSync,
  last_finished_at: null,
  last_success_at: TS.lastSubmit,
  last_error: null,
  last_fetched_count: 379,
  consecutive_failure: 0,
  updated_at: TS.lastSync,
}

const SYNC_JOB_STATUSES = ["SUCCEEDED", "RUNNING", "QUEUED", "FAILED", "EXPIRED"]

const syncJobs = Array.from({ length: 12 }, (_, index) => {
  const status = SYNC_JOB_STATUSES[index % SYNC_JOB_STATUSES.length]
  const platform = index % 5 === 4 ? null : contestPlatforms[index % 5]
  const day = addDays(FIXED_TODAY, -index)
  const created = at(day, String(9 + (index % 8)).padStart(2, "0") + ":05:00")
  const started = status === "QUEUED" ? null : at(day, "09:06:00")
  const finished =
    status === "SUCCEEDED" || status === "FAILED" || status === "EXPIRED"
      ? at(day, "09:09:30")
      : null
  return {
    id: "0192f0c4-0000-7700-8000-0000000000" + String(10 + index),
    user_id: MOCK_IDS.student,
    username: "s2024001",
    name: "林晓",
    platform,
    kind: ["CRON", "MANUAL", "BIND", "REBUILD"][index % 4],
    status,
    error_code:
      status === "FAILED" ? "UPSTREAM_RATE_LIMITED" : status === "EXPIRED" ? "JOB_EXPIRED" : null,
    error_message:
      status === "FAILED"
        ? "上游返回 429（限流）：Codeforces 请求被拒绝，已按 180s 退避重试 3 次仍失败，请稍后再试。"
        : status === "EXPIRED"
          ? "作业 2 小时未推进，已置为过期；可重新触发一次全量重建。"
          : null,
    created_at: created,
    started_at: started,
    finished_at: finished,
  }
})

/* ------------------------------------------------------------------ *
 * 名单导入日志
 * ------------------------------------------------------------------ */

const rosterImports = Array.from({ length: 12 }, (_, index) => {
  const status = index % 3 === 2 ? "FAILED" : "SUCCEEDED"
  return {
    id: "0192f0c4-0000-7800-8000-0000000000" + String(10 + index),
    kind: index % 2 === 0 ? "ADMIN" : "ELECTIVE",
    file_name:
      "2026-2027-1-" +
      (index % 2 === 0 ? "行政班" : "选课班") +
      "名单-信息管理学院-计算机科学与技术（中外合作办学）-最终版-v" +
      String(index + 1) +
      ".xlsx",
    total_rows: 120 + index * 7,
    inserted_rows: status === "FAILED" ? 0 : 12 + index,
    updated_rows: status === "FAILED" ? 0 : index % 5,
    unchanged_rows: status === "FAILED" ? 0 : 100 - index,
    status,
    error_message:
      status === "FAILED"
        ? "名单 第 " + String(index + 2) + " 行：学号应为 10 位数字（演示数据，非真实学生）"
        : null,
    uploaded_by: MOCK_IDS.admin,
    created_at: at(addDays(FIXED_TODAY, -index - 1), "08:30:00"),
  }
})

/** 名单学生（学生名单 tab、清空弹窗、单条新增的演示数据；学号与姓名都不是真实学生） */
const rosterStudents = [
  {
    student_id: "2205910001",
    name: "陈知远",
    college: "信息管理学院",
    major: "计算机科学与技术",
    admin_class: { id: MOCK_IDS.classId, name: CLASSES[0]?.name ?? "" },
    elective_class: null,
    claimed: true,
    account: { id: MOCK_IDS.student, username: "chenzhiyuan" },
    created_at: TS.lastSync,
    updated_at: TS.lastSync,
  },
  {
    student_id: "2205910002",
    name: "林晓",
    college: "信息管理学院",
    major: "软件工程",
    admin_class: { id: CLASSES[1]?.id ?? MOCK_IDS.classId, name: CLASSES[1]?.name ?? "" },
    elective_class: { id: CLASSES[3]?.id ?? MOCK_IDS.classId, name: CLASSES[3]?.name ?? "" },
    claimed: false,
    account: null,
    created_at: TS.lastSync,
    updated_at: TS.lastSync,
  },
]

/** 服务健康快照（GET /api/admin/system/health）：与 /healthz 逐字段同形，恒 200 */
const SYSTEM_HEALTH = {
  status: "ok",
  db: "ok",
  migration: { version: 20261201000000, ok: true },
  river: { queued: 3 },
  version: "v0.4.0",
}

/* ------------------------------------------------------------------ *
 * W6 新增页面：文化 / 提交 / 公告 / 任务 fixture
 * ------------------------------------------------------------------ */

const CULTURE_ARTICLES = [
  {
    id: "0192f0c4-0000-7900-8000-000000000001",
    category: "NOTE",
    status: "PUBLISHED",
    title: "2026 冬季集训题解合集：从双指针到可持久化线段树（含长标题测试）",
    summary: "覆盖入门到进阶的 12 道题，附洛谷/CF 链接与复杂度分析。",
    cover_asset_id: null,
    author_id: MOCK_IDS.student,
    author_name: "林晓",
    pinned: true,
    published_at: TS.lastSubmit,
    reject_reason: null,
    view_count: 1284,
    like_count: 96,
    favorite_count: 32,
    tags: ["题解", "集训", "动态规划"],
    created_at: "2026-12-01T08:00:00Z",
    updated_at: TS.lastSubmit,
  },
  {
    id: "0192f0c4-0000-7900-8000-000000000002",
    category: "NEWS",
    status: "PUBLISHED",
    title: "校队 2026 冬季招新与训练安排",
    summary: "每周三/周六训练，地点信息管理学院机房。",
    cover_asset_id: null,
    author_id: MOCK_IDS.admin,
    author_name: "系统管理员",
    pinned: false,
    published_at: "2026-12-02T08:00:00Z",
    reject_reason: null,
    view_count: 230,
    like_count: 18,
    favorite_count: 6,
    tags: ["招新"],
    created_at: "2026-12-01T09:00:00Z",
    updated_at: "2026-12-02T08:00:00Z",
  },
  {
    id: "0192f0c4-0000-7900-8000-000000000003",
    category: "GALLERY",
    status: "PUBLISHED",
    title: "省赛现场照片集",
    summary: "比赛现场、颁奖与合影。",
    cover_asset_id: null,
    author_id: MOCK_IDS.student,
    author_name: "林晓",
    pinned: false,
    published_at: "2026-11-28T08:00:00Z",
    reject_reason: null,
    view_count: 88,
    like_count: 12,
    favorite_count: 4,
    tags: ["图集", "省赛"],
    created_at: "2026-11-28T07:00:00Z",
    updated_at: "2026-11-28T08:00:00Z",
  },
]

const CULTURE_PENDING = CULTURE_ARTICLES.slice(0, 2).map((item, index) => ({
  ...item,
  status: "PENDING",
  pinned: false,
  published_at: null,
  title: "待审投稿 " + String(index + 1) + "：" + item.title,
}))

const cultureArticleDetail = (id: string) => ({
  ...(CULTURE_ARTICLES.find((item) => item.id === id) ?? CULTURE_ARTICLES[0]),
  content_md: "# 正文\n\n这是一篇用于视觉回归的 Markdown 文章。\n\n- 列表项\n- 第二项",
  liked: false,
  favorited: false,
})

const SUBMISSIONS = Array.from({ length: 20 }, (_, index) => ({
  id: "0192f0c4-0000-7a00-8000-0000000000" + String(10 + index),
  user_id: MOCK_IDS.student,
  platform: contestPlatforms[index % 5],
  problem_key: "CF" + String(2000 + index) + String.fromCharCode(65 + (index % 5)),
  problem_name:
    index % 4 === 0
      ? "一道名字非常非常长的题目：树上的动态规划与虚树优化（加强版）"
      : "训练题 " + String(index + 1),
  external_submit_id: "sub-" + String(index),
  verdict: index % 3 === 0 ? "AC" : index % 3 === 1 ? "WRONG_ANSWER" : "TIME_LIMIT_EXCEEDED",
  language: "C++20",
  submitted_at: at(addDays(FIXED_TODAY, -index), "12:30:00"),
  created_at: TS.lastSync,
}))

const submissionsPage = (path: string) => ({
  items: SUBMISSIONS,
  availability: {
    history_available: true,
    excluded_platforms: ["LEETCODE"],
    reason: "力扣没有提交流水，只提供生涯汇总",
  },
  self: path,
  first: path,
  prev: null,
  next: null,
  last: "",
})

const BULLETINS = Array.from({ length: 8 }, (_, index) => ({
  id: "0192f0c4-0000-7b00-8000-0000000000" + String(10 + index),
  title:
    index === 0
      ? "关于 2026 年冬季训练安排与机房开放时间的公告（置顶）"
      : "公告 " + String(index + 1) + "：训练/比赛/评奖通知",
  is_pinned: index === 0,
  author_id: MOCK_IDS.admin,
  author_name: "系统管理员",
  created_at: at(addDays(FIXED_TODAY, -index - 1), "08:00:00"),
  updated_at: at(addDays(FIXED_TODAY, -index - 1), "09:00:00"),
}))

/** 过期 ACTIVE 任务：固定时钟下截止时间早于“现在”，截止时间列要容纳日期与「已过期」徽标 */
const TASK_EXPIRED = {
  id: "0192f0c4-0000-7c00-8000-000000000020",
  title: "冬季集训往期任务（含长标题：动态规划 + 图论 + 字符串）",
  description: "",
  creator_id: MOCK_IDS.teacher,
  creator_role: "TEACHER",
  creator_name: "王海燕",
  start_at: at(addDays(FIXED_TODAY, -2), "00:00:00"),
  due_at: at(addDays(FIXED_TODAY, -1), "23:59:59"),
  status: "ACTIVE",
  created_at: at(addDays(FIXED_TODAY, -3), "08:00:00"),
  updated_at: TS.lastSync,
  archived_at: null,
  targets: [
    {
      type: "CLASS",
      target_id: MOCK_IDS.classId,
      name: "计算机科学与技术 2401 班（算法方向·示范班）",
      member_count: 12,
    },
  ],
  items: [],
  item_count: 5,
  my_completed: false,
}

const TASKS = [
  TASK_EXPIRED,
  ...Array.from({ length: 6 }, (_, index) => ({
    id: "0192f0c4-0000-7c00-8000-0000000000" + String(10 + index),
    title: "冬季集训第 " + String(index + 1) + " 周任务（含长标题：动态规划 + 图论 + 字符串）",
    description: "",
    creator_id: MOCK_IDS.teacher,
    creator_role: "TEACHER",
    creator_name: "王海燕",
    start_at: at(addDays(FIXED_TODAY, -index - 1), "00:00:00"),
    due_at: at(addDays(FIXED_TODAY, 7 - index), "23:59:59"),
    status: index === 5 ? "ARCHIVED" : "ACTIVE",
    created_at: at(addDays(FIXED_TODAY, -index - 2), "08:00:00"),
    updated_at: TS.lastSync,
    archived_at: index === 5 ? TS.lastSync : null,
    targets: [
      {
        type: "CLASS",
        target_id: MOCK_IDS.classId,
        name: "计算机科学与技术 2401 班（算法方向·示范班）",
        member_count: 12,
      },
    ],
    items: [],
    item_count: 3 + index,
    my_completed: index % 2 === 0 ? true : null,
  })),
]

const tasksPage = (path: string) => ({
  ...pageOf(TASKS, path),
  data_synced_at: TS.lastSync,
})

/* ------------------------------------------------------------------ *
 * 任务详情：24 个题项 × 80 名成员
 *
 * 视觉回归要覆盖两处「一屏可用性」：题项列表在宽屏两列、成员进度矩阵
 * 限高滚动且表头/成员列 sticky，所以 fixture 必须撑到 24 题、80 人。
 * ------------------------------------------------------------------ */

const TASK_DETAIL_ID = MOCK_IDS.taskId

interface TaskDetailItem {
  id: string
  type: "PROBLEM" | "COUNT" | "MANUAL"
  sort: number
  platform?: string | null
  problem_key?: string | null
  problem_name?: string | null
  problem_url?: string | null
  target_count?: number | null
  manual_title?: string | null
  manual_desc?: string | null
}

/** PROBLEM 只允许无「力扣」的 5 个平台（力扣只能做 COUNT/MANUAL） */
const TASK_DETAIL_PROBLEM_PLATFORMS = ["CODEFORCES", "ATCODER", "NOWCODER", "LUOGU", "QOJ"]

const TASK_DETAIL_ITEMS: TaskDetailItem[] = Array.from({ length: 24 }, (_, index) => {
  const id = "0192f0c4-0000-7e10-8000-" + String(index + 1).padStart(12, "0")
  const sort = index + 1
  if (index % 3 === 2) {
    return {
      id,
      type: "MANUAL",
      sort,
      platform: null,
      problem_key: null,
      problem_name: null,
      problem_url: null,
      target_count: null,
      manual_title: "机房上机签到 " + String(index - 1),
      manual_desc: null,
    }
  }
  if (index % 3 === 1) {
    return {
      id,
      type: "COUNT",
      sort,
      platform: null,
      problem_key: null,
      problem_name: null,
      problem_url: null,
      target_count: 20 + index,
      manual_title: null,
      manual_desc: null,
    }
  }
  const platform = TASK_DETAIL_PROBLEM_PLATFORMS[index % TASK_DETAIL_PROBLEM_PLATFORMS.length]
  const key = "CF" + String(2000 + index) + String.fromCharCode(65 + (index % 5))
  return {
    id,
    type: "PROBLEM",
    sort,
    platform,
    problem_key: key,
    problem_name:
      index % 4 === 0
        ? "一道名字非常非常长的题目：树上的动态规划与虚树优化（加强版）"
        : "训练题 " + String(index + 1),
    problem_url: "https://example.com/problem/" + key,
    target_count: null,
    manual_title: null,
    manual_desc: null,
  }
})

const taskDetailItemLabel = (item: TaskDetailItem): string => {
  if (item.type === "COUNT") return "窗口内 AC ≥ " + String(item.target_count ?? 0) + " 题"
  if (item.type === "MANUAL") return item.manual_title ?? "人工题"
  return (item.problem_key ?? "") + (item.problem_name ? " " + item.problem_name : "")
}

/**
 * 80 名成员：第 0 名是当前 teacher 会话（题项列表据此展示「自动判定 / 未完成 /
 * 人工确认」三态），第 30–47 名整单完成，让完成人数与完成率不是 0。
 */
const TASK_DETAIL_MEMBERS = Array.from({ length: 80 }, (_, index) => {
  const userId =
    index === 0
      ? MOCK_IDS.teacher
      : "0192f0c4-0000-7e20-8000-" + String(index + 1).padStart(12, "0")
  const name =
    index === 0
      ? "王海燕"
      : index === 1
        ? "阿卜杜热合曼·买买提艾力"
        : "学生 " + String(index + 1).padStart(2, "0")
  const items = TASK_DETAIL_ITEMS.map((item, itemIndex) => {
    const checked = item.type === "MANUAL" ? (index + itemIndex) % 5 === 0 : null
    const done =
      item.type === "MANUAL"
        ? checked === true
        : index >= 30 && index < 48
          ? true
          : (index + itemIndex) % 3 !== 0
    return { item_id: item.id, done, checked }
  })
  const done = items.filter((entry) => entry.done).length
  return {
    user_id: userId,
    username: "s" + String(2024001 + index),
    name,
    // 任务详情视觉路由是教师会话：staff 响应可含学号；部分设为 null 覆盖无学号时不占位
    student_id:
      index === 0 || index % 11 === 0 ? null : "22025" + String(index + 1).padStart(5, "0"),
    class_name:
      index % 9 === 0
        ? "计算机科学与技术 2402 班（卓越工程师方向·算法竞赛专项）"
        : "计算机科学与技术 2401 班",
    team_name: index % 3 === 0 ? "AC 自动机（2026 冬季集训一队）" : null,
    done,
    total: items.length,
    percent: Math.round((done / items.length) * 1000) / 10,
    completed: done === items.length,
    items,
  }
})

const TASK_DETAIL = {
  id: TASK_DETAIL_ID,
  title: "冬季集训第 3 周任务：24 道题与上机确认",
  description: "覆盖动态规划、图论与字符串；人工题需到机房签到。",
  creator_id: MOCK_IDS.teacher,
  creator_role: "TEACHER",
  creator_name: "王海燕",
  start_at: at(addDays(FIXED_TODAY, -7), "00:00:00"),
  due_at: at(addDays(FIXED_TODAY, 7), "23:59:59"),
  status: "ACTIVE",
  created_at: at(addDays(FIXED_TODAY, -8), "08:00:00"),
  updated_at: TS.lastSync,
  archived_at: null,
  targets: [
    {
      type: "CLASS",
      target_id: MOCK_IDS.classId,
      name: "计算机科学与技术 2401 班",
    },
  ],
  items: TASK_DETAIL_ITEMS,
  item_count: TASK_DETAIL_ITEMS.length,
  my_completed: false,
}

const TASK_DETAIL_DONE_MEMBERS = TASK_DETAIL_MEMBERS.filter((member) => member.completed).length
const TASK_DETAIL_PERCENT =
  Math.round((TASK_DETAIL_DONE_MEMBERS / TASK_DETAIL_MEMBERS.length) * 1000) / 10

const TASK_DETAIL_PROGRESS = {
  task_id: TASK_DETAIL_ID,
  status: "ACTIVE",
  totals: {
    done: TASK_DETAIL_DONE_MEMBERS,
    total: TASK_DETAIL_MEMBERS.length,
    percent: TASK_DETAIL_PERCENT,
  },
  members: TASK_DETAIL_MEMBERS,
  from_snapshot: false,
  generated_at: TS.generatedAt,
}

const TASK_DETAIL_STATISTICS = {
  task_id: TASK_DETAIL_ID,
  title: TASK_DETAIL.title,
  status: "ACTIVE",
  start_at: TASK_DETAIL.start_at,
  due_at: TASK_DETAIL.due_at,
  total_members: TASK_DETAIL_MEMBERS.length,
  done_members: TASK_DETAIL_DONE_MEMBERS,
  completion_rate: TASK_DETAIL_PERCENT,
  items: TASK_DETAIL_ITEMS.map((item) => ({
    item_id: item.id,
    type: item.type,
    sort: item.sort,
    label: taskDetailItemLabel(item),
    done_count: TASK_DETAIL_MEMBERS.filter(
      (member) => member.items.find((entry) => entry.item_id === item.id)?.done === true,
    ).length,
  })),
  from_snapshot: false,
  generated_at: TS.generatedAt,
}

const TEAMS_FIXTURE = Array.from({ length: 8 }, (_, index) => ({
  id: "0192f0c4-0000-7d00-8000-0000000000" + String(10 + index),
  name: index === 0 ? "AC 自动机（2026 冬季集训一队·长队名测试）" : "训练队 " + String(index + 1),
  status: "ACTIVE",
  leader_id: "0192f0c4-0000-7300-8000-0000000000" + String(10 + index),
  member_count: 3 + (index % 5),
  created_at: at(addDays(FIXED_TODAY, -index - 1), "08:00:00"),
  updated_at: TS.lastSync,
}))

/* ------------------------------------------------------------------ *
 * 响应分发
 * ------------------------------------------------------------------ */

const matches = (path: string, pattern: RegExp): RegExpMatchArray | null => path.match(pattern)

const usersForQuery = (url: URL): MockUser[] => {
  const role = url.searchParams.get("role")
  const status = url.searchParams.get("status")
  const keyword = (url.searchParams.get("keyword") ?? "").trim().toLowerCase()
  return USERS.filter((user) => {
    if (role && user.role !== role) return false
    if (status && user.status !== status) return false
    if (keyword && !(user.username + user.name).toLowerCase().includes(keyword)) return false
    return true
  })
}

const unknownFallback = (method: string, path: string): PageEnvelope => {
  console.warn("[visual-mocks] 未覆盖的 " + method + " " + path + "，已返回空 Page 兜底")
  return emptyPage(path)
}

/**
 * 给一个页面装上确定性 API fixture。
 *
 * 用法：await installApiMocks(page, "student")（必须在 page.goto 之前调用）。
 */
export interface ApiMockOptions {
  /** 覆盖 /api/admin/period-reports 响应（PDF 用例切月/周/全空 fixture；默认月报全量） */
  periodReport?: unknown
  /** 覆盖 /api/oj/sync-overview 响应（/me/oj 多状态矩阵按场景注入） */
  ojOverview?: unknown
  /** 覆盖 /api/users/{id}/statistics/overview（空态 / 只有 WA 提交的场景注入） */
  overview?: unknown
}

export async function installApiMocks(
  page: Page,
  session: SessionKind,
  options: ApiMockOptions = {},
): Promise<void> {
  const periodReport = options.periodReport ?? PERIOD_REPORT_VISUAL
  const ojOverview = options.ojOverview ?? OJ_OVERVIEW_DEFAULT
  await page.route(
    (url) => url.pathname.startsWith("/api/"),
    async (route) => {
      const request = route.request()
      const url = new URL(request.url())
      const rawPath = url.pathname.replace(/\/+$/, "")
      const path = rawPath || "/"
      const method = request.method().toUpperCase()

      const send = async (
        status: number,
        body: unknown,
        contentType = "application/json; charset=utf-8",
      ): Promise<void> => {
        await route.fulfill({
          status,
          headers: { "content-type": contentType, "x-request-id": "mock-visual-trace" },
          body: JSON.stringify(body),
        })
      }

      const sendJson = (status: number, body: unknown) => send(status, body)

      const sendNoContent = async (): Promise<void> => {
        await route.fulfill({
          status: 204,
          headers: { "x-request-id": "mock-visual-trace" },
        })
      }

      const sendProblem = (status: number, code: string, detail: string) =>
        send(status, problemOf(status, code, detail), "application/problem+json; charset=utf-8")

      /* ---- 会话（登录态的唯一真相源） ---- */
      if (path === "/api/auth/session") {
        if (method === "DELETE") return sendNoContent()
        if (method === "POST") {
          return sendJson(201, sessionBody(session === "anonymous" ? "student" : session))
        }
        if (session === "anonymous") {
          return sendProblem(401, "UNAUTHENTICATED", "请先登录")
        }
        return sendJson(200, sessionBody(session))
      }

      if (method !== "GET") {
        if (path === "/api/auth/password" && method === "PATCH") return sendNoContent()

        const userPatch = matches(path, /^\/api\/users\/([^/]+)$/)
        if (userPatch && method === "PATCH") {
          const detail = userDetail(userPatch[1], session) ?? USERS[0]
          return sendJson(200, detail)
        }

        const passwordReset = matches(path, /^\/api\/users\/([^/]+)\/password-resets$/)
        if (passwordReset && method === "POST") {
          return sendJson(200, { temporary_password: "Temp-Passw0rd-2026" })
        }

        if (path === "/api/classes" && method === "POST") {
          return sendJson(201, CLASSES[0])
        }
        if (matches(path, /^\/api\/classes\/[^/]+$/) && method === "PATCH") {
          return sendJson(200, CLASSES[0])
        }
        if (matches(path, /^\/api\/classes\/[^/]+$/) && method === "DELETE") {
          return sendNoContent()
        }
        if (path === "/api/class-merges" && method === "POST") {
          return sendJson(200, {
            source_class: CLASSES[1],
            target_class: CLASSES[0],
            moved_members: 12,
          })
        }

        if (path === "/api/roster-imports" && method === "POST") {
          return sendJson(201, rosterImports[0])
        }

        if (path === "/api/roster-students" && method === "POST") {
          const body = (request.postDataJSON() ?? {}) as Record<string, unknown>
          return sendJson(201, {
            student_id: String(body.student_id ?? ""),
            name: String(body.name ?? ""),
            college: String(body.college ?? ""),
            major: String(body.major ?? ""),
            admin_class: null,
            elective_class: null,
            claimed: false,
            account: null,
            created_at: TS.lastSync,
            updated_at: TS.lastSync,
          })
        }

        if (path === "/api/roster-clear" && method === "POST") {
          // dry_run 与真执行只差「有没有写库」：演示统一给同一份计数
          return sendJson(200, {
            scope: { kind: "ADMIN", class_id: null, keyword: null },
            dry_run: true,
            matched_rows: rosterStudents.length,
            claimed_rows: rosterStudents.filter((item) => item.claimed).length,
            detached_rows: rosterStudents.length,
            deleted_rows: 0,
            memberships_cleared: 0,
          })
        }

        if (path === "/api/oj-accounts" && method === "POST") {
          return sendJson(201, ojAccounts.items[0])
        }
        if (matches(path, /^\/api\/oj-accounts\/[^/]+$/) && method === "PATCH") {
          return sendJson(200, ojAccounts.items[0])
        }
        if (matches(path, /^\/api\/oj-accounts\/[^/]+$/) && method === "DELETE") {
          return sendNoContent()
        }
        if (matches(path, /^\/api\/oj\/bindings\/[^/]+$/) && method === "DELETE") {
          return sendNoContent()
        }

        if (path === "/api/plugin-authorizations" && method === "POST") {
          return sendJson(201, {
            id: "0192f0c4-0000-7600-8000-000000000009",
            platform: "LUOGU",
            authorization_url: "https://example.com/plugin/authorize?code=claim-demo",
            claim_code: "CLAIM-DEMO-0001",
            claim_code_expires_at: "2026-12-09T02:10:00Z",
          })
        }
        if (matches(path, /^\/api\/plugin-authorizations\/[^/]+$/) && method === "DELETE") {
          return sendNoContent()
        }

        if (path === "/api/sync-jobs" && method === "POST") {
          await route.fulfill({
            status: 202,
            headers: {
              "content-type": "application/json; charset=utf-8",
              "retry-after": "5",
              "x-request-id": "mock-visual-trace",
            },
            body: JSON.stringify(syncJobs[1]),
          })
          return
        }

        return sendJson(200, unknownFallback(method, path))
      }

      /* ---- GET ---- */

      if (path === "/api/users") {
        return sendJson(200, pageOf(usersForQuery(url), path))
      }

      const userStatistics = matches(path, /^\/api\/users\/([^/]+)\/statistics$/)
      if (userStatistics) {
        return sendJson(
          200,
          statistics(userStatistics[1], url.searchParams.get("period") ?? "CAREER"),
        )
      }

      const userOverview = matches(path, /^\/api\/users\/([^/]+)\/statistics\/overview$/)
      if (userOverview) {
        return sendJson(200, options.overview ?? overview(userOverview[1]))
      }

      const heatmap = matches(path, /^\/api\/users\/([^/]+)\/statistics\/heatmap$/)
      if (heatmap) {
        const fromParam = url.searchParams.get("from")
        const toParam = url.searchParams.get("to")
        const from = isDate(fromParam) ? fromParam : addDays(FIXED_TODAY, -364)
        const to = isDate(toParam) ? toParam : FIXED_TODAY
        return sendJson(200, buildHeatmap(from, to, url.searchParams.get("mode") ?? "SUBMIT"))
      }

      if (matches(path, /^\/api\/users\/[^/]+\/statistics\/platforms$/)) {
        return sendJson(200, platforms)
      }

      const userTeamMatch = matches(path, /^\/api\/users\/([^/]+)\/team$/)
      if (userTeamMatch) {
        return sendJson(200, {
          team: {
            id: "0192f0c4-0000-7800-8000-000000000801",
            name: "算法一队（长队名测试）",
            role: "LEADER",
            joined_at: "2026-09-01T02:00:00Z",
          },
        })
      }

      const userDetailMatch = matches(path, /^\/api\/users\/([^/]+)$/)
      if (userDetailMatch) {
        const detail = userDetail(userDetailMatch[1], session)
        if (!detail) return sendProblem(404, "NOT_FOUND", "用户不存在")
        return sendJson(200, detail)
      }

      if (path === "/api/classes") {
        return sendJson(200, pageOf(CLASSES, path))
      }

      const classStats = matches(path, /^\/api\/classes\/([^/]+)\/statistics$/)
      if (classStats) {
        return sendJson(200, classStatistics(classStats[1]))
      }

      if (matches(path, /^\/api\/classes\/[^/]+\/members$/)) {
        return sendJson(200, pageOf(USERS, path, path))
      }

      const classDetail = matches(path, /^\/api\/classes\/([^/]+)$/)
      if (classDetail) {
        return sendJson(200, classBrief(classDetail[1]))
      }

      if (path === "/api/rankings") {
        const scope = url.searchParams.get("scope") ?? "GLOBAL"
        const period = url.searchParams.get("period") ?? "CAREER"
        const snapshot = rankingSnapshot(session, scope, period, url.searchParams.get("scope_id"))
        return sendJson(200, {
          ...pageOf(snapshot.items, path, path),
          scope,
          period,
          generated_at: TS.generatedAt,
          expires_at: TS.expiresAt,
          my_rank: snapshot.my_rank,
        })
      }

      if (path === "/api/contests") {
        return sendJson(200, pageOf(contests, path))
      }

      const matrix = matches(path, /^\/api\/contests\/([^/]+)\/matrix$/)
      if (matrix) {
        return sendJson(200, contestMatrix(matrix[1]))
      }

      if (path === "/api/contest-calendar") {
        const from = url.searchParams.get("from")
        const to = url.searchParams.get("to")
        const limit = Number(url.searchParams.get("limit") ?? "50")
        const fromMs = from ? Date.parse(from) : null
        const toMs = to ? Date.parse(to) : null
        const entries = calendarEntries.filter((item) => {
          const start = Date.parse(item.start_at)
          if (fromMs !== null && start < fromMs) return false
          if (toMs !== null && start > toMs) return false
          return true
        })
        return sendJson(200, pageOf(entries.slice(0, limit), path))
      }

      if (path === "/api/oj-accounts") {
        return sendJson(200, ojAccounts)
      }

      if (path === "/api/oj/sync-overview") {
        return sendJson(200, ojOverview)
      }

      if (matches(path, /^\/api\/oj-accounts\/[^/]+\/sync-state$/)) {
        return sendJson(200, syncState)
      }

      if (path === "/api/plugin-authorizations") {
        return sendJson(200, pluginAuthorizations)
      }

      if (path === "/api/sync-jobs") {
        return sendJson(200, pageOf(syncJobs, path))
      }

      const syncJob = matches(path, /^\/api\/sync-jobs\/([^/]+)$/)
      if (syncJob) {
        const found = syncJobs.find((job) => job.id === syncJob[1]) ?? syncJobs[0]
        return sendJson(200, found)
      }

      if (path === "/api/roster-imports") {
        const kind = url.searchParams.get("kind")
        const status = url.searchParams.get("status")
        const items = rosterImports.filter(
          (item) => (!kind || item.kind === kind) && (!status || item.status === status),
        )
        return sendJson(200, pageOf(items, path))
      }

      if (path === "/api/roster-students") {
        const keyword = url.searchParams.get("keyword")
        const items = rosterStudents.filter(
          (item) => !keyword || item.student_id.startsWith(keyword) || item.name.includes(keyword),
        )
        return sendJson(200, pageOf(items, path))
      }

      /* ---- W6 新增页面用到的资源 ---- */
      if (path === "/api/teams") {
        return sendJson(200, pageOf(TEAMS_FIXTURE, path))
      }

      if (path === "/api/admin/system/health") {
        return sendJson(200, SYSTEM_HEALTH)
      }

      if (path === "/api/admin/period-reports") {
        return sendJson(200, periodReport)
      }

      if (path === "/api/operation-logs") {
        return sendJson(200, pageOf([], path))
      }

      if (path === "/api/system-configs") {
        return sendJson(200, [])
      }

      if (path === "/api/culture/articles") {
        const status = url.searchParams.get("status")
        const items = status === "PENDING" ? CULTURE_PENDING : CULTURE_ARTICLES
        return sendJson(200, pageOf(items, path))
      }

      const cultureDetail = matches(path, /^\/api\/culture\/articles\/([^/]+)$/)
      if (cultureDetail) {
        return sendJson(200, cultureArticleDetail(cultureDetail[1]))
      }

      if (path === "/api/submissions") {
        return sendJson(200, submissionsPage(path))
      }

      if (path === "/api/bulletins") {
        return sendJson(200, pageOf(BULLETINS, path))
      }

      const bulletinDetail = matches(path, /^\/api\/bulletins\/([^/]+)$/)
      if (bulletinDetail) {
        const found = BULLETINS.find((item) => item.id === bulletinDetail[1]) ?? BULLETINS[0]
        return sendJson(200, { ...found, content_md: "## 公告正文\n\n" + found.title })
      }

      const taskStatistics = matches(path, /^\/api\/tasks\/([^/]+)\/statistics$/)
      if (taskStatistics) {
        return sendJson(200, TASK_DETAIL_STATISTICS)
      }

      const taskProgress = matches(path, /^\/api\/tasks\/([^/]+)\/progress$/)
      if (taskProgress) {
        return sendJson(200, TASK_DETAIL_PROGRESS)
      }

      const taskDetail = matches(path, /^\/api\/tasks\/([^/]+)$/)
      if (taskDetail) {
        return sendJson(200, TASK_DETAIL)
      }

      if (path === "/api/tasks") {
        return sendJson(200, tasksPage(path))
      }

      return sendJson(200, unknownFallback(method, path))
    },
  )
}

/* ------------------------------------------------------------------ *
 * 页面打开与稳定等待（视觉用例共用）
 * ------------------------------------------------------------------ */

/**
 * 打开指定路由：固定时钟 → 写入主题 localStorage → 装 fixture → 导航 → 等数据就绪。
 *
 * 固定时钟让热力图/赛历/相对日期不随运行日漂移；主题 key 直接复用
 * src/shared/utils/theme.ts 的 THEME_STORAGE_KEY（避免测试自己写一份键名）。
 * 就绪等待用每路由显式的 ready 元素与 loading-state 消失，不再等 networkidle
 * （后者每次至少白等空闲窗口，且把无关后台请求算进等待）。
 */
export async function openVisualRoute(
  page: Page,
  route: VisualRoute,
  theme: VisualTheme,
  options: ApiMockOptions = {},
): Promise<void> {
  await page.clock.setFixedTime(new Date(FIXED_NOW_ISO))
  await page.addInitScript(
    (arg: { key: string; value: string }) => {
      window.localStorage.setItem(arg.key, arg.value)
    },
    { key: THEME_STORAGE_KEY, value: theme },
  )
  await installApiMocks(page, route.session, options)
  await page.goto(route.path)
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme)
  await expect(route.landmark(page)).toBeVisible()
  const ready = route.ready(page)
  for (const locator of Array.isArray(ready) ? ready : [ready]) {
    await expect(locator).toBeVisible()
  }
  await expect(page.getByTestId("loading-state")).toHaveCount(0)
  await page.evaluate(async () => {
    await document.fonts.ready
  })
  // 等两帧，确保数据响应触发的渲染已经落到 DOM
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
      }),
  )
}
