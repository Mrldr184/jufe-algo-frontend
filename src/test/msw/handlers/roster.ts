// 名单导入日志与名单学生 fixture。
import { pageOf, type PageOptions } from "../builders"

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

export const rosterImportsPage = (items: unknown[] = [ROSTER_IMPORT], options: PageOptions = {}) =>
  pageOf(items, "/api/roster-imports?limit=20", options)

export interface RosterStudent {
  student_id: string
  name: string
  college: string
  major: string
  admin_class: { id: string; name: string } | null
  elective_class: { id: string; name: string } | null
  claimed: boolean
  account: { id: string; username: string } | null
  created_at: string
  updated_at: string
}

export const ROSTER_STUDENT: RosterStudent = {
  student_id: "2205910001",
  name: "甲一",
  college: "信息管理学院",
  major: "计算机科学与技术",
  admin_class: { id: "c-admin-2202", name: "2202 班" },
  elective_class: null,
  claimed: false,
  account: null,
  created_at: "2026-12-01T00:00:00Z",
  updated_at: "2026-12-01T00:00:00Z",
}

export const rosterStudent = (overrides: Partial<RosterStudent> = {}): RosterStudent => ({
  ...ROSTER_STUDENT,
  ...overrides,
})

export const rosterStudentsPage = (items: unknown[] = [], options: PageOptions = {}) =>
  pageOf(items, "/api/roster-students?limit=20", options)
