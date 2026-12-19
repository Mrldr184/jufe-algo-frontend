/**
 * 周期报告测试夹具：覆盖设计里的 33 个 section（WEEK 32 / MONTH 33）、4 种 kind、EMPTY、
 * null/0 值、长标签和超过 20 行的成员表。字段形状严格来自 PeriodReport 契约。
 */
import {
  normalizePeriodAnchor,
  stepAnchor,
  type PeriodReport,
  type PeriodReportKind,
  type PeriodReportSection,
  type ReportBar,
  type ReportMetric,
  type ReportSeriesPoint,
  type ReportTableColumn,
  type ReportTableRow,
  type ReportSectionKind,
} from "@/features/admin-ops"

interface SectionDef {
  key: string
  title: string
  kind: ReportSectionKind
  monthOnly?: boolean
}

const SECTION_DEFS: SectionDef[] = [
  { key: "overview", title: "总览", kind: "METRICS" },
  { key: "member_scope", title: "成员范围", kind: "METRICS" },
  { key: "account_roles", title: "账号角色分布", kind: "BARS" },
  { key: "daily_activity", title: "每日活跃趋势", kind: "SERIES" },
  { key: "active_day_distribution", title: "活跃天数分布", kind: "BARS" },
  { key: "submit_hour_distribution", title: "提交时段分布", kind: "BARS" },
  { key: "submit_weekday_distribution", title: "提交星期分布", kind: "BARS", monthOnly: true },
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

export const ALL_SECTION_DEFS: ReadonlyArray<SectionDef> = SECTION_DEFS
const MONTH_ONLY_KEYS = new Set(
  SECTION_DEFS.filter((item) => item.monthOnly).map((item) => item.key),
)

const PAD = (value: number): string => String(value).padStart(2, "0")

const addDays = (date: string, days: number): string => {
  const [year, month, day] = date.split("-").map(Number)
  const result = new Date(Date.UTC(year ?? 0, (month ?? 1) - 1, (day ?? 1) + days))
  return `${result.getUTCFullYear()}-${PAD(result.getUTCMonth() + 1)}-${PAD(result.getUTCDate())}`
}

const monthEnd = (anchor: string): string => {
  const [year, month] = anchor.split("-").map(Number)
  const result = new Date(Date.UTC(year ?? 0, month ?? 1, 0))
  return `${result.getUTCFullYear()}-${PAD(result.getUTCMonth() + 1)}-${PAD(result.getUTCDate())}`
}

const periodBounds = (period: PeriodReportKind, anchorDate: string) => {
  const start = normalizePeriodAnchor(period, anchorDate)
  const everyDay = period === "WEEK" ? addDays(start, 7) : addDays(monthEnd(start), 1)
  const startMs = Date.parse(start + "T00:00:00+08:00")
  const endMs = Date.parse(everyDay + "T00:00:00+08:00")
  return { start, startMs, endMs, end: new Date(endMs).toISOString() }
}

const seriesFor = (period: PeriodReportKind, anchorDate: string): ReportSeriesPoint[] => {
  const bounds = periodBounds(period, anchorDate)
  const count = period === "WEEK" ? 7 : 31
  return Array.from({ length: count }, (_, index) => {
    const date = addDays(bounds.start, index)
    const submits = index === 0 ? 0 : 40 + ((index * 17) % 120)
    return {
      date,
      submits,
      ac_submits: Math.floor(submits * 0.42),
      active_users: submits === 0 ? 0 : Math.min(48, 12 + index * 3),
      solved_pairs: Math.floor(submits * 0.28),
    }
  })
}

const metricsFor = (key: string, title: string, index: number): ReportMetric[] => {
  if (key === "overview") {
    return [
      {
        key: "submits",
        label: "提交次数",
        value: 4321,
        unit: "COUNT",
        previous: 4000,
        delta_absolute: 321,
        delta_percent: 8.0,
      },
      {
        key: "ac_rate",
        label: "AC 率",
        value: 41.3,
        unit: "PERCENT",
        previous: 40.7,
        delta_absolute: 0.6,
        delta_percent: null,
      },
      {
        key: "avg_submits_per_active",
        label: "活跃成员人均提交",
        value: 13.9,
        unit: "DECIMAL",
        previous: 12.9,
        delta_absolute: 1.0,
        delta_percent: 7.8,
      },
      {
        key: "unavailable_metric",
        label: "不可计算指标（示例）",
        value: null,
        unit: "PERCENT",
        previous: null,
        delta_absolute: null,
        delta_percent: null,
      },
      {
        key: "zero_metric",
        label: "零值指标（示例）",
        value: 0,
        unit: "COUNT",
        previous: 0,
        delta_absolute: 0,
        delta_percent: null,
      },
    ]
  }
  return [
    {
      key: `${key}_count`,
      label: `${title}计数`,
      value: index + 1,
      unit: "COUNT",
      previous: index,
      delta_absolute: 1,
      delta_percent: index > 0 ? Math.round((100 / index) * 10) / 10 : null,
    },
    {
      key: `${key}_rate`,
      label: `${title}比例`,
      value: 66.7,
      unit: "PERCENT",
      previous: 60.0,
      delta_absolute: 6.7,
      delta_percent: null,
    },
  ]
}

const barsFor = (key: string, index: number): ReportBar[] => {
  if (key === "achievement_badges") {
    return [
      { key: "first_ac", label: "首次 AC", value: 18, share: 51.4, detail: null },
      { key: "streak", label: "连续打卡", value: 9, share: 25.7, detail: "连续 7 天" },
      {
        key: "__other__",
        label: "其他（含未公开成就）",
        value: 8,
        share: 22.9,
        detail: null,
      },
    ]
  }
  return [
    { key: "a", label: "选项 A", value: 20 + index, share: 62.5, detail: null },
    { key: "b", label: "选项 B", value: 12, share: 37.5, detail: "补充说明" },
  ]
}

const genericColumns: ReportTableColumn[] = [
  { key: "name", label: "项目", align: "LEFT" },
  { key: "count", label: "数量", align: "RIGHT" },
  { key: "rate", label: "比例", align: "RIGHT" },
]

const genericRows: ReportTableRow[] = [
  { cells: ["项目甲", "12", "66.7%"] },
  { cells: ["项目乙（长名称示例）", null, null] },
]

const membersSection = (): ReportTableColumn[] => [
  { key: "rank", label: "名次", align: "RIGHT" },
  { key: "name", label: "成员", align: "LEFT" },
  { key: "admin_class", label: "行政班", align: "LEFT" },
  { key: "submits", label: "本期提交", align: "RIGHT" },
  { key: "ac_submits", label: "AC 次数", align: "RIGHT" },
  { key: "solved_pairs", label: "去重 AC", align: "RIGHT" },
  { key: "active_days", label: "活跃天数", align: "RIGHT" },
  { key: "prev_rank", label: "上期名次", align: "RIGHT" },
  { key: "rank_change", label: "名次变化", align: "RIGHT" },
]

const memberRowsFor = (): ReportTableRow[] =>
  Array.from({ length: 25 }, (_, index) => {
    const rank = index < 23 ? String(index + 1) : null
    return {
      cells: [
        rank,
        `成员 ${String(index + 1).padStart(2, "0")}`,
        index % 4 === 0 ? null : "计算机科学与技术 2401 班",
        String(80 - index),
        String(30 - (index % 15)),
        String(24 - (index % 12)),
        String(7 - (index % 5)),
        index === 0 ? null : String(index + 2),
        index === 0 ? "新上榜" : `+${1 + (index % 3)}`,
      ],
    }
  })

const buildSection = (
  def: SectionDef,
  index: number,
  period: PeriodReportKind,
  anchorDate: string,
): PeriodReportSection => {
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
      note: def.key === "overview" ? null : `${def.title}口径说明`,
      metrics: metricsFor(def.key, def.title, index),
    }
  }
  if (def.kind === "BARS") {
    return {
      ...base,
      status: "OK",
      note:
        def.key === "achievement_badges" ? "仅公开徽章显示名称；未公开成就合并计入其他。" : null,
      bars: barsFor(def.key, index),
    }
  }
  if (def.kind === "SERIES") {
    return {
      ...base,
      status: "OK",
      note: "按 Asia/Shanghai 自然日；最后一天是截至数据截止时刻的不完整日。力扣无提交流水，不参与。",
      series: seriesFor(period, anchorDate),
    }
  }
  if (def.key === "members") {
    return {
      ...base,
      status: "OK",
      note: "名次为报告周期榜；上期=comparison 窗口。",
      columns: membersSection(),
      rows: memberRowsFor(),
    }
  }
  return {
    ...base,
    status: "OK",
    note: `${def.title}口径说明`,
    columns: genericColumns,
    rows: genericRows,
  }
}

export const buildReportSections = (
  period: PeriodReportKind,
  anchorDate: string,
): PeriodReportSection[] =>
  SECTION_DEFS.filter((def) => period === "MONTH" || !MONTH_ONLY_KEYS.has(def.key)).map(
    (def, index) => buildSection(def, index, period, anchorDate),
  )

/** 默认固定当前时刻（上海 2026-12-19 18:05）——与报告 fixtures 的 generated_at 对齐 */
export const FIXTURE_NOW = new Date("2026-12-19T10:05:00Z")

export const buildPeriodReport = (
  period: PeriodReportKind = "WEEK",
  anchor?: string,
): PeriodReport => {
  const anchorDate = normalizePeriodAnchor(period, anchor ?? "2026-12-19")
  const bounds = periodBounds(period, anchorDate)
  const nowMs = FIXTURE_NOW.getTime()
  const isComplete = nowMs >= bounds.endMs
  const windowEndMs = Math.min(nowMs, bounds.endMs)
  const prevStart = stepAnchor(period, anchorDate, -1)
  const prevStartMs = Date.parse(prevStart + "T00:00:00+08:00")
  const elapsed = windowEndMs - bounds.startMs
  const comparisonEndMs = Math.min(prevStartMs + elapsed, bounds.startMs)
  return {
    period,
    anchor_date: anchorDate,
    starts_at: new Date(bounds.startMs).toISOString(),
    ends_at: bounds.end,
    window_end: new Date(windowEndMs).toISOString(),
    is_complete: isComplete,
    generated_at: new Date(nowMs).toISOString(),
    comparison: {
      basis: isComplete ? "PREVIOUS_PERIOD" : "PREVIOUS_SAME_SPAN",
      starts_at: new Date(prevStartMs).toISOString(),
      ends_at: new Date(bounds.startMs).toISOString(),
      window_end: new Date(comparisonEndMs).toISOString(),
    },
    scope: {
      eligible_members: 512,
      active_members: 310,
      excluded_platforms: ["LEETCODE"],
    },
    notes: ["时间窗统计不含力扣（仅生涯汇总）；力扣的观测见 leetcode_snapshots。"],
    sections: buildReportSections(period, anchorDate),
  }
}

export const WEEK_SECTION_COUNT = SECTION_DEFS.filter((def) => !def.monthOnly).length
