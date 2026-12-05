<template>
  <div class="stack">
    <!-- 战报条：56px，周期切换 + AC / 提交 / AC 率（demo home） -->
    <div class="strip">
      <div class="seg-tabs strip-seg" role="tablist" aria-label="统计周期">
        <button
          v-for="option in PERIOD_OPTIONS"
          :key="option.key"
          type="button"
          class="t"
          :class="{ on: periodChoice === option.key }"
          @click="periodChoice = option.key"
        >
          {{ option.label }}
        </button>
      </div>
      <div class="m">
        <span>AC</span><b class="num">{{ stripAc }}</b>
      </div>
      <div class="m">
        <span>提交</span><b class="num">{{ stripSubmit }}</b>
      </div>
      <div class="m">
        <span>AC 率</span><b class="num">{{ stripRate }}</b>
      </div>
      <template v-if="showOnboarding">
        <span class="sep"></span>
        <div class="gap-cell">
          <span>还没绑定 OJ 账号，绑定后自动同步</span>
          <AppButton variant="primary" size="sm" @click="goBind">去绑定</AppButton>
        </div>
      </template>
    </div>

    <!-- 热力图卡：53 周 x 7 方格 + 右侧信息栏 -->
    <HeatmapCard
      :data="heatmapData"
      :year="heatmapYear"
      :last-submit-at="lastSubmitAt"
      :last-sync-at="lastSyncAt"
      :loading="heatmapLoading"
      :error="heatmapError"
      @retry="loadHeatmap"
    />

    <div class="grid3">
      <!-- 左列 300：近期比赛（F3：优先赛程接口；失败才降级为「我参加的比赛」历史） -->
      <div class="col">
        <LoadingState v-if="contestsLoading" :title="contestCardTitle" />
        <div v-else class="card">
          <div class="card-h">
            <div class="card-t">{{ contestCardTitle }}</div>
            <div class="r"><router-link class="link" to="/contest">全部 →</router-link></div>
          </div>
          <div class="card-b">
            <p v-if="contestsFallbackNote" class="note contest-fallback-note">
              {{ contestsFallbackNote }}
            </p>
            <ErrorState
              v-if="contestsError"
              :title="contestCardTitle + '加载失败'"
              :message="contestsError"
              @retry="loadContests"
            />
            <EmptyState
              v-else-if="contestRows.length === 0"
              :title="contestEmpty.title"
              :description="contestEmpty.description"
              icon="trophy"
            >
              <AppButton size="sm" @click="goContest">去比赛页</AppButton>
            </EmptyState>
            <div v-else class="rows">
              <template v-for="contest in contestRows" :key="contest.key">
                <router-link
                  v-if="contest.to"
                  class="row tall"
                  :to="contest.to"
                  :title="contest.name"
                >
                  <i class="pdot" :data-platform="contest.platform"></i>
                  <span class="grow">
                    <span class="r1" :title="contest.name">{{ contest.name }}</span>
                    <span class="r2">
                      <span class="num">{{ contest.platformLabel }} · {{ contest.timeText }}</span>
                      <span class="badge" :class="contest.badgeClass">{{
                        contest.statusText
                      }}</span>
                    </span>
                  </span>
                </router-link>
                <a
                  v-else
                  class="row tall"
                  :href="contest.url"
                  target="_blank"
                  rel="noopener noreferrer"
                  :title="contest.name"
                >
                  <i class="pdot" :data-platform="contest.platform"></i>
                  <span class="grow">
                    <span class="r1" :title="contest.name">{{ contest.name }}</span>
                    <span class="r2">
                      <span class="num">{{ contest.platformLabel }} · {{ contest.timeText }}</span>
                      <span class="badge" :class="contest.badgeClass">{{
                        contest.statusText
                      }}</span>
                    </span>
                  </span>
                </a>
              </template>
            </div>
          </div>
        </div>
      </div>

      <!-- 中列 1fr：最近提交 8 行（含 WA/TLE/RE，照实显示） -->
      <div class="col">
        <LoadingState v-if="logsLoading" title="最近提交" />
        <div v-else class="card">
          <div class="card-h">
            <div class="card-t">最近提交</div>
            <div class="card-s">{{ latestSubmitDate }}</div>
          </div>
          <div class="card-b">
            <ErrorState
              v-if="logsError"
              title="最近提交加载失败"
              :message="logsError"
              @retry="loadSubmitLogs"
            />
            <EmptyState
              v-else-if="recentLogRows.length === 0"
              title="还没有提交记录"
              :description="logEmptyDescription"
              icon="inbox"
            >
              <AppButton v-if="showOnboarding" variant="primary" size="sm" @click="goBind">
                去绑定
              </AppButton>
            </EmptyState>
            <div v-else class="rows">
              <div v-for="log in recentLogRows" :key="log.id" class="row" :title="log.problem">
                <span class="time num">{{ log.timeText }}</span>
                <i class="pdot" :data-platform="log.platform"></i>
                <span class="pname">{{ log.platformLabel }}</span>
                <span class="grow recent-problem">
                  <span class="qid" :title="log.problemKey">{{ log.problemKey }}</span>
                  <span v-if="log.problemName" class="qname" :title="log.problemName">
                    {{ log.problemName }}
                  </span>
                </span>
                <span class="badge" :class="log.badgeClass" :title="log.statusFull">
                  {{ log.statusText }}
                </span>
              </div>
              <router-link class="row foot" to="/allActivities">
                <span class="grow">查看全部动态</span><span>→</span>
              </router-link>
            </div>
          </div>
        </div>
      </div>

      <!-- 右列 320（v11）：我的未完成任务 ≤3 条 → 排行榜 top3 → 平台明细 6 行 -->
      <div class="col">
        <MyTasksCard />
        <LoadingState v-if="rankingLoading" title="排行榜" />
        <div v-else class="card">
          <div class="card-h">
            <div class="card-t">排行榜</div>
            <div class="r"><router-link class="link" to="/rank">完整榜单 →</router-link></div>
          </div>
          <div class="card-b">
            <ErrorState
              v-if="rankingError"
              title="排行榜加载失败"
              :message="rankingError"
              @retry="loadRanking"
            />
            <EmptyState
              v-else-if="rankingRows.length === 0"
              title="暂无排行数据"
              description="等同学们提交后，这里会出现全站排行。"
              icon="trophy"
            />
            <div v-else class="rows">
              <router-link
                v-for="(row, index) in rankingRows"
                :key="row.userId || row.id"
                class="rank-row top"
                to="/rank"
              >
                <span class="rank-no num">{{ index + 1 }}</span>
                <span class="rank-name" :title="rankingName(row)">{{ rankingName(row) }}</span>
                <span v-if="isCurrentUser(row)" class="me-tag">我</span>
                <span class="rank-ac num">{{ formatCount(row.acCount) }}</span>
              </router-link>
            </div>
          </div>
        </div>

        <!-- 平台明细：保持 v11 右列第 3 张卡；dense 压缩行高以保住 1440×900 首屏 -->
        <LoadingState v-if="platformLoading" title="平台明细" subtitle="AC / 提交" />
        <div v-else class="card">
          <div class="card-h">
            <div class="card-t">平台明细</div>
            <div class="card-s">AC / 提交</div>
            <div class="r">
              <router-link class="link" to="/changeProfile">去绑定 →</router-link>
            </div>
          </div>
          <div class="card-b">
            <ErrorState
              v-if="platformError"
              title="平台明细加载失败"
              :message="platformError"
              @retry="loadPlatformPeriod"
            />
            <PlatformRows v-else :platforms="platformRows" :total-ac="careerAcTotal" dense />
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue"
import { useRouter } from "vue-router"
import AppButton from "@/components/ui/AppButton.vue"
import HeatmapCard from "@/components/HeatmapCard.vue"
import MyTasksCard from "@/components/home/MyTasksCard.vue"
import PlatformRows from "@/components/PlatformRows.vue"
import EmptyState from "@/components/states/EmptyState.vue"
import ErrorState from "@/components/states/ErrorState.vue"
import LoadingState from "@/components/states/LoadingState.vue"
import {
  formatCount,
  formatContestRelativeTime,
  formatHourMinute,
  formatMonthDay,
  formatRateOneDecimal,
} from "@/components/home/datetime"
import type { HeatmapDatum } from "@/components/home/heatmapYear"
import API, {
  type CoreContestListData,
  type CoreStatisticHeatmapRequest,
  type CoreStatisticPeriodData,
  type CoreStatisticPeriodItem,
  type CoreStatisticPlatformPeriodItem,
  type CoreStatisticRankingItem,
  type CoreContestCalendarItem,
  type CoreSubmitLogGetByIdData,
} from "@/utils/api"
import { shanghaiDateParts } from "@/utils/date"
import { PLATFORM_ORDER, getPlatformLabel } from "@/utils/platform"
import { buildHeatmapRange } from "@/utils/statistics"
import { useUserStore } from "@/stores/user"
import { normalizeVerdict } from "@/components/home/verdict"
import { useActivationRefresh } from "@/utils/activationRefresh"

defineOptions({ name: "Home" })

/**
 * 首页（v11 规格：demo layout-v11.html data-screen="home" / "home-empty"）。
 *
 * 结构：战报条 56 -> 热力图卡 166 -> 三列 300 + 1fr + 320
 *   左：近期比赛 4 条（即将开始正序在前、已结束倒序在后）
 *   中：最近提交 8 行 + 查看全部动态
 *   右：我的未完成任务 ≤3 条 → 排行榜 top3 → 平台明细 6 行
 *      （F3 为塞入任务卡压缩右列卡内行高与首页卡间距，不移动卡片，保 1440×900 首屏不滚）
 *
 * 数据：period / platformPeriod / heatmap(isAc=false) / submitLog.getById /
 *       contest.list / statistic.ranking / spider.status（同步时间）。
 * 五态：加载 LoadingState（热力图用骨架格）、错误卡内 ErrorState + 重试、
 *       空态 EmptyState（新用户未绑定 OJ -> 引导去绑定）。
 */
const userStore = useUserStore()
const router = useRouter()

const isLogin = computed(() => userStore.isLogin)
const currentUserId = computed(() => (isLogin.value ? Number(userStore.userId) || 0 : 0))
const hasBoundOj = computed(() => (userStore.info?.spiders?.length ?? 0) > 0)
const showOnboarding = computed(() => isLogin.value && !hasBoundOj.value)
const heatmapYear = computed(() => shanghaiDateParts(new Date()).year)

const platformLabel = (platform?: string | null): string =>
  getPlatformLabel(platform) || String(platform || "")

/* ---------------- 战报条 ---------------- */
type PeriodChoice = "today" | "week" | "month" | "year" | "all"

const PERIOD_OPTIONS: Array<{ key: PeriodChoice; label: string }> = [
  { key: "today", label: "今日" },
  { key: "week", label: "本周" },
  { key: "month", label: "本月" },
  { key: "year", label: "本年" },
  { key: "all", label: "生涯" },
]

const PERIOD_FIELD: Record<PeriodChoice, keyof CoreStatisticPeriodItem> = {
  today: "today",
  week: "thisWeek",
  month: "thisMonth",
  year: "thisYear",
  all: "total",
}

const emptyPeriodItem = (): CoreStatisticPeriodItem => ({
  lastMonth: 0,
  lastWeek: 0,
  lastYear: 0,
  thisMonth: 0,
  thisWeek: 0,
  thisYear: 0,
  today: 0,
  total: 0,
})

const periodChoice = ref<PeriodChoice>("week")
const periodData = ref<CoreStatisticPeriodData>({
  ac: emptyPeriodItem(),
  submit: emptyPeriodItem(),
})
const periodLoading = ref(true)

const periodAc = computed(() => Number(periodData.value.ac[PERIOD_FIELD[periodChoice.value]] || 0))
const periodSubmit = computed(() =>
  Number(periodData.value.submit[PERIOD_FIELD[periodChoice.value]] || 0),
)
const stripAc = computed(() => (periodLoading.value ? "—" : formatCount(periodAc.value)))
const stripSubmit = computed(() => (periodLoading.value ? "—" : formatCount(periodSubmit.value)))
const stripRate = computed(() =>
  periodLoading.value ? "—" : formatRateOneDecimal(periodAc.value, periodSubmit.value),
)

/* ---------------- 热力图 ---------------- */
const heatmapData = ref<HeatmapDatum[]>([])
const heatmapLoading = ref(true)
const heatmapError = ref("")
const lastSyncAt = ref(0)

/* ---------------- 平台明细 ---------------- */
const platformPeriodData = ref<CoreStatisticPlatformPeriodItem[]>([])
const platformLoading = ref(true)
const platformError = ref("")

const platformRows = computed(() =>
  PLATFORM_ORDER.map((platform) => {
    const item = platformPeriodData.value.find((entry) => entry.platform === platform)
    return {
      platform,
      ac: Number(item?.ac?.total || 0),
      submit: Number(item?.submit?.total || 0),
    }
  }),
)

const careerAcTotal = computed(() => Number(periodData.value.ac.total || 0))

/* ---------------- 最近提交 ---------------- */
const SUBMIT_LOG_LIMIT = 20
const RECENT_LOG_LIMIT = 8

const submitLogs = ref<CoreSubmitLogGetByIdData[]>([])
const logsLoading = ref(true)
const logsError = ref("")

const lastSubmitAt = computed(() => Number(submitLogs.value[0]?.time || 0))
const latestSubmitDate = computed(() => formatMonthDay(lastSubmitAt.value))
const logEmptyDescription = computed(() =>
  showOnboarding.value
    ? "绑定 OJ 账号后，提交会自动同步到这里。"
    : "OJ 数据同步后，你的提交会出现在这里。",
)

interface ProblemParts {
  key: string
  name: string
}

/** 题号样式：字母数字 + 下划线/连字符（LeetCode slug、CF 105139-G、牛客 NC12345、洛谷 P1001…） */
const PROBLEM_KEY_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]*$/

/**
 * 后端 submit_log 只有一个 problem 字段，常见格式：
 * - CodeForces「105139-G 题名」/ 牛客「NC12345 题名」/ 力扣「slug 1. 题名」= 题号 + 题名两段；
 * - AtCoder 只有题号（abc372_c）；洛谷 / QOJ 可能只有标题。
 * 首段是题号样式时拆成两段（题号用 mono、题名单独省略），否则整段当题号展示。
 */
const splitProblem = (log: CoreSubmitLogGetByIdData): ProblemParts => {
  const problem = String(log.problem || "").trim()
  if (!problem) {
    return { key: String(log.contest || "").trim() || "未知题目", name: "" }
  }
  const spaceIndex = problem.indexOf(" ")
  if (spaceIndex > 0) {
    const head = problem.slice(0, spaceIndex)
    const tail = problem.slice(spaceIndex + 1).trim()
    if (tail && head.length <= 16 && PROBLEM_KEY_PATTERN.test(head)) {
      return { key: head, name: tail }
    }
  }
  return { key: problem, name: "" }
}

const recentLogRows = computed(() =>
  submitLogs.value.slice(0, RECENT_LOG_LIMIT).map((log) => {
    const parts = splitProblem(log)
    const verdict = normalizeVerdict(log.status)
    return {
      id: log.id,
      problem: String(log.problem || "").trim(),
      platform: log.platform,
      platformLabel: platformLabel(log.platform),
      timeText: formatHourMinute(log.time),
      problemKey: parts.key,
      problemName: parts.name,
      statusText: verdict.label,
      statusFull: verdict.full,
      badgeClass: verdict.tone,
    }
  }),
)

/* ---------------- 近期比赛（F3：赛程优先，失败降级「我参加的比赛」历史） ---------------- */
const CONTEST_SHOW_LIMIT = 4

/**
 * 近期比赛数据源：
 * - calendar = 新赛程接口（contest_calendar）的 upcoming 前 N 条，行内跳平台外链；
 * - fallback = calendar 失败时降级到旧 contest.list 的「我参加的比赛」历史，行内跳站内详情。
 * 两者文案/链接必须区分，回退数据不冒充「赛程」（11 F-3 / 00 裁决）。
 */
type ContestSource = "calendar" | "fallback" | ""

const calendarContests = ref<CoreContestCalendarItem[]>([])
const fallbackContests = ref<CoreContestListData[]>([])
const contestsLoading = ref(true)
const contestsError = ref("")
const contestSource = ref<ContestSource>("")
const nowSeconds = ref(Math.floor(Date.now() / 1000))

interface ContestRow {
  key: string
  name: string
  platform: string
  platformLabel: string
  timeText: string
  statusText: string
  badgeClass: string
  /** 站内详情（降级历史行） */
  to?: string
  /** 平台外链（赛程行） */
  url?: string
}

const contestCardTitle = computed(() => {
  if (contestSource.value === "fallback") return "我参加的比赛"
  return "近期赛程"
})

const contestsFallbackNote = computed(() =>
  contestSource.value === "fallback"
    ? "赛程接口暂不可用，以下仅显示我参加过的比赛历史，不是赛程。"
    : "",
)

const contestEmpty = computed<{ title: string; description: string }>(() => {
  if (contestSource.value === "fallback") {
    return {
      title: "还没有参加过比赛",
      description: "绑定 OJ 账号并同步后，参加过的比赛会显示在这里。",
    }
  }
  return {
    title: "暂无即将开始的比赛",
    description: "赛程同步后，即将开始的比赛会显示在这里。",
  }
})

const phaseStatusMeta = (phase: string): { text: string; badge: string } => {
  switch (String(phase || "")) {
    case "ongoing":
      return { text: "进行中", badge: "ac" }
    case "upcoming":
      return { text: "即将开始", badge: "ac" }
    case "finished":
      return { text: "已结束", badge: "other" }
    default:
      return { text: "待定", badge: "other" }
  }
}

const safeContestUrl = (url: string): string => {
  const value = String(url || "").trim()
  return /^https?:\/\//i.test(value) ? value : ""
}

/** 赛程行：服务端已按 startAt ASC 排序，只取前 N 条，不再前端重排 */
const contestRows = computed<ContestRow[]>(() => {
  const now = new Date(nowSeconds.value * 1000)
  if (contestSource.value === "calendar") {
    return calendarContests.value.slice(0, CONTEST_SHOW_LIMIT).map((item) => {
      const meta = phaseStatusMeta(item.phase)
      const url = safeContestUrl(item.url)
      return {
        key: "cal-" + String(item.id),
        name: String(item.title || "").trim() || "未知比赛",
        platform: String(item.platform || ""),
        platformLabel: platformLabel(item.platform),
        timeText: formatContestRelativeTime(Number(item.startAt) || 0, now),
        statusText: meta.text,
        badgeClass: meta.badge,
        ...(url ? { url } : { to: "/contest" }),
      }
    })
  }
  // 降级：只展示「我参加的」历史（服务端 time DESC），不再冒充赛程
  return fallbackContests.value.slice(0, CONTEST_SHOW_LIMIT).map((contest) => {
    const timeRaw = Number(contest.timeRaw) || 0
    const upcoming = timeRaw > nowSeconds.value
    return {
      key: "fallback-" + String(contest.id),
      name: String(contest.contestName || "").trim() || "未知比赛",
      platform: String(contest.platform || ""),
      platformLabel: platformLabel(contest.platform),
      timeText: formatContestRelativeTime(timeRaw, now),
      statusText: timeRaw ? (upcoming ? "即将开始" : "已结束") : "待定",
      badgeClass: upcoming ? "ac" : "other",
      to: "/contest/" + String(contest.id),
    }
  })
})

/* ---------------- 排行榜 ---------------- */
const RANKING_PAGE_SIZE = 3
const rankingRows = ref<CoreStatisticRankingItem[]>([])
const rankingLoading = ref(true)
const rankingError = ref("")

const rankingName = (row: CoreStatisticRankingItem): string =>
  String(row.name || "").trim() ||
  String(row.username || "").trim() ||
  "用户 " + String(row.userId || row.id || "")

const isCurrentUser = (row: CoreStatisticRankingItem): boolean =>
  currentUserId.value > 0 && Number(row.userId) === currentUserId.value

/* ---------------- 数据加载 ---------------- */
const loadPeriod = async () => {
  periodLoading.value = true
  try {
    const response = await API.core.statistic.period(currentUserId.value || -1)
    if (!response.success) {
      periodData.value = { ac: emptyPeriodItem(), submit: emptyPeriodItem() }
      return
    }
    periodData.value = response.data?.data || { ac: emptyPeriodItem(), submit: emptyPeriodItem() }
  } finally {
    periodLoading.value = false
  }
}

const loadPlatformPeriod = async () => {
  platformLoading.value = true
  platformError.value = ""
  try {
    const response = await API.core.statistic.platformPeriod(currentUserId.value || -1)
    if (!response.success) {
      platformPeriodData.value = []
      platformError.value = response.message || "平台明细加载失败"
      return
    }
    platformPeriodData.value = response.data?.data || []
  } finally {
    platformLoading.value = false
  }
}

const loadSubmitLogs = async () => {
  logsLoading.value = true
  logsError.value = ""
  try {
    if (!currentUserId.value) {
      submitLogs.value = []
      return
    }
    const response = await API.core.submitLog.getById(currentUserId.value, -1, SUBMIT_LOG_LIMIT)
    if (!response.success) {
      submitLogs.value = []
      logsError.value = response.message || "最近提交加载失败"
      return
    }
    submitLogs.value = response.data?.data || []
  } finally {
    logsLoading.value = false
  }
}

/**
 * 近期比赛加载：优先赛程接口（唯一「即将开始」来源）；失败才降级到「我参加的比赛」历史。
 * 降级原因写在此处：calendar 是 contest_calendar 新表（C3），未同步/接口不可用时不能拿
 * 旧 contest.list（contests 参赛记录）冒充赛程，只能明确标注为我参加过的历史。
 */
const loadContests = async () => {
  contestsLoading.value = true
  contestsError.value = ""
  contestSource.value = ""
  try {
    const calendarResponse = await API.core.contest.calendar({
      phase: "upcoming",
      limit: CONTEST_SHOW_LIMIT,
    })
    if (calendarResponse.success) {
      calendarContests.value = calendarResponse.data.data.items
      fallbackContests.value = []
      contestSource.value = "calendar"
      return
    }
    const fallbackResponse = await API.core.contest.list({
      limit: CONTEST_SHOW_LIMIT,
      offset: 0,
      userId: currentUserId.value > 0 ? currentUserId.value : -1,
    })
    if (!fallbackResponse.success) {
      calendarContests.value = []
      fallbackContests.value = []
      contestsError.value = fallbackResponse.message || "近期比赛加载失败"
      return
    }
    fallbackContests.value = (fallbackResponse.data?.data || []).map((item) => ({
      ...item,
      timeRaw: Number(item.timeRaw) || 0,
    }))
    contestSource.value = "fallback"
  } finally {
    contestsLoading.value = false
  }
}

const loadRanking = async () => {
  rankingLoading.value = true
  rankingError.value = ""
  try {
    const response = await API.core.statistic.ranking({
      mode: "user",
      page: 1,
      pageSize: RANKING_PAGE_SIZE,
    })
    if (!response.success) {
      rankingRows.value = []
      rankingError.value = response.message || "排行榜加载失败"
      return
    }
    rankingRows.value = response.data?.data?.list || []
  } finally {
    rankingLoading.value = false
  }
}

const loadHeatmap = async () => {
  heatmapLoading.value = true
  heatmapError.value = ""
  try {
    const range = buildHeatmapRange()
    const request: CoreStatisticHeatmapRequest = {
      startDate: range.startDate,
      endDate: range.endDate,
      isAc: false,
    }
    if (currentUserId.value > 0) request.userId = currentUserId.value
    const response = await API.core.statistic.heatmap(request)
    if (!response.success) {
      heatmapData.value = []
      heatmapError.value = response.message || "热力图加载失败"
      return
    }
    heatmapData.value = (response.data?.data || []).filter((item) => Number(item.count) > 0)
  } finally {
    heatmapLoading.value = false
  }
}

/** 同步时间：各平台最近一次成功同步（lastSuccessAt）取最大值；没有则「—」 */
const loadSyncTime = async () => {
  lastSyncAt.value = 0
  if (!currentUserId.value) return
  const response = await API.core.spider.status(currentUserId.value)
  if (!response.success) return
  const times = (response.data?.data || [])
    .map((item) => Number(item.lastSuccessAt) || 0)
    .filter((seconds) => seconds > 0)
  if (times.length > 0) lastSyncAt.value = Math.max(...times)
}

const refreshUserData = () =>
  Promise.all([loadPeriod(), loadPlatformPeriod(), loadSubmitLogs(), loadHeatmap(), loadSyncTime()])

const goBind = () => router.push("/changeProfile")
const goContest = () => router.push("/contest")

/* 保留旧首页的「同步完成 -> 跨标签页刷新」链路（Profile.vue 写 localStorage） */
const SPIDER_REFRESH_EVENT = "wust-spider-refresh-done"

const handleSpiderRefreshDone = (event: StorageEvent) => {
  if (event.key !== SPIDER_REFRESH_EVENT || !event.newValue) return
  try {
    const payload = JSON.parse(event.newValue) as { userId?: number }
    if (Number(payload?.userId || 0) !== currentUserId.value) return
  } catch {
    return
  }
  void refreshUserData()
}

let clockTimer = 0

onMounted(() => {
  window.addEventListener("storage", handleSpiderRefreshDone)
  clockTimer = window.setInterval(() => {
    nowSeconds.value = Math.floor(Date.now() / 1000)
  }, 60_000)
  void Promise.all([
    loadPeriod(),
    loadPlatformPeriod(),
    loadSubmitLogs(),
    loadContests(),
    loadRanking(),
    loadHeatmap(),
    loadSyncTime(),
  ])
})

// PR7：KeepAlive 白名单页再次进入（距上次 >60s）才重新拉数据；首次挂载不重复请求。
useActivationRefresh(() =>
  Promise.all([
    loadPeriod(),
    loadPlatformPeriod(),
    loadSubmitLogs(),
    loadContests(),
    loadRanking(),
    loadHeatmap(),
    loadSyncTime(),
  ]),
)

onBeforeUnmount(() => {
  window.removeEventListener("storage", handleSpiderRefreshDone)
  window.clearInterval(clockTimer)
})
</script>

<style scoped>
/*
 * F3：首页右列新增「我的未完成任务」卡后，为保住 1440×900 首屏不滚动，只压缩行高/间距、不移动卡片：
 * - 页面纵向卡间距 16 → 12、列内卡间距 16 → 8（均在间距刻度内）；
 * - 排行榜行高 44 → 28（仅首页，右侧小卡场景）；
 * - 任务卡行高 40 → 26、平台明细行高 28 → 22（组件 dense/compact 变体）。
 */
.stack {
  gap: 12px;
}

.col {
  gap: 8px;
}

.rows .rank-row {
  height: 28px;
}

/* 排版补充（颜色/圆角/字体一律走公共类）：题号与题名分开、题名单行省略 */
.row .recent-problem {
  display: flex;
  align-items: center;
  gap: 8px;
}

.row .recent-problem .qid {
  flex: none;
  max-width: 55%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.row .recent-problem .qname {
  flex: 1;
  min-width: 0;
}
</style>
