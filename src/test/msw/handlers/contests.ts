// 比赛列表、站内榜与平台赛历 fixture。

const CONTEST_ITEMS = [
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
]

export const contestsPage = (items = CONTEST_ITEMS) => ({
  items,
  self: "/api/contests?limit=20",
  first: "/api/contests?limit=20",
  prev: null,
  next: null,
  last: "",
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

const CALENDAR_ITEMS = [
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
]

/** 平台赛历页 */
export const contestCalendarPage = (items = CALENDAR_ITEMS) => ({
  items,
  self: "/api/contest-calendar?limit=20",
  first: "/api/contest-calendar?limit=20",
  prev: null,
  next: null,
  last: "",
})

/** 首页「平台最近比赛」条目 fixture（序号生成日期与链接） */
export const homeContestEntry = (
  index: number,
  title: string,
  overrides: Record<string, unknown> = {},
) => ({
  id: "01930000-0000-7000-8000-000000002" + String(100 + index),
  platform: "CODEFORCES",
  external_contest_id: String(1900 + index),
  title,
  url: "https://codeforces.com/contest/" + String(1900 + index),
  start_at: "2026-12-1" + String(index) + "T12:00:00Z",
  end_at: "2026-12-11T14:15:00Z",
  duration_seconds: 7200,
  phase: "UPCOMING",
  ...overrides,
})
