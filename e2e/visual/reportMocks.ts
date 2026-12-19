/**
 * 周期报告视觉回归 fixture（固定 2026-12-09 上海，月报 33 个 section）。
 * 覆盖 4 种 kind、EMPTY、null/0、长标签、31 天序列与 30 行成员长表。
 */
interface VisualReportSection {
  key: string
  title: string
  kind: "METRICS" | "BARS" | "SERIES" | "TABLE"
  status: "OK" | "EMPTY"
  note: string | null
  metrics?: Array<{
    key: string
    label: string
    value: number | null
    unit: "COUNT" | "PERCENT" | "DECIMAL"
    previous: number | null
    delta_absolute: number | null
    delta_percent: number | null
  }>
  bars?: Array<{
    key: string
    label: string
    value: number
    share: number | null
    detail: string | null
  }>
  series?: Array<{
    date: string
    submits: number
    ac_submits: number
    active_users: number
    solved_pairs: number
  }>
  columns?: Array<{ key: string; label: string; align: "LEFT" | "RIGHT" }>
  rows?: Array<{ cells: Array<string | null> }>
}

const SECTION_DEFS: Array<{ key: string; title: string; kind: VisualReportSection["kind"] }> = [
  { key: "overview", title: "总览", kind: "METRICS" },
  { key: "member_scope", title: "成员范围", kind: "METRICS" },
  { key: "account_roles", title: "账号角色分布", kind: "BARS" },
  { key: "daily_activity", title: "每日活跃趋势", kind: "SERIES" },
  { key: "active_day_distribution", title: "活跃天数分布", kind: "BARS" },
  { key: "submit_hour_distribution", title: "提交时段分布", kind: "BARS" },
  { key: "submit_weekday_distribution", title: "提交星期分布", kind: "BARS" },
  { key: "verdict_distribution", title: "提交结果分布", kind: "BARS" },
  { key: "language_distribution", title: "编程语言分布", kind: "BARS" },
  { key: "platform_activity", title: "分平台表现", kind: "TABLE" },
  { key: "leetcode_snapshots", title: "力扣快照观测", kind: "METRICS" },
  { key: "hot_problems", title: "热门题目 Top 10", kind: "TABLE" },
  { key: "members", title: "成员一览", kind: "TABLE" },
  { key: "ranking_movement", title: "名次变化 Top 10", kind: "TABLE" },
  { key: "inactive_members", title: "零活跃成员", kind: "TABLE" },
  { key: "classes", title: "班级表现", kind: "TABLE" },
  { key: "teams", title: "团队表现", kind: "TABLE" },
  { key: "team_activity", title: "团队动态", kind: "METRICS" },
  { key: "task_overview", title: "任务概览", kind: "METRICS" },
  { key: "tasks_due", title: "本期到期任务", kind: "TABLE" },
  { key: "contests", title: "本期比赛", kind: "TABLE" },
  { key: "achievements", title: "成就概览", kind: "METRICS" },
  { key: "achievement_badges", title: "本期新解锁徽章", kind: "BARS" },
  { key: "content_culture", title: "内容与文化概览", kind: "METRICS" },
  { key: "culture_categories", title: "本期发布文章分类", kind: "BARS" },
  { key: "culture_top_articles", title: "本期热门文章 Top 5", kind: "TABLE" },
  { key: "honors", title: "本期新增荣誉", kind: "TABLE" },
  { key: "organization", title: "组织与名单概况", kind: "METRICS" },
  { key: "oj_bindings", title: "平台绑定覆盖", kind: "TABLE" },
  { key: "sync_activity", title: "同步作业", kind: "METRICS" },
  { key: "export_activity", title: "导出作业", kind: "METRICS" },
  { key: "ops_actions", title: "操作日志分布", kind: "BARS" },
  { key: "source_health", title: "上游数据源新鲜度", kind: "TABLE" },
]

const pad = (value: number): string => String(value).padStart(2, "0")

const SERIES_31 = Array.from({ length: 31 }, (_, index) => {
  const submits = 120 + ((index * 37) % 210)
  return {
    date: "2026-12-" + pad(index + 1),
    submits: index === 30 ? 0 : submits,
    ac_submits: Math.floor(submits * 0.42),
    active_users: Math.min(48, 18 + index + (index % 4)),
    solved_pairs: Math.floor(submits * 0.28),
  }
})

const MEMBER_COLUMNS = [
  { key: "rank", label: "名次", align: "RIGHT" as const },
  { key: "name", label: "成员", align: "LEFT" as const },
  { key: "admin_class", label: "行政班", align: "LEFT" as const },
  { key: "submits", label: "本期提交", align: "RIGHT" as const },
  { key: "ac_submits", label: "AC 次数", align: "RIGHT" as const },
  { key: "solved_pairs", label: "去重 AC", align: "RIGHT" as const },
  { key: "active_days", label: "活跃天数", align: "RIGHT" as const },
  { key: "prev_rank", label: "上期名次", align: "RIGHT" as const },
  { key: "rank_change", label: "名次变化", align: "RIGHT" as const },
]

const MEMBER_ROWS = Array.from({ length: 30 }, (_, index) => ({
  cells: [
    index < 27 ? String(index + 1) : null,
    "成员 " + pad(index + 1),
    index % 4 === 0 ? null : "计算机科学与技术 2401 班（算法方向示范班）",
    String(96 - index),
    String(41 - (index % 18)),
    String(30 - (index % 15)),
    String(7 - (index % 5)),
    index === 0 ? null : String(index + 2),
    index === 0 ? "新上榜" : "+" + String(1 + (index % 3)),
  ],
}))

const GENERIC_COLUMNS = [
  { key: "name", label: "项目", align: "LEFT" as const },
  { key: "count", label: "数量", align: "RIGHT" as const },
  { key: "rate", label: "比例", align: "RIGHT" as const },
]
const GENERIC_ROWS = [
  { cells: ["项目甲", "12", "66.7%"] },
  { cells: ["项目乙（一个比较长的项目名称示例）", null, null] },
]

const metricsOf = (key: string, title: string, index: number) => {
  if (key === "overview") {
    return [
      {
        key: "submits",
        label: "提交次数",
        value: 4321,
        unit: "COUNT" as const,
        previous: 4000,
        delta_absolute: 321,
        delta_percent: 8.0,
      },
      {
        key: "ac_rate",
        label: "AC 率",
        value: 41.3,
        unit: "PERCENT" as const,
        previous: 40.7,
        delta_absolute: 0.6,
        delta_percent: null,
      },
      {
        key: "avg_submits_per_active",
        label: "活跃成员人均提交",
        value: 13.9,
        unit: "DECIMAL" as const,
        previous: 12.9,
        delta_absolute: 1.0,
        delta_percent: 7.8,
      },
      {
        key: "unavailable",
        label: "分母为 0 的不可计算指标（示例）",
        value: null,
        unit: "PERCENT" as const,
        previous: null,
        delta_absolute: null,
        delta_percent: null,
      },
      {
        key: "new_members",
        label: "新增成员",
        value: 0,
        unit: "COUNT" as const,
        previous: 0,
        delta_absolute: 0,
        delta_percent: null,
      },
    ]
  }
  return [
    {
      key: key + "_count",
      label: title + "计数",
      value: index + 1,
      unit: "COUNT" as const,
      previous: index,
      delta_absolute: 1,
      delta_percent: index > 0 ? 12.5 : null,
    },
    {
      key: key + "_rate",
      label: title + "比例",
      value: 66.7,
      unit: "PERCENT" as const,
      previous: 60.0,
      delta_absolute: 6.7,
      delta_percent: null,
    },
  ]
}

const barsOf = (key: string) => {
  if (key === "achievement_badges") {
    return [
      { key: "first_ac", label: "首次 AC", value: 18, share: 51.4, detail: null },
      { key: "streak", label: "连续打卡", value: 9, share: 25.7, detail: "连续 7 天" },
      { key: "__other__", label: "其他（含未公开成就）", value: 8, share: 22.9, detail: null },
    ]
  }
  if (key === "verdict_distribution") {
    return [
      { key: "AC", label: "AC", value: 1785, share: 41.3, detail: null },
      { key: "WRONG_ANSWER", label: "答案错误 (WA)", value: 1200, share: 27.8, detail: null },
      { key: "TIME_LIMIT_EXCEEDED", label: "超时 (TLE)", value: 640, share: 14.8, detail: null },
      { key: "RUNTIME_ERROR", label: "运行错误 (RE)", value: 320, share: 7.4, detail: null },
      {
        key: "OTHER",
        label: "其他判定结果（未判定 / 格式错误 / 输出超限）",
        value: 376,
        share: 8.7,
        detail: null,
      },
    ]
  }
  return [
    { key: "a", label: "选项 A", value: 24, share: 62.5, detail: null },
    { key: "b", label: "选项 B", value: 14, share: 37.5, detail: "补充说明" },
  ]
}

const sections: VisualReportSection[] = SECTION_DEFS.map((def, index) => {
  const base = { key: def.key, title: def.title, kind: def.kind }
  if (def.key === "ranking_movement") {
    return {
      ...base,
      status: "EMPTY",
      note: "本期名次较上期没有上升或新上榜成员",
    }
  }
  if (def.kind === "METRICS") {
    return {
      ...base,
      status: "OK",
      note: def.key === "overview" ? null : def.title + "口径说明",
      metrics: metricsOf(def.key, def.title, index),
    }
  }
  if (def.kind === "BARS") {
    return {
      ...base,
      status: "OK",
      note:
        def.key === "achievement_badges" ? "仅公开徽章显示名称；未公开成就合并计入其他。" : null,
      bars: barsOf(def.key),
    }
  }
  if (def.kind === "SERIES") {
    return {
      ...base,
      status: "OK",
      note: "按 Asia/Shanghai 自然日；最后一天是截至数据截止时刻的不完整日。力扣无提交流水，不参与。",
      series: SERIES_31,
    }
  }
  if (def.key === "members") {
    return {
      ...base,
      status: "OK",
      note: "名次为报告周期榜；上期=comparison 窗口。",
      columns: MEMBER_COLUMNS,
      rows: MEMBER_ROWS,
    }
  }
  return {
    ...base,
    status: "OK",
    note: def.title + "口径说明",
    columns: GENERIC_COLUMNS,
    rows: GENERIC_ROWS,
  }
})

export const PERIOD_REPORT_VISUAL = {
  period: "MONTH",
  anchor_date: "2026-12-01",
  starts_at: "2026-11-30T16:00:00Z",
  ends_at: "2026-12-31T16:00:00Z",
  window_end: "2026-12-09T02:00:00Z",
  is_complete: false,
  generated_at: "2026-12-09T02:00:00Z",
  comparison: {
    basis: "PREVIOUS_SAME_SPAN",
    starts_at: "2026-10-31T16:00:00Z",
    ends_at: "2026-11-30T16:00:00Z",
    window_end: "2026-11-09T02:00:00Z",
  },
  scope: { eligible_members: 512, active_members: 310, excluded_platforms: ["LEETCODE"] },
  notes: ["时间窗统计不含力扣（仅生涯汇总）；力扣的观测见 leetcode_snapshots。"],
  sections,
}
