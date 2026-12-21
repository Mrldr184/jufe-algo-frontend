/**
 * 周期报告视觉 / 打印 PDF fixture（固定 2026-12-09 10:00 上海）。
 * - PERIOD_REPORT_VISUAL：月报 33 段（4 种 kind、EMPTY、null/0、25 行班级长表、10 行榜单、31 天序列）
 * - PERIOD_REPORT_VISUAL_WEEK：周报 32 段（无 submit_weekday_distribution，7 天序列）
 * - PERIOD_REPORT_VISUAL_ALL_EMPTY(_WEEK)：全空报告，每段一条空态点评、scope 人数为 0
 * comment 逐字取自 2026-12-20 文案矩阵（§3 判例 / §1.5 全空库），前端不改写。
 * 兼容占位：顶层 notes 恒 []、每段 note 恒 null（required deprecated）；仅 comment 被展示。
 */
interface VisualReportSection {
  key: string
  title: string
  kind: "METRICS" | "BARS" | "SERIES" | "TABLE"
  status: "OK" | "EMPTY"
  /** deprecated 兼容占位：真实响应恒 null */
  note: string | null
  comment: string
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

const SECTION_DEFS: Array<{
  key: string
  title: string
  kind: VisualReportSection["kind"]
  monthOnly?: boolean
}> = [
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

/** §3 判例：非空段点评（逐字取自文案矩阵，33 段互不相同）。 */
const CHOSEN_COMMENTS: Record<string, string> = {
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
  classes: "本期 3 个班级你追我赶，榜首拿下 10 个去重 AC 题次。",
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

/** §1.5 全空库：33 段显式空态点评（逐字取自文案矩阵）。 */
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
  classes: "目前没有进行中的班级，班级表现先留白，等第一间教室亮灯。",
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

const pad = (value: number): string => String(value).padStart(2, "0")

const seriesBetween = (start: string, days: number): NonNullable<VisualReportSection["series"]> => {
  const [year, month, day] = start.split("-").map(Number)
  return Array.from({ length: days }, (_, index) => {
    const date = new Date(Date.UTC(year ?? 0, (month ?? 1) - 1, (day ?? 1) + index))
    const submits = index === 0 ? 0 : 120 + ((index * 37) % 210)
    return {
      date: `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`,
      submits,
      ac_submits: Math.floor(submits * 0.42),
      active_users: submits === 0 ? 0 : Math.min(48, 18 + index + (index % 4)),
      solved_pairs: Math.floor(submits * 0.28),
    }
  })
}

const SERIES_31 = seriesBetween("2026-12-01", 31)
const SERIES_7 = seriesBetween("2026-12-07", 7)

/** 榜单只列上榜前 10（保留姓名）；用于验证新口径下表不再被当成全量名册。 */
const MEMBER_COLUMNS = [
  { key: "rank", label: "本期名次", align: "RIGHT" as const },
  { key: "name", label: "成员", align: "LEFT" as const },
  { key: "admin_class", label: "行政班", align: "LEFT" as const },
  { key: "submits", label: "本期提交", align: "RIGHT" as const },
  { key: "ac_submits", label: "AC 次数", align: "RIGHT" as const },
  { key: "solved_pairs", label: "去重 AC", align: "RIGHT" as const },
  { key: "active_days", label: "活跃天数", align: "RIGHT" as const },
  { key: "prev_rank", label: "上期名次", align: "RIGHT" as const },
  { key: "rank_change", label: "名次变化", align: "RIGHT" as const },
]

const MEMBER_ROWS = Array.from({ length: 10 }, (_, index) => ({
  cells: [
    String(index + 1),
    "上榜成员 " + String(index + 1).padStart(2, "0"),
    index % 4 === 0 ? null : "计算机科学与技术 2401 班（算法方向示范班）",
    String(96 - index),
    String(40 - (index % 15)),
    String(30 - (index % 12)),
    String(7 - (index % 5)),
    index === 0 ? null : String(index + 2),
    index === 0 ? "新上榜" : "+" + String(1 + (index % 3)),
  ],
}))

/** 零活跃成员只列学号/行政班/最近一次提交；学号可空（展示为「—」），不含姓名。 */
const INACTIVE_COLUMNS = [
  { key: "student_id", label: "学号", align: "LEFT" as const },
  { key: "admin_class", label: "行政班", align: "LEFT" as const },
  { key: "last_submit", label: "最近一次提交", align: "RIGHT" as const },
]

const INACTIVE_ROWS = [
  { cells: ["2026120001", "计算机科学与技术 2401 班（算法方向示范班）", "2026-12-08 20:15:00"] },
  { cells: [null, "软件工程 2402 班", "2026-11-30 09:20:00"] },
]

/** 班级表现长表 25 行：首行/末行/最右列有唯一文本，用于 PDF 断言跨页后仍全量可见。 */
const CLASS_COLUMNS = [
  { key: "name", label: "班级", align: "LEFT" as const },
  { key: "type", label: "类型", align: "LEFT" as const },
  { key: "members", label: "可统计成员", align: "RIGHT" as const },
  { key: "active_members", label: "活跃成员", align: "RIGHT" as const },
  { key: "active_rate", label: "活跃率", align: "RIGHT" as const },
  { key: "submits", label: "提交次数", align: "RIGHT" as const },
  { key: "ac_submits", label: "AC 次数", align: "RIGHT" as const },
  { key: "solved_pairs", label: "去重 AC 题次", align: "RIGHT" as const },
  { key: "tail", label: "最右列", align: "LEFT" as const },
]

const CLASS_ROWS = Array.from({ length: 25 }, (_, index) => {
  // 与 report-pdf.spec 的哨兵断言一致：长表序号统一三位补零（右列-025 / 长表班级-003）
  const seq = String(index + 1).padStart(3, "0")
  const className =
    index === 0 ? "长表首行-班级-001" : index === 24 ? "长表末行-班级-025" : "长表班级-" + seq
  return {
    cells: [
      className,
      index % 2 === 0 ? "行政班" : "选修班",
      String(96 - index),
      String(70 - index),
      index % 6 === 0 ? null : "82.5%",
      String(180 - index * 3),
      String(60 - index),
      String(24 - (index % 12)),
      "右列-" + seq,
    ],
  }
})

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
  if (key === "leetcode_snapshots") {
    return [
      {
        key: "lc_solved_increase",
        label: "力扣已解决增量（有基线成员）",
        value: 9,
        unit: "COUNT" as const,
        previous: 4,
        delta_absolute: 5,
        delta_percent: 125.0,
      },
      {
        key: "lc_baseline_users",
        label: "有期初基线成员",
        value: 3,
        unit: "COUNT" as const,
        previous: 2,
        delta_absolute: 1,
        delta_percent: 50.0,
      },
      {
        key: "lc_solved_total",
        label: "力扣已解决合计（观测）",
        value: 128,
        unit: "COUNT" as const,
        previous: 119,
        delta_absolute: 9,
        delta_percent: 7.6,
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

const buildSections = (period: "WEEK" | "MONTH"): VisualReportSection[] =>
  SECTION_DEFS.filter((def) => period === "MONTH" || !def.monthOnly).map((def, index) => {
    const base = { key: def.key, title: def.title, kind: def.kind, note: null }
    if (def.key === "ranking_movement") {
      return {
        ...base,
        status: "EMPTY",
        comment: EMPTY_COMMENTS[def.key] ?? "",
      }
    }
    const comment = CHOSEN_COMMENTS[def.key] ?? ""
    if (def.kind === "METRICS") {
      return { ...base, status: "OK", comment, metrics: metricsOf(def.key, def.title, index) }
    }
    if (def.kind === "BARS") {
      return { ...base, status: "OK", comment, bars: barsOf(def.key) }
    }
    if (def.kind === "SERIES") {
      return { ...base, status: "OK", comment, series: period === "MONTH" ? SERIES_31 : SERIES_7 }
    }
    if (def.key === "members") {
      return { ...base, status: "OK", comment, columns: MEMBER_COLUMNS, rows: MEMBER_ROWS }
    }
    if (def.key === "inactive_members") {
      return { ...base, status: "OK", comment, columns: INACTIVE_COLUMNS, rows: INACTIVE_ROWS }
    }
    if (def.key === "classes") {
      return { ...base, status: "OK", comment, columns: CLASS_COLUMNS, rows: CLASS_ROWS }
    }
    return { ...base, status: "OK", comment, columns: GENERIC_COLUMNS, rows: GENERIC_ROWS }
  })

const buildEmptySections = (period: "WEEK" | "MONTH"): VisualReportSection[] =>
  SECTION_DEFS.filter((def) => period === "MONTH" || !def.monthOnly).map((def) => ({
    key: def.key,
    title: def.title,
    kind: def.kind,
    status: "EMPTY" as const,
    note: null,
    comment: EMPTY_COMMENTS[def.key] ?? "",
  }))

const MONTH_BASE = {
  period: "MONTH" as const,
  anchor_date: "2026-12-01",
  starts_at: "2026-11-30T16:00:00Z",
  ends_at: "2026-12-31T16:00:00Z",
  window_end: "2026-12-09T02:00:00Z",
  is_complete: false,
  generated_at: "2026-12-09T02:00:00Z",
  comparison: {
    basis: "PREVIOUS_SAME_SPAN" as const,
    starts_at: "2026-10-31T16:00:00Z",
    ends_at: "2026-11-30T16:00:00Z",
    window_end: "2026-11-09T02:00:00Z",
  },
  scope: { eligible_members: 512, active_members: 310, excluded_platforms: ["LEETCODE"] },
  notes: [] as string[],
}

const WEEK_BASE = {
  period: "WEEK" as const,
  anchor_date: "2026-12-07",
  starts_at: "2026-12-06T16:00:00Z",
  ends_at: "2026-12-13T16:00:00Z",
  window_end: "2026-12-09T02:00:00Z",
  is_complete: false,
  generated_at: "2026-12-09T02:00:00Z",
  comparison: {
    basis: "PREVIOUS_SAME_SPAN" as const,
    starts_at: "2026-11-29T16:00:00Z",
    ends_at: "2026-12-06T16:00:00Z",
    window_end: "2026-12-01T02:00:00Z",
  },
  scope: { eligible_members: 512, active_members: 310, excluded_platforms: ["LEETCODE"] },
  notes: [] as string[],
}

const EMPTY_SCOPE = { eligible_members: 0, active_members: 0, excluded_platforms: [] }

export const PERIOD_REPORT_VISUAL = { ...MONTH_BASE, sections: buildSections("MONTH") }
export const PERIOD_REPORT_VISUAL_WEEK = { ...WEEK_BASE, sections: buildSections("WEEK") }
export const PERIOD_REPORT_VISUAL_ALL_EMPTY = {
  ...MONTH_BASE,
  scope: EMPTY_SCOPE,
  sections: buildEmptySections("MONTH"),
}
export const PERIOD_REPORT_VISUAL_ALL_EMPTY_WEEK = {
  ...WEEK_BASE,
  scope: EMPTY_SCOPE,
  sections: buildEmptySections("WEEK"),
}

/**
 * 旧字段哨兵（只给 e2e 防回归）：真实响应 notes=[] / note=null；这里故意回传非空旧文案，
 * 页面、打印媒体与 PDF 都不得出现「旧全局哨兵」「旧口径哨兵」或额外说明行。
 */
export const PERIOD_REPORT_VISUAL_LEGACY_SENTINEL = {
  ...PERIOD_REPORT_VISUAL,
  notes: ["旧全局哨兵"] as string[],
  sections: PERIOD_REPORT_VISUAL.sections.map((section) => ({
    ...section,
    note: "旧口径哨兵" as string | null,
  })),
}
