// 班级、成员与班级统计 fixture。
import { pageOf, type PageOptions } from "../builders"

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

/** 列表/下拉用的班级行基准：无学院/专业/成员；按场景覆盖 */
export const classRow = (overrides: Partial<typeof ADMIN_CLASS> = {}) => ({
  ...ADMIN_CLASS,
  college: "",
  major: "",
  member_count: 0,
  created_at: "2026-12-01T00:00:00Z",
  updated_at: "2026-12-01T00:00:00Z",
  ...overrides,
})

export const classesPage = (items: unknown[] = [ADMIN_CLASS], options: PageOptions = {}) =>
  pageOf(items, "/api/classes?limit=20", options)

/** 班级下拉（limit=100）分页响应 */
export const classOptionsPage = (items: unknown[] = [ADMIN_CLASS], options: PageOptions = {}) =>
  pageOf(items, "/api/classes?limit=100", options)

/** 在用班级下拉（limit=100&status=ACTIVE）分页响应 */
export const activeClassesPage = (items: unknown[] = [ADMIN_CLASS], options: PageOptions = {}) =>
  pageOf(items, "/api/classes?limit=100&status=ACTIVE", options)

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
  // 班级成员按全量排序分页，能够给出真实末页；单页时即第一页 URL。
  last: "/api/classes/01930000-0000-7000-8000-000000000301/members?limit=50",
})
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

export const classStatistics = (overrides: Partial<typeof CLASS_STATS> = {}) => ({
  ...CLASS_STATS,
  ...overrides,
})
