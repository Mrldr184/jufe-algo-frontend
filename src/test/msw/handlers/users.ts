// 用户与认证响应 fixture。
import type { UserDetail } from "@/features/users"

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

/** 带学号的学生会话用户摘要 */
export const STUDENT_USER = {
  id: "01930000-0000-7000-8000-000000000001",
  username: "s20230001",
  name: "张三",
  role: "STUDENT",
  student_id: "2202506853",
  avatar_url: "",
}

/** GET /api/users/{id} 的详情（含 ORG 学籍投影） */
export const USER_DETAIL: UserDetail = {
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

export const userDetail = (overrides: Partial<UserDetail> = {}): UserDetail => ({
  ...USER_DETAIL,
  ...overrides,
})

/** GET /api/users/{id}/team 的所属团队 fixture */
export const USER_TEAM = {
  id: "01930000-0000-7000-8000-000000000801",
  name: "算法一队",
  role: "LEADER",
  joined_at: "2026-09-01T02:00:00Z",
}

export const userTeamResponse = () => ({ team: USER_TEAM })

/** 后台用户列表 fixture（学号/邮箱不在后台 UI 展示） */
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
  last: "",
})
