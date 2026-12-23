/**
 * W4-11 团队域 MSW handlers（契约：components/team.yaml + private.yaml）。
 *
 * 单测按域取用：server.use(...teamHandlers)；失败路径再用 server.use 覆盖。
 * 默认 happy path：列表（按 status/keyword 过滤）、详情、成员、统计、申请、审批、红点。
 * 注意：本文件不 import ./handlers（避免与注册处形成循环依赖），problem 构造器本地实现。
 */
import { http, HttpResponse } from "msw"
import type { components } from "@/api/gen/types"

type Team = components["schemas"]["Team"]
type TeamMember = components["schemas"]["TeamMember"]
type TeamMemberList = components["schemas"]["TeamMemberList"]
type TeamApplication = components["schemas"]["TeamApplication"]
type TeamApplicationStatus = components["schemas"]["TeamApplicationStatus"]
type TeamStatistics = components["schemas"]["TeamStatistics"]
type TeamBadgeCounts = components["schemas"]["TeamBadgeCounts"]
type TeamsPage = components["schemas"]["TeamsPage"]
type TeamApplicationsPage = components["schemas"]["TeamApplicationsPage"]

export const TEAM_ID_A = "01930000-0000-7000-8000-000000000801"
export const TEAM_ID_B = "01930000-0000-7000-8000-000000000802"
export const TEAM_ID_FULL = "01930000-0000-7000-8000-000000000803"
export const TEAM_ID_DISBANDED = "01930000-0000-7000-8000-000000000804"
export const TEAM_LEADER_ID = "01930000-0000-7000-8000-000000000701"

/** problem+json（本地构造，避免 import ./handlers 造成循环依赖） */
const problem = (status: number, code: string, detail: string) =>
  HttpResponse.json(
    {
      type: "about:blank",
      title: code,
      status,
      detail,
      code,
      trace_id: "trace-team-" + status,
    },
    {
      status,
      headers: { "content-type": "application/problem+json", "x-request-id": "trace-team" },
    },
  )

export const TEAM_A: Team = {
  id: TEAM_ID_A,
  name: "算法一队",
  intro: "每周 Codeforces + 洛谷训练",
  announcement: "周三晚 8 点组队 VP。",
  leader: { id: TEAM_LEADER_ID, name: "张三" },
  member_count: 3,
  status: "ACTIVE",
  my_role: null,
  created_at: "2026-12-01T02:00:00Z",
  updated_at: "2026-12-08T02:00:00Z",
}

export const TEAM_B: Team = {
  id: TEAM_ID_B,
  name: "算法二队",
  intro: "面向新手的每日一题",
  announcement: "",
  leader: { id: "01930000-0000-7000-8000-000000000702", name: "李四" },
  member_count: 2,
  status: "ACTIVE",
  my_role: null,
  created_at: "2026-12-02T02:00:00Z",
}

export const TEAM_FULL: Team = {
  id: TEAM_ID_FULL,
  name: "满员队",
  intro: "",
  announcement: "",
  leader: { id: "01930000-0000-7000-8000-000000000703", name: "王五" },
  member_count: 10,
  status: "ACTIVE",
  my_role: null,
  created_at: "2026-12-03T02:00:00Z",
}

export const TEAM_DISBANDED: Team = {
  id: TEAM_ID_DISBANDED,
  name: "已解散队",
  intro: "",
  announcement: "",
  leader: { id: "01930000-0000-7000-8000-000000000704", name: "赵六" },
  member_count: 0,
  status: "DISBANDED",
  my_role: null,
  created_at: "2026-11-01T02:00:00Z",
}

/** 按当前登录用户的队内角色覆盖（详情页权限分支用例共用） */
export const teamWithRole = (team: Team, role: Team["my_role"]): Team => ({
  ...team,
  my_role: role,
})

export const TEAM_MEMBER_LEADER: TeamMember = {
  user_id: TEAM_LEADER_ID,
  username: "s20230001",
  name: "张三",
  role: "LEADER",
  joined_at: "2026-12-01T02:00:00Z",
}

export const TEAM_MEMBER_LISI: TeamMember = {
  user_id: "01930000-0000-7000-8000-000000000705",
  username: "s20230002",
  name: "李四",
  role: "MEMBER",
  joined_at: "2026-12-02T02:00:00Z",
}

export const TEAM_MEMBER_WANGWU: TeamMember = {
  user_id: "01930000-0000-7000-8000-000000000706",
  username: "s20230003",
  name: "王五",
  role: "MEMBER",
  joined_at: "2026-12-03T02:00:00Z",
}

export const TEAM_MEMBERS: TeamMember[] = [TEAM_MEMBER_LEADER, TEAM_MEMBER_LISI, TEAM_MEMBER_WANGWU]

export const teamMemberList = (items: TeamMember[] = TEAM_MEMBERS): TeamMemberList => ({ items })

export const TEAM_STATISTICS: TeamStatistics = {
  team_id: TEAM_ID_A,
  team_name: TEAM_A.name,
  members: 3,
  total_ac: 1234,
  week_ac: 56,
  avg_ac: 411.3,
  active_members: 2,
}

export const TEAM_BADGE_COUNTS: TeamBadgeCounts = {
  pending_applications: 2,
  application_updates: 1,
}

export const APPLICATION_PENDING: TeamApplication = {
  id: "01930000-0000-7000-8000-000000000901",
  team_id: TEAM_ID_A,
  team_name: TEAM_A.name,
  user: {
    id: "01930000-0000-7000-8000-000000000707",
    username: "s20230006",
    name: "孙七",
  },
  status: "PENDING",
  reason: "想一起练 Codeforces",
  reviewer_id: null,
  reviewed_at: null,
  viewed_by_applicant: false,
  created_at: "2026-12-08T03:00:00Z",
}

export const APPLICATION_MINE_PENDING: TeamApplication = {
  id: "01930000-0000-7000-8000-000000000902",
  team_id: TEAM_ID_A,
  team_name: TEAM_A.name,
  user: { id: "01930000-0000-7000-8000-000000000701", username: "s20230001", name: "张三" },
  status: "PENDING",
  reason: "希望加入一起训练",
  reviewer_id: null,
  reviewed_at: null,
  viewed_by_applicant: false,
  created_at: "2026-12-07T03:00:00Z",
}

export const APPLICATION_MINE_APPROVED: TeamApplication = {
  id: "01930000-0000-7000-8000-000000000903",
  team_id: TEAM_ID_B,
  team_name: TEAM_B.name,
  user: { id: "01930000-0000-7000-8000-000000000701", username: "s20230001", name: "张三" },
  status: "APPROVED",
  reason: "想加入二队",
  reviewer_id: TEAM_LEADER_ID,
  reviewed_at: "2026-12-06T03:00:00Z",
  viewed_by_applicant: false,
  created_at: "2026-12-05T03:00:00Z",
}

export const APPLICATION_MINE_REJECTED: TeamApplication = {
  id: "01930000-0000-7000-8000-000000000904",
  team_id: TEAM_ID_FULL,
  team_name: TEAM_FULL.name,
  user: { id: "01930000-0000-7000-8000-000000000701", username: "s20230001", name: "张三" },
  status: "REJECTED",
  reason: "满员了",
  reviewer_id: TEAM_FULL.leader.id,
  reviewed_at: "2026-12-04T03:00:00Z",
  viewed_by_applicant: true,
  created_at: "2026-12-03T03:00:00Z",
}

export const MINE_APPLICATIONS: TeamApplication[] = [
  APPLICATION_MINE_PENDING,
  APPLICATION_MINE_APPROVED,
  APPLICATION_MINE_REJECTED,
]

export const REVIEW_APPLICATIONS: TeamApplication[] = [APPLICATION_PENDING]

export const teamsPage = (
  items: Team[] = [TEAM_A, TEAM_B, TEAM_FULL],
  withNext = false,
): TeamsPage => ({
  items,
  self: "/api/teams?limit=20",
  first: "/api/teams?limit=20",
  prev: null,
  next: withNext ? "/api/teams?limit=20&cursor=team-page2" : null,
  last: "",
})

export const teamApplicationsPage = (
  items: TeamApplication[] = MINE_APPLICATIONS,
  withNext = false,
): TeamApplicationsPage => ({
  items,
  self: "/api/team-applications?limit=20",
  first: "/api/team-applications?limit=20",
  prev: null,
  next: withNext ? "/api/team-applications?limit=20&cursor=app-page2" : null,
  last: "",
})

const allTeams = (): Team[] => [TEAM_A, TEAM_B, TEAM_FULL, TEAM_DISBANDED]

const findTeam = (id: string): Team | null => allTeams().find((team) => team.id === id) ?? null

const findMember = (id: string): TeamMember | undefined =>
  TEAM_MEMBERS.find((member) => member.user_id === id)

export const teamHandlers = [
  http.get("/api/teams", ({ request }) => {
    const url = new URL(request.url)
    const status = url.searchParams.get("status") ?? "ACTIVE"
    const keyword = (url.searchParams.get("keyword") ?? "").trim().toLowerCase()
    let items = allTeams().filter((team) => team.status === status)
    if (keyword) items = items.filter((team) => team.name.toLowerCase().includes(keyword))
    return HttpResponse.json(teamsPage(items))
  }),

  http.get("/api/teams/:id/statistics", () => HttpResponse.json(TEAM_STATISTICS)),

  http.get("/api/teams/:id", ({ params }) => {
    const team = findTeam(String(params.id))
    if (!team) return problem(404, "NOT_FOUND", "团队不存在。")
    return HttpResponse.json(team)
  }),

  http.post("/api/teams", async ({ request }) => {
    const body = (await request.json()) as { name?: string; intro?: string }
    if (!body?.name) return problem(400, "INVALID_ARGUMENT", "队名不能为空。")
    return HttpResponse.json(
      {
        ...TEAM_A,
        id: "01930000-0000-7000-8000-000000000899",
        name: body.name,
        intro: body.intro ?? "",
        leader: { id: "01930000-0000-7000-8000-000000000701", name: "我" },
        member_count: 1,
        my_role: "LEADER",
      },
      { status: 201 },
    )
  }),

  http.patch("/api/teams/:id", async ({ params, request }) => {
    const team = findTeam(String(params.id))
    if (!team) return problem(404, "NOT_FOUND", "团队不存在。")
    const body = (await request.json()) as Partial<Pick<Team, "name" | "intro" | "announcement">>
    return HttpResponse.json({ ...team, ...body })
  }),

  http.post("/api/teams/:id/disband", async ({ params, request }) => {
    const team = findTeam(String(params.id))
    if (!team) return problem(404, "NOT_FOUND", "团队不存在。")
    const body = (await request.json()) as { confirm_name?: string }
    if ((body.confirm_name ?? "").trim() !== team.name) {
      return problem(422, "UNPROCESSABLE", "队名不一致。")
    }
    return HttpResponse.json({ ...team, status: "DISBANDED", member_count: 0 })
  }),

  http.get("/api/teams/:id/members", () => HttpResponse.json(teamMemberList())),

  http.delete("/api/teams/:id/members/:userId", ({ params }) => {
    if (String(params.userId) === TEAM_LEADER_ID) {
      return problem(409, "FAILED_PRECONDITION", "不能移出组长，请先转让或解散。")
    }
    return new HttpResponse(null, { status: 204 })
  }),

  http.post("/api/teams/:id/leave", () => new HttpResponse(null, { status: 204 })),

  http.post("/api/team-ownership-transfers", async ({ request }) => {
    const body = (await request.json()) as { team_id?: string; to_user_id?: string }
    const team = findTeam(String(body.team_id ?? ""))
    if (!team) return problem(404, "NOT_FOUND", "团队不存在。")
    const member = findMember(String(body.to_user_id ?? ""))
    if (!member) return problem(422, "UNPROCESSABLE", "只能把队长转让给本队成员。")
    return HttpResponse.json({
      ...team,
      leader: { id: member.user_id, name: member.name },
      my_role: team.my_role === "LEADER" ? "MEMBER" : team.my_role,
    })
  }),

  http.get("/api/team-applications", ({ request }) => {
    const url = new URL(request.url)
    const scope = url.searchParams.get("scope") ?? "MINE"
    const status = url.searchParams.get("status") as TeamApplicationStatus | null
    let items = scope === "REVIEW" ? [...REVIEW_APPLICATIONS] : [...MINE_APPLICATIONS]
    if (status) items = items.filter((application) => application.status === status)
    return HttpResponse.json(teamApplicationsPage(items))
  }),

  http.post("/api/team-applications", async ({ request }) => {
    const body = (await request.json()) as { team_id?: string; reason?: string }
    const team = findTeam(String(body.team_id ?? ""))
    if (!team) return problem(404, "NOT_FOUND", "团队不存在。")
    return HttpResponse.json(
      {
        ...APPLICATION_MINE_PENDING,
        team_id: team.id,
        team_name: team.name,
        reason: body.reason ?? null,
      },
      { status: 201 },
    )
  }),

  http.delete("/api/team-applications/:id", () => new HttpResponse(null, { status: 204 })),

  http.patch("/api/team-applications/:id", async ({ params, request }) => {
    const body = (await request.json()) as { decision?: string; reason?: string }
    const base =
      [...MINE_APPLICATIONS, ...REVIEW_APPLICATIONS].find(
        (application) => application.id === String(params.id),
      ) ?? APPLICATION_PENDING
    return HttpResponse.json({
      ...base,
      status: body.decision === "REJECT" ? "REJECTED" : "APPROVED",
      reviewed_at: "2026-12-08T04:00:00Z",
      reviewer_id: TEAM_LEADER_ID,
    })
  }),

  http.post("/api/team-applications/:id/viewed", ({ params }) => {
    const base =
      [...MINE_APPLICATIONS, ...REVIEW_APPLICATIONS].find(
        (application) => application.id === String(params.id),
      ) ?? APPLICATION_MINE_APPROVED
    return HttpResponse.json({ ...base, viewed_by_applicant: true })
  }),

  http.get("/api/team-badge-counts", () => HttpResponse.json(TEAM_BADGE_COUNTS)),
]
