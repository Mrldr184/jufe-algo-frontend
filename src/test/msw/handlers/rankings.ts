// 排行榜 fixture。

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
  // 排行榜知道快照总数，末页始终是真实 URL；单页时就是第一页。
  last: withNext ? "/api/rankings?limit=20&cursor=rank-page2" : "/api/rankings?limit=20",
})
