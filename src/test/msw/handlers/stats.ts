// 平台统计、个人统计与热力图 fixture。
import type { Heatmap, UserStatistics } from "@/features/stats"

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
export const USER_STATISTICS: UserStatistics = {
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

export const userStatistics = (overrides: Partial<UserStatistics> = {}): UserStatistics => ({
  ...USER_STATISTICS,
  ...overrides,
})

/** 热力图 fixture：力扣日 AC 不可得 → day.ac = null */
export const HEATMAP: Heatmap = {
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

export const heatmap = (overrides: Partial<Heatmap> = {}): Heatmap => ({
  ...HEATMAP,
  ...overrides,
})
