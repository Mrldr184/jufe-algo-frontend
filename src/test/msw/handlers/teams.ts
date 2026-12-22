import { TASK_SESSION_USER_ID } from "./tasks"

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
