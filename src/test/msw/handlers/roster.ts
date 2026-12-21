// 名单导入日志 fixture。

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
