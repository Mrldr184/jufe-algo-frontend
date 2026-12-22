/**
 * 周期报告测试夹具：覆盖当前 34 个 section（WEEK 33 / MONTH 34）、4 种 kind、EMPTY、
 * null/0 值与长标签。字段形状严格来自 PeriodReport 契约；members 只列上榜前 10（保留姓名），
 * inactive_members 只列前 10 零活跃成员（学号/行政班/最近一次提交，学号可空、不出现姓名）。
 * comment 逐字取自 2026-12-20 文案矩阵（§3 判例 / §1.5 全空库），前端不改写。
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
  { key: "admin_classes", title: "行政班表现", kind: "TABLE" },
  { key: "elective_classes", title: "选课班表现", kind: "TABLE" },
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

/** §3 判例：非空段点评（逐字取自文案矩阵，34 段互不相同；周报取其中 33 段）。 */
const SECTION_COMMENTS: Record<string, string> = {
  overview: "本期提交 110 次，与上期大致相当，热度保持平稳。",
  member_scope: "20 位可统计成员里，13 位已提交，7 位暂未现身。",
  account_roles: "学生最多，有 40 个，占了 40.0%，其他角色也各有位置。",
  daily_activity: "本期有 4 天留下提交，12-14 最热闹，有 10 次。",
  active_day_distribution: "2–3 天的人最多，有 8 人，其余 4 人在 0 天。",
  submit_hour_distribution: "18–23 时的提交最多，80 次、占 80.0%，晚间是冲刺主场。",
  submit_weekday_distribution: "周五提交最多，40 次、占 40.0%，工作日里这天最热。",
  verdict_distribution: "超时最多，有 5 次、占 50.0%，这类小状况最常来串门。",
  language_distribution: "Python最受欢迎，30 次提交、占 60.0%，人气很旺。",
  platform_activity: "Codeforces领跑，10 个去重 AC 题次，占 62.5%。",
  leetcode_snapshots: "力扣已解决数比基线多了 9 道，3 位同学迎来新进展。",
  hot_problems: "榜首题有 9 人 AC，是本期最热的一道题，24 人尝试。",
  members: "本期 4 人提交过，3 人上榜，1 人还没现身。",
  ranking_movement: "本期还没有人上榜，名次变化先留白，等第一位同学来破局。",
  inactive_members: "本期有 2 位成员暂时没有提交，最近一次提交的时间都记在表里。",
  admin_classes: "共 2 个行政班你追我赶，榜首拿下 10 个去重 AC 题次。",
  elective_classes: "共 3 个选课班你追我赶，榜首拿下 8 个去重 AC 题次。",
  teams: "本期 3 支团队你追我赶，榜首拿下 10 个去重 AC 题次。",
  team_activity: "本期通过了 2 份入队申请，团队招新有了新进展。",
  task_overview: "到期任务完成 66.7%，10 人次交卷，5 人次还在路上。",
  tasks_due: "本期到期任务里已有 1 项全部完成，还有 2 项在收尾。",
  contests: "赛场上你追我赶，最高 AC 9 题，第二名也有 6 题。",
  achievements: "本期解锁 5 次，和上期一样多，4 位同学收获新徽章。",
  achievement_badges: "解锁最多的公开徽章有 30 次，占全部解锁的 60.0%，人气很旺。",
  content_culture: "本期新写了 5 篇文章，还没有正式发布，先给创作者留点时间。",
  culture_categories: "社团类文章最多，6 篇、占 60.0%，社团活动的热度很高。",
  culture_top_articles: "榜首文章目前有 42 次阅读，第二名 35 次，榜单很有看头。",
  honors: "本期新增 3 项荣誉，来自 2 场赛事，好消息接连不断。",
  organization: "名单里 30 位已认领，还有 20 位在等，班级队伍慢慢齐起来。",
  oj_bindings: "Codeforces最受欢迎，8 位成员已连上，覆盖率 40.0%。",
  sync_activity: "本期没有新的同步作业，但完成了 3 次绑定或换绑，连接在更新。",
  export_activity: "本期已有 2 个导出作业成功，其余还在处理，已导出 90 行。",
  ops_actions: "本期共 100 条操作，单项最多 30 条，占 30.0%。",
  source_health: "目前 4 个上游正常、2 个未知，整体还在运转，等观测补齐。",
}

/** §1.5 全空库：34 段显式空态点评（逐字取自文案矩阵；周报取其中 33 段）。 */
const EMPTY_COMMENTS: Record<string, string> = {
  overview: "目前还没有可统计成员，总览先留白，等第一批同学加入后再来填满。",
  member_scope: "平台还没有账号，成员范围先留白，等第一批成员加入后再来盘点。",
  account_roles: "暂时没有可展示的账号，角色分布先留白，等新成员加入后再来盘点。",
  daily_activity: "本期还没有提交，日趋势先是一条安静的地平线，等下一位同学来点亮。",
  active_day_distribution: "目前还没有可统计成员，活跃天数分布先留白，等新成员加入后再来点亮。",
  submit_hour_distribution: "本期还没有提交，提交时段分布先空着，等第一声键盘敲响。",
  submit_weekday_distribution: "本月还没有提交记录，星期分布先留白，等下一次提交来把七天填满。",
  verdict_distribution: "本期还没有提交记录，判定结果分布先留白，等第一份代码来敲门。",
  language_distribution: "本期还没有提交，语言分布先留白，等第一行代码写下名字。",
  platform_activity: "本期还没有提交，分平台表现先留白，等第一个平台亮起来。",
  leetcode_snapshots: "目前还没有可统计成员，力扣快照也要再等等，等新成员加入后再看。",
  hot_problems: "本期还没有提交记录，热门题目榜先留白，等第一道被反复尝试的题出现。",
  members: "目前还没有可统计成员，成员一览先空着，等新面孔加入后再来点名。",
  ranking_movement: "本期还没有人上榜，名次变化先留白，等第一位同学来破局。",
  inactive_members: "目前还没有可统计成员，零活跃名单也就空着，等新成员加入。",
  admin_classes: "目前没有进行中的行政班，行政班表现先留白，等第一间教室亮灯。",
  elective_classes: "目前没有进行中的选课班，选课班表现先留白，等第一间教室亮灯。",
  teams: "目前没有进行中的团队，团队表现先留白，等第一支队伍集结。",
  team_activity: "目前没有进行中的团队，本期也没有新的组队动静，等第一支队伍出现。",
  task_overview: "本期没有新建、到期或归档任务，任务区先安静着，等第一项任务上线。",
  tasks_due: "本期没有到期任务，任务区先松一口气，不用赶截止日。",
  contests: "本期还没有成员参加比赛，赛场先安静着，等下一次开赛。",
  achievements: "两个周期都没有新解锁的徽章，成就墙先安静一会儿，等下一次点亮。",
  achievement_badges: "本期没有新解锁的徽章，成就墙先安静着，等下一次点亮。",
  content_culture: "两个周期都没有新文章、公告或互动，内容区在静静蓄力，等下一次更新。",
  culture_categories: "本期没有已发布的文章，分类分布先留白，等第一篇新稿上线。",
  culture_top_articles: "本期没有已发布的文章，热门文章榜先空着，等第一篇新稿来暖场。",
  honors: "本期没有新增荣誉，荣誉墙先静候佳音，等下一份喜报。",
  organization: "目前还没有班级和名单，组织概况先留白，等第一批班级建起来。",
  oj_bindings: "目前还没有可统计成员，平台绑定覆盖先留白，等新成员加入后再来点亮。",
  sync_activity: "两个周期都没有同步、插件运行或绑定动作，同步区安静得像深夜的自习室。",
  export_activity: "两个周期都没有导出作业，导出区安静着，等第一份导出需求来敲门。",
  ops_actions: "本期没有新的操作日志，后台安安静静，像按了暂停键。",
  source_health: "目前还没有上游健康观测，各数据源的状态先留白，等第一次观测来点亮。",
}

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
  if (key === "leetcode_snapshots") {
    return [
      {
        key: "lc_solved_increase",
        label: "力扣已解决增量（有基线成员）",
        value: 9,
        unit: "COUNT",
        previous: 4,
        delta_absolute: 5,
        delta_percent: 125.0,
      },
      {
        key: "lc_baseline_users",
        label: "有期初基线成员",
        value: 3,
        unit: "COUNT",
        previous: 2,
        delta_absolute: 1,
        delta_percent: 50.0,
      },
      {
        key: "lc_solved_total",
        label: "力扣已解决合计（观测）",
        value: 128,
        unit: "COUNT",
        previous: 119,
        delta_absolute: 9,
        delta_percent: 7.6,
      },
    ]
  }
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
  { key: "rank", label: "本期名次", align: "RIGHT" },
  { key: "name", label: "成员", align: "LEFT" },
  { key: "admin_class", label: "行政班", align: "LEFT" },
  { key: "submits", label: "本期提交", align: "RIGHT" },
  { key: "ac_submits", label: "AC 次数", align: "RIGHT" },
  { key: "solved_pairs", label: "去重 AC", align: "RIGHT" },
  { key: "active_days", label: "活跃天数", align: "RIGHT" },
  { key: "prev_rank", label: "上期名次", align: "RIGHT" },
  { key: "rank_change", label: "名次变化", align: "RIGHT" },
]

/** 榜单只列上榜前 10：保留姓名与数据列，不做全量名册。 */
const memberRowsFor = (): ReportTableRow[] =>
  Array.from({ length: 10 }, (_, index) => ({
    cells: [
      String(index + 1),
      `成员 ${String(index + 1).padStart(2, "0")}`,
      index % 4 === 0 ? null : "计算机科学与技术 2401 班",
      String(80 - index),
      String(30 - (index % 15)),
      String(24 - (index % 12)),
      String(7 - (index % 5)),
      index === 0 ? null : String(index + 1),
      index === 0 ? "新上榜" : `+${1 + (index % 3)}`,
    ],
  }))

const inactiveColumns = (): ReportTableColumn[] => [
  { key: "student_id", label: "学号", align: "LEFT" },
  { key: "admin_class", label: "行政班", align: "LEFT" },
  { key: "last_submit", label: "最近一次提交", align: "RIGHT" },
]

/** 零活跃名单只列学号/行政班/最近一次提交；未绑定学号为空，展示时落成「—」。 */
const inactiveRows = (): ReportTableRow[] => [
  {
    cells: ["2026120001", "计算机科学与技术 2401 班", "2026-12-10 20:15:00"],
  },
  {
    cells: [null, "软件工程 2402 班", "2026-11-28 09:30:00"],
  },
]

const classColumns = (): ReportTableColumn[] => [
  { key: "name", label: "班级", align: "LEFT" },
  { key: "active_rate", label: "活跃率", align: "RIGHT" },
  { key: "solved_pairs", label: "去重 AC 题次", align: "RIGHT" },
]

const classRows = (names: string[]): ReportTableRow[] =>
  names.map((name, index) => ({
    cells: [name, index % 3 === 0 ? null : "82.5%", String(24 - index * 2)],
  }))

const adminClassRows = (): ReportTableRow[] => [
  ...classRows(["计算机科学与技术 2401 班", "软件工程 2402 班"]),
]

const electiveClassRows = (): ReportTableRow[] => [
  ...classRows(["算法设计与分析选修班", "数据结构提高班", "程序设计竞赛班"]),
]

const buildSection = (
  def: SectionDef,
  index: number,
  period: PeriodReportKind,
  anchorDate: string,
): PeriodReportSection => {
  // deprecated 兼容占位：契约 required 但恒为 null；前端只展示 comment。
  const base = { key: def.key, title: def.title, kind: def.kind, note: null }
  if (def.key === "ranking_movement") {
    return {
      ...base,
      status: "EMPTY",
      comment: EMPTY_COMMENTS[def.key] ?? "",
    }
  }
  const comment = SECTION_COMMENTS[def.key] ?? ""
  if (def.kind === "METRICS") {
    return {
      ...base,
      status: "OK",
      comment,
      metrics: metricsFor(def.key, def.title, index),
    }
  }
  if (def.kind === "BARS") {
    return {
      ...base,
      status: "OK",
      comment,
      bars: barsFor(def.key, index),
    }
  }
  if (def.kind === "SERIES") {
    return {
      ...base,
      status: "OK",
      comment,
      series: seriesFor(period, anchorDate),
    }
  }
  if (def.key === "members") {
    return {
      ...base,
      status: "OK",
      comment,
      columns: membersSection(),
      rows: memberRowsFor(),
    }
  }
  if (def.key === "inactive_members") {
    return {
      ...base,
      status: "OK",
      comment,
      columns: inactiveColumns(),
      rows: inactiveRows(),
    }
  }
  if (def.key === "admin_classes" || def.key === "elective_classes") {
    return {
      ...base,
      status: "OK",
      comment,
      columns: classColumns(),
      rows: def.key === "admin_classes" ? adminClassRows() : electiveClassRows(),
    }
  }
  return {
    ...base,
    status: "OK",
    comment,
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
    notes: [],
    sections: buildReportSections(period, anchorDate),
  }
}

/** 全空报告：33/34 段全 EMPTY，每段一条矩阵 §1.5 的专属点评；scope 人数为 0、无排除平台。 */
export const buildAllEmptyPeriodReport = (
  period: PeriodReportKind = "MONTH",
  anchor?: string,
): PeriodReport => {
  const fallbackAnchor = period === "MONTH" ? "2026-12-01" : "2026-12-14"
  const anchorDate = normalizePeriodAnchor(period, anchor ?? fallbackAnchor)
  const bounds = periodBounds(period, anchorDate)
  const nowMs = FIXTURE_NOW.getTime()
  const windowEndMs = Math.min(nowMs, bounds.endMs)
  const isComplete = nowMs >= bounds.endMs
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
      starts_at: new Date(bounds.startMs - 30 * 24 * 60 * 60 * 1000).toISOString(),
      ends_at: new Date(bounds.startMs).toISOString(),
      window_end: new Date(bounds.startMs).toISOString(),
    },
    scope: { eligible_members: 0, active_members: 0, excluded_platforms: [] },
    notes: [],
    sections: SECTION_DEFS.filter((def) => period === "MONTH" || !MONTH_ONLY_KEYS.has(def.key)).map(
      (def) => ({
        key: def.key,
        title: def.title,
        kind: def.kind,
        status: "EMPTY" as const,
        note: null,
        comment: EMPTY_COMMENTS[def.key] ?? "",
      }),
    ),
  }
}

export const WEEK_SECTION_COUNT = SECTION_DEFS.filter((def) => !def.monthOnly).length
export const MONTH_SECTION_COUNT = SECTION_DEFS.length
