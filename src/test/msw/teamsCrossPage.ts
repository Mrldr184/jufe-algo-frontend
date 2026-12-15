/**
 * 团队列表跨页用例的数据源：按创建时间倒序返回页，my_role 只打在查看者所在的一行，
 * 与真实 GET /api/teams 的可见语义一致；limit=100 的扫描能读到全局成员身份。
 */
import { http, HttpResponse } from "msw"
import type { components } from "@/api/gen/types"
import { server } from "./server"

type Team = components["schemas"]["Team"]
type TeamApplication = components["schemas"]["TeamApplication"]
type TeamsPage = components["schemas"]["TeamsPage"]
type TeamApplicationsPage = components["schemas"]["TeamApplicationsPage"]

export type ViewerRole = "LEADER" | "MEMBER"

export const VIEWER_ID = "01930000-0000-7000-8000-000000000001"
export const MY_TEAM_NAME = "星火小组"
export const CROSS_PAGE_TEAM_COUNT = 25
const MY_TEAM_INDEX = CROSS_PAGE_TEAM_COUNT - 1

const teamIdOf = (index: number): string =>
  "01930000-0000-7000-8000-" + String(index + 1001).padStart(12, "0")

const createdAtOf = (index: number): string =>
  new Date(Date.UTC(2026, 11, 14) - index * 86_400_000).toISOString().replace(".000Z", "Z")

export const MY_TEAM_ID = teamIdOf(MY_TEAM_INDEX)

/** 25 支 ACTIVE 团队：我的团队创建最早，按时间倒序自然落在第 2 页 */
export const CROSS_PAGE_TEAMS: Team[] = Array.from(
  { length: CROSS_PAGE_TEAM_COUNT },
  (_, index) => ({
    id: teamIdOf(index),
    name: index === MY_TEAM_INDEX ? MY_TEAM_NAME : "训练队 " + String(index + 1).padStart(2, "0"),
    intro: "",
    announcement: "",
    leader: {
      id: "01930000-0000-7000-8000-" + String(2001 + index).padStart(12, "0"),
      name: "队长" + String(index + 1),
    },
    member_count: 3,
    status: "ACTIVE",
    my_role: null,
    created_at: createdAtOf(index),
  }),
)

export const teamNamed = (name: string): Team => {
  const team = CROSS_PAGE_TEAMS.find((candidate) => candidate.name === name)
  if (!team) throw new Error("测试夹具缺少团队：" + name)
  return team
}

export const myTeamApplication = (
  team: Team,
  overrides: Partial<TeamApplication> = {},
): TeamApplication => ({
  id: "01930000-0000-7000-8000-000000000951",
  team_id: team.id,
  team_name: team.name,
  user: { id: VIEWER_ID, username: "s20230001", name: "张三" },
  status: "PENDING",
  reason: null,
  reviewer_id: null,
  reviewed_at: null,
  viewed_by_applicant: false,
  created_at: "2026-12-08T03:00:00Z",
  ...overrides,
})

export const applicationsPageOf = (items: TeamApplication[]): TeamApplicationsPage => ({
  items,
  self: "/api/team-applications?scope=MINE&limit=100",
  first: "/api/team-applications?scope=MINE&limit=100",
  prev: null,
  next: null,
  last: "/api/team-applications?scope=MINE&limit=100",
})

export interface TeamListRequest {
  limit: number
  keyword: string
  cursor: string | null
}

export interface TeamsCrossPageOptions {
  /** 查看者所在团队：列表只在该队出现的行打 my_role；不传表示未加入任何团队 */
  viewer?: { id: string; role: ViewerRole } | null
  /** MINE 申请，缺省为空 */
  applications?: TeamApplication[]
}

const pageLink = (limit: number, keyword: string, offset: number): string => {
  const params = new URLSearchParams()
  params.set("limit", String(limit))
  if (keyword) params.set("keyword", keyword)
  if (offset > 0) params.set("cursor", "offset-" + offset)
  return "/api/teams?" + params.toString()
}

export const installTeamsCrossPageServer = (options: TeamsCrossPageOptions = {}) => {
  const requests: TeamListRequest[] = []
  const viewer = options.viewer ?? null

  server.use(
    http.get("/api/teams", ({ request }) => {
      const url = new URL(request.url)
      const limit = Math.min(100, Math.max(1, Number(url.searchParams.get("limit") ?? "20") || 20))
      const keyword = (url.searchParams.get("keyword") ?? "").trim()
      const cursor = url.searchParams.get("cursor")
      const offset = cursor?.startsWith("offset-")
        ? Math.max(0, Number(cursor.slice("offset-".length)) || 0)
        : 0
      requests.push({ limit, keyword, cursor })
      const needle = keyword.toLowerCase()
      const matching = needle
        ? CROSS_PAGE_TEAMS.filter((team) => team.name.toLowerCase().includes(needle))
        : CROSS_PAGE_TEAMS
      const items = matching
        .slice(offset, offset + limit)
        .map((team) =>
          viewer && team.id === viewer.id
            ? { ...team, my_role: viewer.role }
            : { ...team, my_role: null },
        )
      const nextOffset = offset + limit
      const next = nextOffset < matching.length ? pageLink(limit, keyword, nextOffset) : null
      const self = pageLink(limit, keyword, offset)
      const page: TeamsPage = {
        items,
        self,
        first: pageLink(limit, keyword, 0),
        prev: null,
        next,
        last: next ?? self,
      }
      return HttpResponse.json(page)
    }),
    http.get("/api/team-applications", () =>
      HttpResponse.json(applicationsPageOf(options.applications ?? [])),
    ),
    http.get("/api/team-badge-counts", () =>
      HttpResponse.json({ pending_applications: 0, application_updates: 0 }),
    ),
  )

  return { requests }
}
