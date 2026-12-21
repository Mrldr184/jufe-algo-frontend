/**
 * MSW handlers（F02 的最小契约集）：
 * - GET  /api/auth/session → 默认 401 problem（未登录）
 * - POST /api/auth/session → 200 + user + csrf_token
 * - 其余请求默认不拦截（onUnhandledRequest: "error" 会让用例显式声明）
 * 单个用例可用 server.use(...) 覆盖。
 */
import { http, HttpResponse } from "msw"
import type { Problem } from "@/shared/api/problem"
import { teamHandlers } from "./teamHandlers"

export const PROBLEM_401: Problem = {
  type: "about:blank",
  title: "Unauthenticated",
  status: 401,
  detail: "请先登录。",
  instance: "/api/auth/session",
  code: "UNAUTHENTICATED",
  trace_id: "trace-401",
}

export const SESSION_PAYLOAD = {
  user: {
    id: "01930000-0000-7000-8000-000000000001",
    username: "dev_user",
    name: "开发用户",
    role: "STUDENT",
    student_id: null,
    avatar_url: "",
  },
  csrf_token: "a".repeat(64),
}

/** problem+json 响应构造器（测试用） */
export const problemResponse = (status: number, code: string, detail: string) =>
  HttpResponse.json(
    {
      type: "about:blank",
      title: code,
      status,
      detail,
      code,
      trace_id: "trace-" + status,
    } satisfies Problem,
    {
      status,
      headers: { "content-type": "application/problem+json", "x-request-id": "trace-" + status },
    },
  )

/** 认领成功返回的用户摘要（201，不带 Location —— 《用户与登录》 #3） */
export const CLAIMED_USER = {
  id: "01930000-0000-7000-8000-000000000101",
  username: "s20230001",
  name: "张三",
  role: "STUDENT",
  student_id: "2202506853",
  avatar_url: "",
}

/** 教师注册成功返回的用户摘要 */
export const TEACHER_USER = {
  id: "01930000-0000-7000-8000-000000000102",
  username: "t20230001",
  name: "李老师",
  role: "TEACHER",
  student_id: null,
  avatar_url: "",
}

/** GET /api/users/{id} 的详情（含 ORG 学籍投影） */
export const USER_DETAIL = {
  id: "01930000-0000-7000-8000-000000000101",
  username: "s20230001",
  name: "张三",
  role: "STUDENT",
  status: "ACTIVE",
  student_id: "2202506853",
  avatar_url: "",
  admin_class: { id: "01930000-0000-7000-8000-000000000301", name: "2202 班" },
  elective_class: null,
  created_at: "2026-12-08T10:00:00Z",
  oj_accounts: [
    { platform: "CODEFORCES", username: "tourist" },
    { platform: "ATCODER", username: "chokudai" },
  ],
}

/** GET /api/users/{id}/team 的所属团队 fixture */
export const USER_TEAM = {
  id: "01930000-0000-7000-8000-000000000801",
  name: "算法一队",
  role: "LEADER",
  joined_at: "2026-09-01T02:00:00Z",
}

export const userTeamResponse = () => ({ team: USER_TEAM })

/** 后台用户列表 fixture（W2-18；学号/邮箱不在后台 UI 展示） */
export const ADMIN_USER_ROW = {
  id: "01930000-0000-7000-8000-000000000201",
  username: "s20230001",
  name: "张三",
  role: "STUDENT",
  status: "ACTIVE",
  student_id: "2202506853",
  avatar_url: "",
}

/** 后台用户列表页（游标分页：第一页 next 有值，第二页 next=null） */
export const usersPage = (withNext: boolean) => ({
  items: [ADMIN_USER_ROW],
  self: "/api/users?limit=20",
  first: "/api/users?limit=20",
  prev: null,
  next: withNext ? "/api/users?limit=20&cursor=page2" : null,
  last: "/api/users?limit=20&cursor=page2",
})

/** 班级 fixture（W2-18） */
export const ADMIN_CLASS = {
  id: "01930000-0000-7000-8000-000000000301",
  type: "ADMIN",
  name: "2202 班",
  college: "信息管理学院",
  major: "计算机科学与技术",
  status: "ACTIVE",
  member_count: 2,
  created_at: "2026-12-08T08:00:00Z",
  updated_at: "2026-12-08T08:00:00Z",
}

export const classesPage = () => ({
  items: [ADMIN_CLASS],
  self: "/api/classes?limit=20",
  first: "/api/classes?limit=20",
  prev: null,
  next: null,
  last: "/api/classes?limit=20",
})

/** 班级成员 fixture：契约里 student_id/email 为 null（《权限与可见性》） */
export const CLASS_MEMBER = {
  id: "01930000-0000-7000-8000-000000000202",
  username: "s20230002",
  name: "李四",
  role: "STUDENT",
  status: "ACTIVE",
  student_id: null,
  avatar_url: "",
}

export const classMembersPage = () => ({
  items: [CLASS_MEMBER],
  self: "/api/classes/01930000-0000-7000-8000-000000000301/members?limit=50",
  first: "/api/classes/01930000-0000-7000-8000-000000000301/members?limit=50",
  prev: null,
  next: null,
  last: "/api/classes/01930000-0000-7000-8000-000000000301/members?limit=50",
})

/** 名单导入日志 fixture（上传即导入） */
export const ROSTER_IMPORT = {
  id: "01930000-0000-7000-8000-000000000401",
  kind: "ADMIN",
  file_name: "rosters-2202.xlsx",
  total_rows: 3,
  inserted_rows: 2,
  updated_rows: 1,
  unchanged_rows: 0,
  status: "SUCCEEDED",
  error_message: null,
  uploaded_by: "01930000-0000-7000-8000-000000000001",
  created_at: "2026-12-08T08:10:00Z",
}

export const ROSTER_IMPORT_FAILED = {
  ...ROSTER_IMPORT,
  id: "01930000-0000-7000-8000-000000000402",
  status: "FAILED",
  inserted_rows: 0,
  updated_rows: 0,
  unchanged_rows: 0,
  error_message: "roster.xlsx 第 3 行：学号应为 10 位数字",
  created_at: "2026-12-08T08:20:00Z",
}

export const rosterImportsPage = (items: unknown[] = [ROSTER_IMPORT]) => ({
  items,
  self: "/api/roster-imports?limit=20",
  first: "/api/roster-imports?limit=20",
  prev: null,
  next: null,
  last: "/api/roster-imports?limit=20",
})

/* ---------------- W3e（OJI 绑定 / 插件授权 / OJD 统计）fixtures ---------------- */

/** OJ 绑定 fixture：CF 已绑定且同步成功；洛谷绑定但走插件模式 */
export const OJ_ACCOUNT_CF = {
  id: "01930000-0000-7000-8000-000000000501",
  platform: "CODEFORCES",
  username: "tourist",
  binding_version: 1,
  bound_at: "2026-12-01T02:00:00Z",
  mode: "SERVER",
  status: "SUCCEEDED",
  pending_full_sync: false,
  last_success_at: "2026-12-08T02:00:00Z",
  last_fetched_count: 120,
  consecutive_failure: 0,
}

export const OJ_ACCOUNT_LUOGU = {
  id: "01930000-0000-7000-8000-000000000502",
  platform: "LUOGU",
  username: "s20230001",
  binding_version: 1,
  bound_at: "2026-12-02T02:00:00Z",
  mode: "PLUGIN",
  status: "IDLE",
  pending_full_sync: true,
  last_success_at: null,
  last_fetched_count: null,
  consecutive_failure: 0,
}

export const ojAccountsList = (items = [OJ_ACCOUNT_CF, OJ_ACCOUNT_LUOGU]) => ({ items })

/** 同步状态 fixture：默认 RUNNING（用于轮询用例） */
export const SYNC_STATE_RUNNING = {
  account_id: OJ_ACCOUNT_CF.id,
  platform: "CODEFORCES",
  mode: "SERVER",
  status: "RUNNING",
  checkpoint: "page-3",
  pending_full_sync: false,
  last_started_at: "2026-12-08T03:00:00Z",
  last_finished_at: null,
  last_success_at: "2026-12-08T02:00:00Z",
  last_error: null,
  last_fetched_count: 40,
  consecutive_failure: 0,
  updated_at: "2026-12-08T03:00:10Z",
}

/** 同步状态 fixture：失败（带 last_error） */
export const SYNC_STATE_FAILED = {
  ...SYNC_STATE_RUNNING,
  status: "FAILED",
  last_error: "平台返回人机验证，已停止自动重试。",
  consecutive_failure: 2,
}

/**
 * 平台统计 fixture —— 三数逐平台直出（力扣来自快照，正常显示数字）；
 * 未绑定平台三数为 null（不是 0），UI 显示「—」。每行满足 solved ≤ ac_submits ≤ submits。
 */
export const PLATFORM_STATS = {
  items: [
    {
      platform: "CODEFORCES",
      bound: true,
      solved: 300,
      ac_submits: 400,
      submits: 900,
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
      solved: 120,
      ac_submits: 140,
      submits: 160,
      submit_history_available: false,
      daily_ac_available: false,
      observed_at: "2026-12-08T02:00:00Z",
      previous_observed_at: "2026-12-07T02:00:00Z",
      previous_solved: 114,
      delta_24h: 6,
    },
    {
      platform: "LUOGU",
      bound: false,
      solved: null,
      ac_submits: null,
      submits: null,
      submit_history_available: false,
      daily_ac_available: false,
      observed_at: null,
      previous_observed_at: null,
      previous_solved: null,
      delta_24h: null,
    },
  ],
}

/** 个人统计 fixture：CAREER 三数含力扣；时间窗三数不含（excluded_platforms 声明） */
export const USER_STATISTICS = {
  user_id: "01930000-0000-7000-8000-000000000101",
  period: "CAREER",
  solved_problems: 420,
  ac_submits: 520,
  submits: 900,
  active_days: 88,
  last_submit_at: "2026-12-08T02:00:00Z",
  availability: {
    submit_history_available: true,
    ac_detail_available: false,
    excluded_platforms: ["LEETCODE"],
  },
}

/** 热力图 fixture：力扣日 AC 不可得 → day.ac = null */
export const HEATMAP = {
  from: "2026-01-01",
  to: "2026-12-08",
  mode: "SUBMIT",
  days: [
    { date: "2026-12-07", submits: 5, ac: null },
    { date: "2026-12-08", submits: 2, ac: null },
  ],
  totals: { submits: 7, ac: null },
  availability: {
    submit_history_available: true,
    ac_detail_available: false,
    excluded_platforms: ["LEETCODE"],
  },
}

/** 插件授权 fixture：一条 LUOGU ACTIVE、一条 QOJ REVOKED */
export const PLUGIN_AUTHORIZATIONS = {
  items: [
    {
      id: "01930000-0000-7000-8000-000000000601",
      platform: "LUOGU",
      status: "ACTIVE",
      scope: "oj:sync",
      created_at: "2026-12-05T02:00:00Z",
      // ACTIVE 授权必有 90 天到期时间（后端 Syncable 要求非空且未过期）；固定远期避免时间炸弹。
      expires_at: "2099-12-05T02:00:00Z",
      last_used_at: "2026-12-08T01:00:00Z",
      revoked_at: null,
      client_kind: "userscript",
      client_version: "0.1.5",
      risk_version: null,
    },
    {
      id: "01930000-0000-7000-8000-000000000602",
      platform: "QOJ",
      status: "REVOKED",
      scope: "oj:sync",
      created_at: "2026-12-01T02:00:00Z",
      expires_at: null,
      last_used_at: null,
      revoked_at: "2026-12-02T02:00:00Z",
      client_kind: "userscript",
      client_version: "0.1.4",
      risk_version: null,
    },
  ],
}

/** 授权发起结果 fixture（claim_code 是一次性测试替身，非真实凭据） */
export const PLUGIN_GRANT = {
  id: "01930000-0000-7000-8000-000000000603",
  platform: "LUOGU",
  authorization_url: "http://localhost:3000/plugin/authorize?code=fixture",
  claim_code: "claimcodefixture", // gitleaks:allow
  claim_code_expires_at: "2026-12-08T03:02:00Z",
}

/* ---------------- W3e 第二批：排行榜 / 班级统计 / 比赛 / 赛历 / 同步作业 ---------------- */

/** 排行榜页（第一页 next 有值；official 之类字段没有，rank 一定是数字） */
export const rankingsPage = (withNext = true) => ({
  items: [
    {
      rank: 1,
      user_id: "01930000-0000-7000-8000-000000000701",
      username: "s20230001",
      name: "张三",
      role: "STUDENT",
      class_name: "2202 班",
      team_name: "队 A",
      score: 420,
      week_score: 12,
      last_submit_at: "2026-12-08T02:00:00Z",
    },
    {
      rank: 2,
      user_id: "01930000-0000-7000-8000-000000000702",
      username: "s20230002",
      name: "李四",
      role: "STUDENT",
      class_name: "2202 班",
      team_name: null,
      score: 300,
      // 本周增量缺失：UI 必须显示「—」，不能是 0
      week_score: null,
      last_submit_at: null,
    },
  ],
  scope: "GLOBAL",
  period: "CAREER",
  generated_at: "2026-12-08T03:00:00Z",
  expires_at: "2026-12-08T03:01:00Z",
  self: "/api/rankings?limit=20",
  first: "/api/rankings?limit=20",
  prev: null,
  next: withNext ? "/api/rankings?limit=20&cursor=rank-page2" : null,
  last: "/api/rankings?limit=20&cursor=rank-page2",
})

/** 班级统计（含 members / daily_series 365 / teams / availability 四段） */
export const CLASS_STATS = {
  class_id: "01930000-0000-7000-8000-000000000301",
  class_name: "2202 班",
  member_count: 2,
  total_ac: 720,
  avg_ac: 360,
  week_ac: 22,
  active_members: 2,
  members: [
    {
      user_id: "01930000-0000-7000-8000-000000000701",
      username: "s20230001",
      name: "张三",
      role: "STUDENT",
      total_ac: 420,
      week_ac: 12,
      rank: 1,
      last_submit_at: "2026-12-08T02:00:00Z",
    },
    {
      user_id: "01930000-0000-7000-8000-000000000702",
      username: "s20230002",
      name: "李四",
      role: "STUDENT",
      total_ac: 300,
      week_ac: 10,
      rank: 2,
      last_submit_at: null,
    },
  ],
  daily_series: [
    { date: "2026-12-07", ac: 5, active_users: 2 },
    { date: "2026-12-08", ac: 3, active_users: 1 },
  ],
  teams: [
    {
      team_id: "01930000-0000-7000-8000-000000000801",
      team_name: "队 A",
      members: 3,
      total_ac: 900,
      week_ac: 30,
      avg_ac: 300,
    },
  ],
  availability: {
    submit_history_available: true,
    ac_detail_available: false,
    excluded_platforms: ["LEETCODE"],
  },
}

/** 比赛列表页 */
export const contestsPage = () => ({
  items: [
    {
      id: "01930000-0000-7000-8000-000000000901",
      platform: "CODEFORCES",
      external_contest_id: "1900",
      name: "Codeforces Round 1900",
      url: "https://codeforces.com/contest/1900",
      start_at: "2026-12-07T12:00:00Z",
      end_at: "2026-12-07T14:15:00Z",
      phase: "FINISHED",
      total_count: 6,
      rank: 12,
      ac_count: 3,
      official_rank_available: true,
    },
    {
      id: "01930000-0000-7000-8000-000000000902",
      platform: "LEETCODE",
      external_contest_id: "weekly-399",
      name: "LeetCode 周赛 399",
      url: "https://leetcode.cn/contest/weekly-contest-399/",
      start_at: "2026-12-06T02:30:00Z",
      end_at: "2026-12-06T04:00:00Z",
      phase: "FINISHED",
      total_count: 4,
      // 力扣不提供官方名次：null 而不是 0
      rank: null,
      ac_count: null,
      official_rank_available: false,
    },
  ],
  self: "/api/contests?limit=20",
  first: "/api/contests?limit=20",
  prev: null,
  next: null,
  last: "/api/contests?limit=20",
})

/**
 * 比赛站内榜：**official_rank_available=false 且 official_rank=null**
 * —— UI 必须显示「—」，绝不能渲染成 0。
 */
export const CONTEST_MATRIX = {
  contest_id: "01930000-0000-7000-8000-000000000902",
  platform: "LEETCODE",
  problems: [
    { problem_key: "100001", problem_name: "两数之和", ac_count: 2 },
    { problem_key: "100002", problem_name: "最长回文", ac_count: 1 },
  ],
  rows: [
    {
      user_id: "01930000-0000-7000-8000-000000000701",
      username: "s20230001",
      name: "张三",
      class_name: "2202 班",
      ac_count: 2,
      rank: 1,
      official_rank: null,
    },
    {
      user_id: "01930000-0000-7000-8000-000000000702",
      username: "s20230002",
      name: "李四",
      class_name: "2202 班",
      ac_count: 1,
      rank: 2,
      official_rank: null,
    },
  ],
  official_rank_available: false,
  generated_at: "2026-12-08T03:00:00Z",
}

/** 有官方名次的矩阵（对照组：确实有名次时显示数字） */
export const CONTEST_MATRIX_WITH_OFFICIAL = {
  ...CONTEST_MATRIX,
  platform: "CODEFORCES",
  official_rank_available: true,
  rows: [
    { ...CONTEST_MATRIX.rows[0], official_rank: 12 },
    { ...CONTEST_MATRIX.rows[1], official_rank: 88 },
  ],
}

/** 平台赛历页 */
export const contestCalendarPage = () => ({
  items: [
    {
      id: "01930000-0000-7000-8000-000000000911",
      platform: "CODEFORCES",
      external_contest_id: "1901",
      title: "Codeforces Round 1901",
      url: "https://codeforces.com/contest/1901",
      start_at: "2026-12-10T12:00:00Z",
      end_at: "2026-12-10T14:15:00Z",
      duration_seconds: 8100,
      phase: "UPCOMING",
      rule_type: "RATED",
      kind: "CF",
      last_seen_at: "2026-12-08T03:00:00Z",
    },
  ],
  self: "/api/contest-calendar?limit=20",
  first: "/api/contest-calendar?limit=20",
  prev: null,
  next: null,
  last: "/api/contest-calendar?limit=20",
})

/** 同步作业（列表） */
export const SYNC_JOB = {
  id: "01930000-0000-7000-8000-000000001001",
  user_id: "01930000-0000-7000-8000-000000000001",
  platform: "CODEFORCES",
  kind: "MANUAL",
  status: "QUEUED",
  error_code: null,
  error_message: null,
  created_at: "2026-12-08T03:00:00Z",
  started_at: null,
  finished_at: null,
}

export const SYNC_JOB_SUCCEEDED = {
  ...SYNC_JOB,
  status: "SUCCEEDED",
  started_at: "2026-12-08T03:00:05Z",
  finished_at: "2026-12-08T03:00:45Z",
}

export const SYNC_JOB_FAILED = {
  ...SYNC_JOB,
  status: "FAILED",
  error_code: "PLATFORM_ERROR",
  error_message: "平台返回人机验证，已停止自动重试。",
  started_at: "2026-12-08T03:00:05Z",
  finished_at: "2026-12-08T03:00:20Z",
}

export const syncJobsPage = (items: unknown[] = [SYNC_JOB_SUCCEEDED, SYNC_JOB_FAILED]) => ({
  items,
  self: "/api/sync-jobs?limit=20",
  first: "/api/sync-jobs?limit=20",
  prev: null,
  next: null,
  last: "/api/sync-jobs?limit=20",
})

/* ---------------- W4-10：任务（TASK）fixtures ---------------- */

export const TASK_SESSION_USER_ID = "01930000-0000-7000-8000-000000000001"
export const TASK_CREATOR_ID = "01930000-0000-7000-8000-000000000009"
export const TASK_OTHER_MEMBER_ID = "01930000-0000-7000-8000-000000000202"
export const TASK_ITEM_PROBLEM_ID = "01930000-0000-7000-8000-000000001301"
export const TASK_ITEM_COUNT_ID = "01930000-0000-7000-8000-000000001302"
export const TASK_ITEM_MANUAL_ID = "01930000-0000-7000-8000-000000001303"

/** 进行中任务：混合 PROBLEM/COUNT/MANUAL；别人布置给当前用户 */
export const TASK_ACTIVE = {
  id: "01930000-0000-7000-8000-000000001201",
  title: "第 12 周训练任务",
  description: "完成指定题与 10 题计题数；人工题由助教确认。",
  creator_id: TASK_CREATOR_ID,
  creator_role: "ASSISTANT",
  start_at: "2026-12-01T00:00:00Z",
  due_at: "2026-12-15T15:59:59Z",
  status: "ACTIVE",
  created_at: "2026-11-30T02:00:00Z",
  updated_at: "2026-11-30T02:00:00Z",
  archived_at: null,
  targets: [{ type: "USER", target_id: TASK_SESSION_USER_ID, name: "开发用户" }],
  items: [
    {
      id: TASK_ITEM_PROBLEM_ID,
      type: "PROBLEM",
      sort: 0,
      platform: "CODEFORCES",
      problem_key: "1900A",
      problem_name: "测试题 A",
      problem_url: "https://codeforces.com/problemset/problem/1900/A",
      target_count: null,
      manual_title: null,
      manual_desc: null,
    },
    {
      id: TASK_ITEM_COUNT_ID,
      type: "COUNT",
      sort: 1,
      platform: null,
      problem_key: null,
      problem_name: null,
      problem_url: null,
      target_count: 10,
      manual_title: null,
      manual_desc: null,
    },
    {
      id: TASK_ITEM_MANUAL_ID,
      type: "MANUAL",
      sort: 2,
      platform: null,
      problem_key: null,
      problem_name: null,
      problem_url: null,
      target_count: null,
      manual_title: "课堂签到",
      manual_desc: "线下课堂签到，由助教确认。",
    },
  ],
  item_count: 3,
  my_completed: false,
}

/** 已归档任务：统计/进度只读归档快照 */
export const TASK_ARCHIVED = {
  ...TASK_ACTIVE,
  id: "01930000-0000-7000-8000-000000001202",
  title: "已归档的周赛任务",
  status: "ARCHIVED",
  due_at: "2026-12-05T15:59:59Z",
  archived_at: "2026-12-06T02:00:00Z",
  items: [TASK_ACTIVE.items[1]!],
  item_count: 1,
  my_completed: true,
}

/** 任务页 fixture（data_synced_at 是「数据同步至」唯一来源，可 null） */
export const tasksPage = (
  items: Array<Record<string, unknown>> = [TASK_ACTIVE],
  dataSyncedAt: string | null = "2026-12-08T02:00:00Z",
) => ({
  items,
  self: "/api/tasks?limit=20",
  first: "/api/tasks?limit=20",
  prev: null,
  next: null,
  last: "/api/tasks?limit=20",
  data_synced_at: dataSyncedAt,
})

export const TASK_STATISTICS_ACTIVE = {
  task_id: TASK_ACTIVE.id,
  title: TASK_ACTIVE.title,
  status: "ACTIVE",
  start_at: TASK_ACTIVE.start_at,
  due_at: TASK_ACTIVE.due_at,
  total_members: 2,
  done_members: 1,
  completion_rate: 50,
  items: [
    {
      item_id: TASK_ITEM_PROBLEM_ID,
      type: "PROBLEM",
      sort: 0,
      label: "CodeForces 1900A",
      done_count: 2,
    },
    {
      item_id: TASK_ITEM_COUNT_ID,
      type: "COUNT",
      sort: 1,
      label: "窗口内 AC ≥ 10 题",
      done_count: 1,
    },
    { item_id: TASK_ITEM_MANUAL_ID, type: "MANUAL", sort: 2, label: "课堂签到", done_count: 0 },
  ],
  from_snapshot: false,
  generated_at: "2026-12-08T03:00:00Z",
}

export const TASK_STATISTICS_ARCHIVED = {
  ...TASK_STATISTICS_ACTIVE,
  task_id: TASK_ARCHIVED.id,
  title: TASK_ARCHIVED.title,
  status: "ARCHIVED",
  total_members: 1,
  done_members: 1,
  completion_rate: 100,
  items: [
    {
      item_id: TASK_ITEM_COUNT_ID,
      type: "COUNT",
      sort: 1,
      label: "窗口内 AC ≥ 10 题",
      done_count: 1,
    },
  ],
  from_snapshot: true,
  generated_at: TASK_ARCHIVED.archived_at,
}

const progressMember = (
  userId: string,
  username: string,
  name: string,
  done: number,
  total: number,
  percent: number,
  items: Array<{ item_id: string; done: boolean; checked: boolean | null }>,
) => ({
  user_id: userId,
  username,
  name,
  class_name: "2202 班",
  team_name: null,
  done,
  total,
  percent,
  completed: done === total,
  items,
})

export const TASK_PROGRESS_ACTIVE = {
  task_id: TASK_ACTIVE.id,
  status: "ACTIVE",
  totals: { done: 1, total: 2, percent: 50 },
  members: [
    progressMember(TASK_SESSION_USER_ID, "dev_user", "开发用户", 2, 3, 66.7, [
      { item_id: TASK_ITEM_PROBLEM_ID, done: true, checked: null },
      { item_id: TASK_ITEM_COUNT_ID, done: true, checked: null },
      { item_id: TASK_ITEM_MANUAL_ID, done: false, checked: false },
    ]),
    progressMember(TASK_OTHER_MEMBER_ID, "s20230002", "李四", 1, 3, 33.3, [
      { item_id: TASK_ITEM_PROBLEM_ID, done: true, checked: null },
      { item_id: TASK_ITEM_COUNT_ID, done: false, checked: null },
      { item_id: TASK_ITEM_MANUAL_ID, done: false, checked: false },
    ]),
  ],
  from_snapshot: false,
  generated_at: "2026-12-08T03:00:00Z",
}

export const TASK_PROGRESS_ARCHIVED = {
  task_id: TASK_ARCHIVED.id,
  status: "ARCHIVED",
  totals: { done: 1, total: 1, percent: 100 },
  members: [
    progressMember(TASK_SESSION_USER_ID, "dev_user", "开发用户", 1, 1, 100, [
      { item_id: TASK_ITEM_COUNT_ID, done: true, checked: null },
    ]),
  ],
  from_snapshot: true,
  generated_at: TASK_ARCHIVED.archived_at,
}

/** 题目解析 fixture：CF/洛谷识别成功；力扣识别成功但不可指定题；其它 recognized=false */
export const resolveProblemsFixture = (urls: string[]) => ({
  items: urls.map((input) => {
    const lower = input.toLowerCase()
    if (lower.includes("leetcode.cn/problems/")) {
      return {
        input,
        recognized: true,
        platform: "LEETCODE",
        problem_key: "two-sum",
        problem_name: "两数之和",
        url: "https://leetcode.cn/problems/two-sum/",
      }
    }
    if (lower.includes("luogu.com.cn/problem/p1001")) {
      return {
        input,
        recognized: true,
        platform: "LUOGU",
        problem_key: "P1001",
        problem_name: "A+B Problem",
        url: "https://www.luogu.com.cn/problem/P1001",
      }
    }
    if (lower.includes("codeforces.com/problemset/problem/1900/a")) {
      return {
        input,
        recognized: true,
        platform: "CODEFORCES",
        problem_key: "1900A",
        problem_name: "测试题 A",
        url: "https://codeforces.com/problemset/problem/1900/A",
      }
    }
    return {
      input,
      recognized: false,
      platform: null,
      problem_key: null,
      problem_name: null,
      url: null,
    }
  }),
})

/** 团队页 fixture：当前用户是组长（布置对象候选） */
export const TEAMS_PAGE = {
  items: [
    {
      id: "01930000-0000-7000-8000-000000000801",
      name: "队 A",
      intro: "训练队",
      announcement: "",
      leader: { id: TASK_SESSION_USER_ID, name: "开发用户" },
      member_count: 3,
      status: "ACTIVE",
      my_role: "LEADER",
      created_at: "2026-12-01T02:00:00Z",
      updated_at: "2026-12-01T02:00:00Z",
    },
  ],
  self: "/api/teams?limit=100",
  first: "/api/teams?limit=100",
  prev: null,
  next: null,
  last: "/api/teams?limit=100",
}

export const handlers = [
  http.get("/api/auth/session", () =>
    HttpResponse.json(PROBLEM_401, {
      status: 401,
      headers: { "content-type": "application/problem+json", "x-request-id": "trace-401" },
    }),
  ),
  http.post("/api/auth/session", async ({ request }) => {
    const body = (await request.json()) as { username?: string; password?: string }
    if (!body?.username || !body?.password) {
      return HttpResponse.json(
        {
          type: "about:blank",
          title: "Invalid argument",
          status: 400,
          detail: "用户名和密码不能为空。",
          code: "INVALID_ARGUMENT",
          trace_id: "trace-400",
        } satisfies Problem,
        { status: 400, headers: { "content-type": "application/problem+json" } },
      )
    }
    return HttpResponse.json(SESSION_PAYLOAD, {
      status: 200,
      headers: { "x-request-id": "trace-200" },
    })
  }),
  http.delete("/api/auth/session", () => new HttpResponse(null, { status: 204 })),

  // ---- W2-16 / W2-17 端点（默认 happy path；单测用 server.use 覆盖失败路径）----
  http.post("/api/auth/claim-registrations", async ({ request }) => {
    const body = (await request.json()) as Record<string, unknown>
    if (!body?.student_id || String(body.student_id).length !== 10) {
      return problemResponse(400, "INVALID_ARGUMENT", "学号必须为 10 位数字。")
    }
    return HttpResponse.json(CLAIMED_USER, { status: 201 })
  }),
  http.post("/api/auth/teacher-registrations", async ({ request }) => {
    const body = (await request.json()) as Record<string, unknown>
    if (!body?.invite_code) {
      return problemResponse(400, "INVALID_ARGUMENT", "邀请码无效。")
    }
    return HttpResponse.json(TEACHER_USER, { status: 201 })
  }),
  http.patch("/api/auth/password", () => new HttpResponse(null, { status: 204 })),
  http.get("/api/users/:id/team", () => HttpResponse.json(userTeamResponse())),
  http.get("/api/users/:id", ({ params }) => {
    if (params.id === "missing") {
      return problemResponse(404, "NOT_FOUND", "用户不存在。")
    }
    return HttpResponse.json(USER_DETAIL)
  }),
  http.patch("/api/users/:id", () => HttpResponse.json({ ...USER_DETAIL, username: "new_name" })),

  // ---- W2-18 后台端点（默认 happy path；用例用 server.use 覆盖 403/409/校验）----
  http.get("/api/users", () => HttpResponse.json(usersPage(true))),
  http.post(
    "/api/users/:id/password-resets",
    () =>
      // 测试替身，不是真实密码（低熵占位 + 显式放行，避免被密钥扫描误报）
      HttpResponse.json({ temporary_password: "changeme" }, { status: 200 }), // gitleaks:allow
  ),
  http.get("/api/classes", () => HttpResponse.json(classesPage())),
  http.post("/api/classes", () => HttpResponse.json(ADMIN_CLASS, { status: 201 })),
  http.patch("/api/classes/:id", () => HttpResponse.json(ADMIN_CLASS)),
  http.delete("/api/classes/:id", () => {
    // 有成员时 409（《班级与名单》 #2）：默认放成功，用例用 server.use 覆盖
    return new HttpResponse(null, { status: 204 })
  }),
  http.get("/api/classes/:id/members", () => HttpResponse.json(classMembersPage())),
  http.post("/api/class-merges", () =>
    HttpResponse.json({ source_class: ADMIN_CLASS, target_class: ADMIN_CLASS, moved_members: 2 }),
  ),
  http.get("/api/roster-imports", () => HttpResponse.json(rosterImportsPage())),
  http.post("/api/roster-imports", () =>
    HttpResponse.json(ROSTER_IMPORT, {
      status: 201,
      headers: { Location: "/api/roster-imports/" + ROSTER_IMPORT.id },
    }),
  ),
  http.get(
    "/api/roster-templates",
    () =>
      new HttpResponse(new Uint8Array([0x50, 0x4b, 0x03, 0x04]), {
        status: 200,
        headers: {
          "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "content-disposition":
            "attachment; filename=\"roster-admin.xlsx\"; filename*=UTF-8''%E5%90%8D%E5%8D%95.xlsx",
        },
      }),
  ),

  // ---- W3e：OJI 绑定 / 同步状态 / 插件授权 / OJD 统计 ----
  http.get("/api/oj-accounts", () => HttpResponse.json(ojAccountsList())),
  http.post("/api/oj-accounts", async ({ request }) => {
    const body = (await request.json()) as Record<string, unknown>
    if (!body?.username) {
      return problemResponse(400, "INVALID_ARGUMENT", "OJ 用户名不能为空。")
    }
    return HttpResponse.json(OJ_ACCOUNT_CF, { status: 201 })
  }),
  http.patch("/api/oj-accounts/:id", () => HttpResponse.json(OJ_ACCOUNT_CF)),
  http.delete("/api/oj-accounts/:id", () => new HttpResponse(null, { status: 204 })),
  http.get("/api/oj-accounts/:id/sync-state", () => HttpResponse.json(SYNC_STATE_RUNNING)),
  http.get("/api/plugin-authorizations", () => HttpResponse.json(PLUGIN_AUTHORIZATIONS)),
  http.post("/api/plugin-authorizations", () => HttpResponse.json(PLUGIN_GRANT, { status: 201 })),
  http.delete("/api/plugin-authorizations/:id", () => new HttpResponse(null, { status: 204 })),
  http.get("/api/users/:id/statistics", () => HttpResponse.json(USER_STATISTICS)),
  http.get("/api/users/:id/statistics/heatmap", () => HttpResponse.json(HEATMAP)),
  http.get("/api/users/:id/statistics/platforms", () => HttpResponse.json(PLATFORM_STATS)),

  // ---- W3e 第二批：排行榜 / 班级统计 / 比赛 / 赛历 / 同步作业 ----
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

  // ---- W4-10：任务（TASK）----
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

  // ---- W4-11 团队域（列表 / 详情 / 成员 / 申请 / 红点）----
  ...teamHandlers,
]
