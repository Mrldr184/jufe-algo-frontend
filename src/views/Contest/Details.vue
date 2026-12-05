<template>
  <div class="stack">
    <div class="cd-top">
      <router-link class="link" to="/contest">← 比赛列表</router-link>
    </div>

    <LoadingState v-if="loading && !contest" title="比赛详情" subtitle="正在加载站内榜与参赛记录" />

    <template v-else-if="errorMessage">
      <div class="grid2">
        <div class="card">
          <div class="card-h">
            <div class="card-t">站内榜</div>
          </div>
          <div class="card-b">
            <ErrorState title="站内榜加载失败" :message="errorMessage" @retry="reload" />
          </div>
        </div>
        <div class="card">
          <div class="card-h">
            <div class="card-t">我的参赛记录</div>
          </div>
          <div class="card-b">
            <ErrorState title="参赛记录加载失败" :message="errorMessage" @retry="reload" />
          </div>
        </div>
      </div>
    </template>

    <template v-else-if="contest">
      <div class="cd-head">
        <div class="cd-info">
          <div class="cd-title">
            <span class="cd-name" :title="contest.contestName">
              {{ contest.contestName || "比赛详情" }}
            </span>
            <span class="badge" :class="isEnded ? 'other' : 'ac'">
              {{ isEnded ? "已结束" : "即将开始" }}
            </span>
          </div>
          <div class="cd-meta">
            <i class="pdot" :data-platform="contest.platform" aria-hidden="true"></i>
            <span>{{ platformLabel || "未知平台" }} · {{ startTimeText }} 开始</span>
            <span v-if="relativeStartText">· {{ relativeStartText }}</span>
            <span v-if="durationText" class="muted">· {{ durationText }}</span>
          </div>
        </div>
        <div class="cd-right">
          <div v-if="countdownText" class="cd-count">
            <span>{{ isEnded ? "已结束" : "距开始" }}</span>
            <b>{{ countdownText }}</b>
          </div>
          <AppButton size="sm" :disabled="!contest.contestUrl" @click="openContest">
            在 OJ 打开 ↗
          </AppButton>
        </div>
      </div>

      <div class="grid2">
        <div class="card">
          <div class="card-h">
            <div class="card-t">站内榜</div>
            <div class="card-s">本站用户在本场的 AC / 提交</div>
            <div class="r">
              <span v-if="loading" class="spin" aria-hidden="true"></span>
              <span class="muted num">共 {{ rankingTotal }} 人</span>
            </div>
          </div>
          <div class="card-b">
            <template v-if="rankingRows.length > 0">
              <div class="tbl th cd-rank">
                <span>排名</span>
                <span>用户</span>
                <span class="num">AC</span>
                <span class="num">提交</span>
              </div>
              <router-link
                v-for="row in rankingRows"
                :key="row.userId"
                class="tbl cd-rank"
                :to="'/profile?id=' + row.userId"
                :title="`查看 ${userDisplayName(row)} 的主页`"
              >
                <span class="num">{{ rankText(row) }}</span>
                <span class="cd-user">{{ userDisplayName(row) }}</span>
                <span class="num">{{ acText(row) }}</span>
                <span class="num">{{ attemptsText(row) }}</span>
              </router-link>
              <p class="note">
                「提交」由本站抓到的逐题结果推算（通过 1 次 + AC 前错误次数 /
                未过错误次数），仅统计本站抓到的提交。
              </p>
              <p v-if="isLeetCode" class="note">
                力扣周赛公开接口仅提供官方排名，不公开单场过题明细，「AC / 提交」显示「—」。
              </p>
              <div v-if="rankingTotalPages > 1" class="pager">
                <AppButton
                  size="sm"
                  :disabled="loading || rankingPage <= 1"
                  @click="changeRankPage(rankingPage - 1)"
                >
                  上一页
                </AppButton>
                <span class="muted num">第 {{ rankingPage }} / {{ rankingTotalPages }} 页</span>
                <AppButton
                  size="sm"
                  :disabled="loading || rankingPage >= rankingTotalPages"
                  @click="changeRankPage(rankingPage + 1)"
                >
                  下一页
                </AppButton>
              </div>
            </template>
            <EmptyState
              v-else
              icon="trophy"
              :title="rankEmptyTitle"
              :description="rankEmptyDescription"
            />
          </div>
        </div>

        <div class="card">
          <div class="card-h">
            <div class="card-t">我的参赛记录</div>
          </div>
          <div class="card-b">
            <div v-if="myRecords.length > 0" class="rows">
              <div
                v-for="record in myRecords"
                :key="record.key"
                class="row"
                :title="record.titleText"
              >
                <span class="time num">{{ record.timeText }}</span>
                <span class="grow">
                  <span class="qid">{{ record.index }}</span>
                  <span class="qname"> {{ record.name }}</span>
                </span>
                <span class="badge" :class="record.badgeClass">{{ record.badgeText }}</span>
              </div>
            </div>
            <EmptyState v-else icon="inbox" title="你还没有提交" :description="myEmptyDescription">
              <AppButton v-if="contest.contestUrl" size="sm" @click="openContest">
                在 OJ 打开 ↗
              </AppButton>
            </EmptyState>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
/**
 * 比赛详情（v11 demo data-screen="contest-detail"）。
 *
 * - 数据源只有 /core/contest/ranking（contestId = 路由 :id = contests.id）：
 *   contest 拿标题/平台/原始起止时间；data 拿站内榜与「本人行」problemResults。
 * - 后端 problemResults 只对「当前请求页的用户」构建，所以这里分页把站内榜参赛者全部拉回来，
 *   既能展示完整站内榜，也能保证「我的参赛记录」拿到本人行。
 * - demo 顶部「4 场切换」属于评审专用交互壳，按约定不实现，只保留返回列表。
 * - 不新增后端字段：起止时间用 PR1 已映射的 timeRaw / endTimeRaw。
 */
import { computed, onMounted, onUnmounted, ref, watch } from "vue"
import { useRoute } from "vue-router"
import API from "@/utils/api"
import type {
  CoreContestProblemColumn,
  CoreContestProblemResult,
  CoreContestRankingData,
} from "@/utils/api"
import { useUserStore } from "@/stores/user"
import { getPlatformLabel } from "@/utils/platform"
import { DAY_MS, shanghaiDateParts } from "@/utils/date"
import AppButton from "@/components/ui/AppButton.vue"
import EmptyState from "@/components/states/EmptyState.vue"
import ErrorState from "@/components/states/ErrorState.vue"
import LoadingState from "@/components/states/LoadingState.vue"

interface ContestInfo {
  contestName: string
  platform: string
  contestUrl: string
  timeRaw: number
  endTimeRaw: number
}

interface MyContestRecord {
  key: string
  index: string
  name: string
  timeText: string
  badgeText: string
  badgeClass: string
  titleText: string
}

/** 站内榜服务端分页：每页 20 行，翻页 1 个请求（不再串行拉全量） */
const PAGE_SIZE = 20

const route = useRoute()
const userStore = useUserStore()

const contest = ref<ContestInfo | null>(null)
const rankingRows = ref<CoreContestRankingData[]>([])
const problems = ref<CoreContestProblemColumn[]>([])
const rankingTotal = ref(0)
const rankingPage = ref(1)
const loading = ref(true)
const errorMessage = ref("")
const nowSec = ref(Math.floor(Date.now() / 1000))

let requestSequence = 0
let nowTimer: ReturnType<typeof setInterval> | null = null

const currentUserId = computed(() => Number(userStore.userId) || 0)
const platformLabel = computed(() => getPlatformLabel(contest.value?.platform))
const isLeetCode = computed(() => contest.value?.platform === "LeetCode")
const rankingTotalPages = computed(() => Math.max(1, Math.ceil(rankingTotal.value / PAGE_SIZE)))

const isEnded = computed(() => {
  const start = Number(contest.value?.timeRaw || 0)
  return start <= 0 || start <= nowSec.value
})

const pad2 = (value: number): string => (value < 10 ? `0${value}` : String(value))

const shanghaiParts = (seconds: number) => shanghaiDateParts(new Date(Math.max(0, seconds) * 1000))

const formatDateTime = (timeRaw: number): string => {
  if (timeRaw <= 0) return "—"
  const parts = shanghaiParts(timeRaw)
  return `${parts.year}-${pad2(parts.month)}-${pad2(parts.day)} ${pad2(parts.hour)}:${pad2(parts.minute)}`
}

const dayGap = (seconds: number): number => {
  const target = shanghaiParts(seconds)
  const today = shanghaiParts(nowSec.value)
  return Math.round(
    (Date.UTC(target.year, target.month - 1, target.day) -
      Date.UTC(today.year, today.month - 1, today.day)) /
      DAY_MS,
  )
}

const startTimeText = computed(() => formatDateTime(Number(contest.value?.timeRaw || 0)))

/** 未开始时展示「明天 19:00 / 10 天后 14:00」，已结束按 demo 不展示相对时间 */
const relativeStartText = computed(() => {
  const start = Number(contest.value?.timeRaw || 0)
  if (start <= 0 || isEnded.value) return ""
  const gap = dayGap(start)
  const dayText = gap <= 0 ? "今天" : gap === 1 ? "明天" : gap === 2 ? "后天" : `${gap} 天后`
  const parts = shanghaiParts(start)
  return `${dayText} ${pad2(parts.hour)}:${pad2(parts.minute)}`
})

/** demo 里是「时长接口未提供」占位；后端有 endTime 时按真实时长展示 */
const durationText = computed(() => {
  const start = Number(contest.value?.timeRaw || 0)
  const end = Number(contest.value?.endTimeRaw || 0)
  if (start <= 0) return ""
  if (end <= start) return "时长未提供"
  const minutes = Math.max(1, Math.round((end - start) / 60))
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  if (hours > 0) return rest > 0 ? `时长 ${hours} 小时 ${rest} 分` : `时长 ${hours} 小时`
  return `时长 ${minutes} 分钟`
})

const formatCountdown = (diffSeconds: number): string => {
  const diff = Math.max(0, Math.floor(diffSeconds))
  const days = Math.floor(diff / 86400)
  const hours = Math.floor((diff % 86400) / 3600)
  const minutes = Math.floor((diff % 3600) / 60)
  if (days > 0) return hours > 0 ? `${days} 天 ${hours} 小时` : `${days} 天`
  if (hours > 0) return `${hours} 小时`
  return `${Math.max(1, minutes)} 分钟`
}

const countdownText = computed(() => {
  const start = Number(contest.value?.timeRaw || 0)
  if (start <= 0) return ""
  if (!isEnded.value) return formatCountdown(start - nowSec.value)
  const end = Number(contest.value?.endTimeRaw || 0)
  const reference = end > 0 && end <= nowSec.value ? end : start
  const diff = Math.max(0, nowSec.value - reference)
  const days = Math.floor(diff / 86400)
  if (days > 0) return `${days} 天前`
  const hours = Math.floor(diff / 3600)
  if (hours > 0) return `${hours} 小时前`
  return `${Math.max(1, Math.floor(diff / 60))} 分钟前`
})

const userDisplayName = (row: CoreContestRankingData): string =>
  row.name || row.username || `用户 ${row.userId}`

const rankText = (row: CoreContestRankingData): string => {
  const rank = Number(row.rank) || 0
  return rank > 0 ? String(rank) : "—"
}

const acText = (row: CoreContestRankingData): string => {
  if (isLeetCode.value) return "—"
  return String(Number(row.acCount) || 0)
}

/**
 * 「提交」列后端没有字段，按逐题结果推算尝试次数：
 * 赛时 AC = 1 + AC 前错误次数；赛时未过 = 错误次数；赛后补题 = 错误次数 + 1 次通过。
 */
const attemptsOf = (row: CoreContestRankingData): number => {
  let total = 0
  for (const result of row.problemResults || []) {
    const wrongBeforeAc = Math.max(0, Number(result.wrongBeforeAc) || 0)
    const wrongAttempts = Math.max(0, Number(result.wrongAttempts) || 0)
    if (result.status === "contest_ac") total += 1 + wrongBeforeAc
    else if (result.status === "contest_failed") total += wrongAttempts
    else if (result.status === "upsolve_ac") total += wrongAttempts + 1
  }
  return total
}

const attemptsText = (row: CoreContestRankingData): string =>
  isLeetCode.value ? "—" : String(attemptsOf(row))

const myRow = computed<CoreContestRankingData | null>(
  () => rankingRows.value.find((row) => Number(row.userId) === currentUserId.value) || null,
)

const compareProblemKey = (left: string, right: string): number =>
  left.localeCompare(right, "en", { numeric: true, sensitivity: "base" })

/** 我的参赛记录 = 本人行 problemResults × 题目列，按题号排序 */
const myRecords = computed<MyContestRecord[]>(() => {
  const row = myRow.value
  if (!row) return []
  const resultByKey = new Map<string, CoreContestProblemResult>()
  for (const result of row.problemResults || []) {
    resultByKey.set(result.problemKey, result)
  }
  const records: MyContestRecord[] = []
  for (const problem of problems.value) {
    const result = resultByKey.get(problem.problemKey)
    if (!result || !result.status || result.status === "none") continue
    const index = problem.index || problem.problemKey || result.problemKey
    const name = problem.name || problem.problemKey
    const wrongAttempts = Math.max(0, Number(result.wrongAttempts) || 0)
    if (result.status === "contest_ac") {
      const minute = Math.max(0, Number(result.acceptedMinute) || 0)
      const wrongBeforeAc = Math.max(0, Number(result.wrongBeforeAc) || 0)
      records.push({
        key: problem.problemKey,
        index,
        name,
        timeText: minute > 0 ? `${minute}分` : "开赛",
        badgeText: "AC",
        badgeClass: "ac",
        titleText: `${name}：赛时第 ${minute} 分钟 AC${wrongBeforeAc > 0 ? `，AC 前错误 ${wrongBeforeAc} 次` : ""}`,
      })
    } else if (result.status === "contest_failed") {
      records.push({
        key: problem.problemKey,
        index,
        name,
        timeText: wrongAttempts > 0 ? `WA${wrongAttempts}` : "—",
        badgeText: "未过",
        badgeClass: "wa",
        titleText: `${name}：赛时未通过${wrongAttempts > 0 ? `，错误提交 ${wrongAttempts} 次` : ""}`,
      })
    } else if (result.status === "upsolve_ac") {
      records.push({
        key: problem.problemKey,
        index,
        name,
        timeText: wrongAttempts > 0 ? `WA${wrongAttempts}` : "赛后",
        badgeText: "补题",
        badgeClass: "other",
        titleText: `${name}：赛后补题通过${wrongAttempts > 0 ? `，补题前错误 ${wrongAttempts} 次` : ""}`,
      })
    }
  }
  records.sort(
    (left, right) =>
      compareProblemKey(left.index, right.index) || compareProblemKey(left.key, right.key),
  )
  return records
})

const rankEmptyTitle = computed(() => (isEnded.value ? "暂无站内榜数据" : "比赛还没开始"))

const rankEmptyDescription = computed(() =>
  isEnded.value ? "本站还没有用户参加这场比赛。" : "结束后生成站内榜。",
)

const myEmptyDescription = computed(() => {
  if (isLeetCode.value) return "力扣周赛只同步官方排名，不提供逐题明细。"
  return isEnded.value ? "这场比赛没有你的提交记录。" : "开赛后在 OJ 提交，会自动同步到这里。"
})

const openContest = (): void => {
  const url = contest.value?.contestUrl || ""
  if (url) window.open(url, "_blank", "noopener,noreferrer")
}

/**
 * 站内榜（服务端分页）：只请求当前页，1 次请求/页；problems/contest 元信息随每页响应返回。
 * 旧实现「循环拉最多 40 页、2000 名参赛者全进 DOM」已删除。
 */
const loadRanking = async (targetPage = rankingPage.value): Promise<void> => {
  const sequence = ++requestSequence
  loading.value = true
  errorMessage.value = ""
  try {
    const response = await API.core.contest.ranking({
      contestId: String(route.params.id || ""),
      limit: PAGE_SIZE,
      offset: (Math.max(1, targetPage) - 1) * PAGE_SIZE,
    })
    if (sequence !== requestSequence) return
    if (!response.success) {
      errorMessage.value = response.message || "获取比赛排名失败"
      return
    }
    rankingRows.value = response.data.data || []
    rankingTotal.value = Math.max(0, Number(response.data.total) || 0)
    problems.value = response.data.problems || []
    contest.value = {
      contestName: response.data.contest.contestName || "",
      platform: response.data.contest.platform || "",
      contestUrl: response.data.contest.contestUrl || "",
      timeRaw: Number(response.data.contest.timeRaw || 0),
      endTimeRaw: Number(response.data.contest.endTimeRaw || 0),
    }
    rankingPage.value = Math.max(1, targetPage)
    const totalPages = Math.max(1, Math.ceil(rankingTotal.value / PAGE_SIZE))
    if (rankingPage.value > totalPages) {
      rankingPage.value = totalPages
      await loadRanking(rankingPage.value)
    }
  } finally {
    if (sequence === requestSequence) loading.value = false
  }
}

/** 站内榜翻页：1 个请求/页；loading 中禁用连点 */
const changeRankPage = (next: number): void => {
  if (loading.value) return
  const target = Math.min(Math.max(1, next), rankingTotalPages.value)
  if (target === rankingPage.value) return
  void loadRanking(target)
}

const reload = (): void => {
  void loadRanking(rankingPage.value)
}

watch(
  () => route.params.id,
  () => {
    contest.value = null
    rankingRows.value = []
    problems.value = []
    rankingTotal.value = 0
    rankingPage.value = 1
    void loadRanking(1)
  },
  { immediate: true },
)

onMounted(() => {
  nowTimer = setInterval(() => {
    nowSec.value = Math.floor(Date.now() / 1000)
  }, 30_000)
})

onUnmounted(() => {
  if (nowTimer) clearInterval(nowTimer)
})
</script>

<style scoped>
.pager {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 12px;
  padding-top: 12px;
}

/* 长比赛名在标题区换行，不撑出卡片 */
.cd-name {
  overflow-wrap: anywhere;
}

.cd-info {
  min-width: 0;
}

/* 站内榜 4 列网格：行高 40（demo），列宽与 demo 一致 */
.cd-rank {
  grid-template-columns: 48px minmax(0, 1fr) 80px 80px;
  height: 40px;
}

.cd-user {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

@media (max-width: 640px) {
  .cd-info {
    width: 100%;
  }
}

@media (max-width: 480px) {
  .cd-rank {
    grid-template-columns: 40px minmax(0, 1fr) 56px 56px;
    gap: 8px;
  }
}
</style>
