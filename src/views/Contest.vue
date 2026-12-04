<template>
  <div class="stack">
    <div class="seg-tabs" role="tablist" aria-label="比赛筛选">
      <button
        v-for="filter in FILTERS"
        :key="filter.key"
        type="button"
        class="t"
        role="tab"
        :aria-selected="activeFilter === filter.key"
        :class="{ on: activeFilter === filter.key }"
        @click="selectFilter(filter.key)"
      >
        {{ filter.label }}
      </button>
    </div>

    <LoadingState v-if="loading" :title="cardTitle" subtitle="正在加载比赛列表" />

    <div v-else-if="errorMessage" class="card">
      <div class="card-h">
        <div class="card-t">{{ cardTitle }}</div>
      </div>
      <div class="card-b">
        <ErrorState title="比赛列表加载失败" :message="errorMessage" @retry="reload" />
      </div>
    </div>

    <div v-else class="card">
      <div class="card-h">
        <div class="card-t">{{ cardTitle }}</div>
        <div class="card-s">{{ sortedRows.length }} 场</div>
      </div>
      <div class="card-b">
        <template v-if="sortedRows.length > 0">
          <div class="tbl th ctrow">
            <span>比赛</span>
            <span class="hide-640">平台</span>
            <span>开始时间</span>
            <span>状态</span>
            <span class="hide-640"></span>
          </div>
          <router-link
            v-for="row in sortedRows"
            :key="row.id"
            class="tbl ctrow"
            :to="'/contest/' + row.id"
            :title="row.contestName"
          >
            <span class="ct-name">{{ row.contestName || "未命名比赛" }}</span>
            <span class="hide-640">{{ getPlatformLabel(row.platform) || "未知平台" }}</span>
            <span class="num ct-time">
              <template v-if="hasStartTime(row)">
                <span class="hide-640">{{ formatYear(row.timeRaw) }}-</span
                >{{ formatMonthDayTime(row.timeRaw) }}
                <span v-if="!isEnded(row)" class="muted">{{ relativeDayText(row) }}</span>
              </template>
              <template v-else>—</template>
            </span>
            <span>
              <span class="badge" :class="isEnded(row) ? 'other' : 'ac'">
                {{ isEnded(row) ? "已结束" : "即将开始" }}
              </span>
            </span>
            <span class="link hide-640">详情 →</span>
          </router-link>
        </template>
        <EmptyState
          v-else
          icon="trophy"
          :title="emptyState.title"
          :description="emptyState.description"
        />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * 比赛列表（v11 demo data-screen="contest"）。
 *
 * - 4 筛选：全部 / 即将开始 / 已结束 / 我参加的；前三个在同一份「全站比赛」数据上按 timeRaw 过滤。
 * - 后端 /core/contest/list 固定 time DESC，且没有「按状态筛选」参数，因此一次拉全量（50/页，最多 40 页）
 *   后在前端筛选 + 排序，才能满足「即将开始正序在前、已结束倒序在后」与准确的「N 场」计数。
 * - 「我参加的」用 userId=该用户单独请求（后端语义：该用户参加过的比赛）。
 * - /contest?id=<userId> 沿用公共主页「参加的比赛」入口：标题与数据源都用该用户。
 */
import { computed, onMounted, onUnmounted, ref, watch } from "vue"
import { useRoute } from "vue-router"
import type { CoreContestListData } from "@/utils/api"
import API from "@/utils/api"
import { useUserStore } from "@/stores/user"
import { getPlatformLabel } from "@/utils/platform"
import { DAY_MS, shanghaiDateParts } from "@/utils/date"
import { MAX_PAGE_FETCH, isLastPage, mergePageItems } from "@/utils/pagination"
import EmptyState from "@/components/states/EmptyState.vue"
import ErrorState from "@/components/states/ErrorState.vue"
import LoadingState from "@/components/states/LoadingState.vue"
import { useActivationRefresh } from "@/utils/activationRefresh"

defineOptions({ name: "Contest" })

type ContestRow = CoreContestListData
type ContestFilter = "all" | "up" | "end" | "mine"

/** 分页拉取大小 / 最多页数（40 页 = 2000 条，防止后端异常时死循环） */
const PAGE_SIZE = 50
const FETCH_MAX_PAGES = Math.min(MAX_PAGE_FETCH, 40)

const FILTERS: ReadonlyArray<{ key: ContestFilter; label: string }> = [
  { key: "all", label: "全部" },
  { key: "up", label: "即将开始" },
  { key: "end", label: "已结束" },
  { key: "mine", label: "我参加的" },
]

const route = useRoute()
const userStore = useUserStore()

const activeFilter = ref<ContestFilter>("all")
/** 公共主页「参加的比赛」入口带的 userId；0 表示当前登录用户 */
const viewUserId = ref(0)
const viewUserName = ref("")

const allRows = ref<ContestRow[]>([])
const allLoaded = ref(false)
const mineRows = ref<ContestRow[]>([])
const mineRowsOwner = ref(0)

const loading = ref(true)
const errorMessage = ref("")
const nowSec = ref(Math.floor(Date.now() / 1000))

let requestSequence = 0
let nowTimer: ReturnType<typeof setInterval> | null = null

const currentUserId = computed(() => Number(userStore.userId) || 0)

const cardTitle = computed(() => {
  if (activeFilter.value === "mine" && viewUserId.value > 0) {
    return `${viewUserName.value || "该用户"}参加的比赛`
  }
  return "所有比赛"
})

const isEnded = (row: ContestRow): boolean => {
  const start = Number(row.timeRaw || 0)
  return start <= 0 || start <= nowSec.value
}

const hasStartTime = (row: ContestRow): boolean => Number(row.timeRaw || 0) > 0

const filteredRows = computed<ContestRow[]>(() => {
  if (activeFilter.value === "mine") return mineRows.value
  if (activeFilter.value === "all") return allRows.value
  const wantEnded = activeFilter.value === "end"
  return allRows.value.filter((row) => isEnded(row) === wantEnded)
})

const sortedRows = computed<ContestRow[]>(() => {
  return [...filteredRows.value].sort((left, right) => {
    const leftEnded = isEnded(left)
    const rightEnded = isEnded(right)
    if (leftEnded !== rightEnded) return leftEnded ? 1 : -1
    const leftStart = Number(left.timeRaw || 0)
    const rightStart = Number(right.timeRaw || 0)
    return leftEnded ? rightStart - leftStart : leftStart - rightStart
  })
})

const emptyState = computed<{ title: string; description: string }>(() => {
  switch (activeFilter.value) {
    case "up":
      return {
        title: "没有即将开始的比赛",
        description: "过几天再来看看，或切到「已结束」回顾往期比赛。",
      }
    case "end":
      return { title: "没有已结束的比赛", description: "等 OJ 抓取到比赛记录后会显示在这里。" }
    case "mine": {
      if (viewUserId.value > 0 && viewUserId.value !== currentUserId.value) {
        return {
          title: `${viewUserName.value || "该用户"}还没有参加过比赛`,
          description: "只展示该用户在本站同步到的比赛记录。",
        }
      }
      return {
        title: "你还没有参加过比赛",
        description: "绑定 OJ 账号后，参加过的比赛会自动同步到这里。",
      }
    }
    default:
      return { title: "还没有比赛数据", description: "等 OJ 抓取到比赛记录后会显示在这里。" }
  }
})

const pad2 = (value: number): string => (value < 10 ? `0${value}` : String(value))

const shanghaiParts = (seconds: number) => shanghaiDateParts(new Date(Math.max(0, seconds) * 1000))

const formatYear = (timeRaw?: number): string => String(shanghaiParts(Number(timeRaw || 0)).year)

const formatMonthDayTime = (timeRaw?: number): string => {
  const parts = shanghaiParts(Number(timeRaw || 0))
  return `${pad2(parts.month)}-${pad2(parts.day)} ${pad2(parts.hour)}:${pad2(parts.minute)}`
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

const relativeDayText = (row: ContestRow): string => {
  const start = Number(row.timeRaw || 0)
  if (start <= 0) return ""
  const gap = dayGap(start)
  if (gap <= 0) return "今天"
  if (gap === 1) return "明天"
  if (gap === 2) return "后天"
  return `${gap} 天后`
}

interface ContestFetchResult {
  rows: ContestRow[]
  message: string
}

const fetchContestRows = async (userId: number): Promise<ContestFetchResult> => {
  const pages: ContestRow[][] = []
  let total = 0
  let received = 0
  for (let page = 0; page < FETCH_MAX_PAGES; page += 1) {
    const response = await API.core.contest.list({
      limit: PAGE_SIZE,
      offset: page * PAGE_SIZE,
      userId,
    })
    if (!response.success) {
      return { rows: [], message: response.message || "获取比赛列表失败" }
    }
    if (page === 0) total = Number(response.data.total) || 0
    const pageRows = (response.data.data || []) as ContestRow[]
    if (pageRows.length === 0) break
    pages.push(pageRows)
    received += pageRows.length
    if (isLastPage(pageRows.length, PAGE_SIZE)) break
    if (total > 0 && received >= total) break
  }
  return { rows: mergePageItems(pages, (item) => item.id), message: "" }
}

const ensureCurrentData = async (force = false): Promise<void> => {
  const sequence = ++requestSequence
  const isMine = activeFilter.value === "mine"
  const owner = isMine ? viewUserId.value || currentUserId.value : -1
  const cached = isMine ? mineRowsOwner.value === owner && !force : allLoaded.value && !force
  if (cached) {
    loading.value = false
    errorMessage.value = ""
    return
  }
  if (isMine && owner <= 0) {
    loading.value = false
    errorMessage.value = "登录状态异常，请刷新页面后重试"
    return
  }
  loading.value = true
  errorMessage.value = ""
  const result = await fetchContestRows(owner)
  if (sequence !== requestSequence) return
  if (result.message) {
    loading.value = false
    errorMessage.value = result.message
    return
  }
  if (isMine) {
    mineRows.value = result.rows
    mineRowsOwner.value = owner
  } else {
    allRows.value = result.rows
    allLoaded.value = true
  }
  loading.value = false
}

const selectFilter = (key: ContestFilter): void => {
  if (activeFilter.value === key) return
  activeFilter.value = key
  void ensureCurrentData()
}

const reload = (): void => {
  void ensureCurrentData(true)
}

const loadViewUser = async (): Promise<void> => {
  const id = viewUserId.value
  if (!id) return
  if (id === currentUserId.value) {
    viewUserName.value = userStore.info?.name || ""
    return
  }
  const response = await API.user.profile.getById(id)
  if (response.success) {
    viewUserName.value = response.data.name || response.data.username || ""
  }
}

const applyRoute = (): void => {
  const raw = Number(route.query.id)
  viewUserId.value = Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : 0
  viewUserName.value = ""
  activeFilter.value = viewUserId.value > 0 ? "mine" : "all"
  allRows.value = []
  allLoaded.value = false
  mineRows.value = []
  mineRowsOwner.value = 0
  errorMessage.value = ""
  if (viewUserId.value > 0) void loadViewUser()
  void ensureCurrentData(true)
}

watch(() => route.query.id, applyRoute, { immediate: true })

onMounted(() => {
  nowTimer = setInterval(() => {
    nowSec.value = Math.floor(Date.now() / 1000)
  }, 30_000)
})

// PR7：再次进入时重新应用当前 query 并刷新列表（沿用页面原有加载入口 applyRoute）。
useActivationRefresh(() => applyRoute())

onUnmounted(() => {
  if (nowTimer) clearInterval(nowTimer)
})
</script>

<style scoped>
/* 名称列单行省略（数值 / 时间列不省略），长比赛名不撑破表格 */
.ct-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ct-time {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
