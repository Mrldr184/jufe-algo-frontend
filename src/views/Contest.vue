<template>
  <div class="stack">
    <!-- 顶部双 Tab：赛程（新 contest_calendar）/ 我参加的（旧 contests） -->
    <div class="seg-tabs" role="tablist" aria-label="比赛视图">
      <button
        v-for="tab in TOP_TABS"
        :key="tab.key"
        type="button"
        class="t"
        role="tab"
        :aria-selected="activeTab === tab.key"
        :class="{ on: activeTab === tab.key }"
        @click="switchTab(tab.key)"
      >
        {{ tab.label }}
      </button>
    </div>

    <!-- ============================ 赛程 ============================ -->
    <template v-if="activeTab === 'calendar'">
      <div class="contest-filters">
        <div class="seg-tabs" role="tablist" aria-label="赛程状态">
          <button
            v-for="item in PHASE_TABS"
            :key="item.key"
            type="button"
            class="t"
            role="tab"
            :aria-selected="calPhase === item.key"
            :class="{ on: calPhase === item.key }"
            @click="switchPhase(item.key)"
          >
            {{ item.label }}
          </button>
        </div>
        <div class="contest-platform">
          <label class="lb" for="contest-platform-filter">平台</label>
          <select
            id="contest-platform-filter"
            v-model="calPlatform"
            class="inp contest-select"
            name="platform"
            aria-label="平台筛选"
            @change="applyPlatform"
          >
            <option value="">全部平台</option>
            <option v-for="item in PLATFORM_ORDER" :key="item" :value="item">
              {{ getPlatformLabel(item) }}
            </option>
          </select>
        </div>
        <AppButton size="sm" class="contest-refresh" :disabled="calLoading" @click="loadCalendar">
          刷新
        </AppButton>
      </div>

      <LoadingState v-if="calLoading && !calLoaded" title="赛程" subtitle="正在加载各平台赛程" />
      <div v-else class="card">
        <div class="card-h">
          <div class="card-t">赛程</div>
          <div class="card-s">{{ calSyncedText }}</div>
          <div class="r">
            <span v-if="calLoading" class="spin" aria-hidden="true"></span>
            <span class="muted num">共 {{ calTotal }} 场</span>
          </div>
        </div>
        <div class="card-b">
          <ErrorState
            v-if="calError"
            title="赛程加载失败"
            :message="calError"
            @retry="loadCalendar"
          />
          <template v-if="calRows.length > 0">
            <div class="tbl th ctrow">
              <span>比赛</span>
              <span class="hide-640">平台</span>
              <span>开始时间</span>
              <span>状态</span>
              <span class="hide-640">外链</span>
            </div>
            <a
              v-for="row in calRows"
              :key="'cal-' + row.id"
              class="tbl ctrow contest-link"
              :href="safeExternalUrl(row.url) || undefined"
              target="_blank"
              rel="noopener noreferrer"
              :title="row.title"
              @click="onCalendarRowClick($event, row)"
            >
              <span class="ct-name">{{ row.title || "未命名比赛" }}</span>
              <span class="hide-640">{{ getPlatformLabel(row.platform) || "未知平台" }}</span>
              <span class="num ct-time">
                <span>{{ formatContestTime(row.startAt) }}</span>
                <span v-if="row.phase === 'ongoing'" class="muted ct-extra">
                  剩余 {{ countdownText(row.endAt - nowSec) }}
                </span>
                <span v-else-if="row.phase === 'upcoming'" class="muted ct-extra">
                  {{ relativeDayText(row.startAt) }}
                </span>
              </span>
              <span>
                <span class="badge" :class="phaseMeta(row.phase).badge">
                  {{ phaseMeta(row.phase).text }}
                </span>
              </span>
              <span class="link hide-640">{{
                safeExternalUrl(row.url) ? "在 OJ 打开 ↗" : "暂无外链"
              }}</span>
            </a>
            <div v-if="calTotalPages > 1" class="pager">
              <AppButton
                size="sm"
                :disabled="calLoading || calPage <= 1"
                @click="changeCalPage(calPage - 1)"
              >
                上一页
              </AppButton>
              <span class="muted num">第 {{ calPage }} / {{ calTotalPages }} 页</span>
              <AppButton
                size="sm"
                :disabled="calLoading || calPage >= calTotalPages"
                @click="changeCalPage(calPage + 1)"
              >
                下一页
              </AppButton>
            </div>
          </template>
          <EmptyState
            v-else-if="calLoaded"
            icon="trophy"
            :title="calEmpty.title"
            :description="calEmpty.description"
          >
            <AppButton size="sm" @click="loadCalendar">刷新</AppButton>
          </EmptyState>
        </div>
      </div>
    </template>

    <!-- ========================== 我参加的 ========================== -->
    <template v-else>
      <div class="contest-filters">
        <div v-if="viewUserId <= 0" class="seg-tabs" role="tablist" aria-label="参赛范围">
          <button
            v-for="item in MINE_SCOPES"
            :key="item.key"
            type="button"
            class="t"
            role="tab"
            :aria-selected="mineScope === item.key"
            :class="{ on: mineScope === item.key }"
            @click="switchMineScope(item.key)"
          >
            {{ item.label }}
          </button>
        </div>
        <AppButton size="sm" class="contest-refresh" :disabled="mineLoading" @click="loadMine">
          刷新
        </AppButton>
      </div>

      <LoadingState
        v-if="mineLoading && !mineLoaded"
        :title="mineTitle"
        subtitle="正在加载参赛记录"
      />
      <div v-else class="card">
        <div class="card-h">
          <div class="card-t">{{ mineTitle }}</div>
          <div class="card-s">{{ mineSubtitle }}</div>
          <div class="r">
            <span v-if="mineLoading" class="spin" aria-hidden="true"></span>
            <span class="muted num">共 {{ mineTotal }} 场</span>
          </div>
        </div>
        <div class="card-b">
          <ErrorState
            v-if="mineError"
            title="比赛列表加载失败"
            :message="mineError"
            @retry="loadMine"
          />
          <template v-if="mineRows.length > 0">
            <div class="tbl th ctrow">
              <span>比赛</span>
              <span class="hide-640">平台</span>
              <span>开始时间</span>
              <span>状态</span>
              <span class="hide-640"></span>
            </div>
            <router-link
              v-for="row in mineRows"
              :key="'mine-' + row.id"
              class="tbl ctrow contest-link"
              :to="'/contest/' + row.id"
              :title="row.contestName"
            >
              <span class="ct-name">{{ row.contestName || "未命名比赛" }}</span>
              <span class="hide-640">{{ getPlatformLabel(row.platform) || "未知平台" }}</span>
              <span class="num ct-time">
                <span>{{ formatContestTime(Number(row.timeRaw) || 0) }}</span>
                <span v-if="!isEnded(row)" class="muted ct-extra">
                  {{ relativeDayText(Number(row.timeRaw) || 0) }}
                </span>
              </span>
              <span>
                <span class="badge" :class="isEnded(row) ? 'other' : 'ac'">
                  {{ isEnded(row) ? "已结束" : "即将开始" }}
                </span>
              </span>
              <span class="link hide-640">详情 →</span>
            </router-link>
            <div v-if="mineTotalPages > 1" class="pager">
              <AppButton
                size="sm"
                :disabled="mineLoading || minePage <= 1"
                @click="changeMinePage(minePage - 1)"
              >
                上一页
              </AppButton>
              <span class="muted num">第 {{ minePage }} / {{ mineTotalPages }} 页</span>
              <AppButton
                size="sm"
                :disabled="mineLoading || minePage >= mineTotalPages"
                @click="changeMinePage(minePage + 1)"
              >
                下一页
              </AppButton>
            </div>
          </template>
          <EmptyState
            v-else-if="mineLoaded"
            icon="trophy"
            :title="mineEmpty.title"
            :description="mineEmpty.description"
          >
            <AppButton size="sm" @click="goMatchIOJ">去绑定 OJ</AppButton>
          </EmptyState>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
/**
 * 比赛页（11 F-3，v1 定稿）：
 * - 顶部两 Tab：「赛程」只读新接口 GET /core/contest/calendar（contest_calendar 平台赛程，
 *   phase 由服务端按当前时间计算，前端不自行推算），默认「即将开始」；「我参加的」走旧
 *   GET /core/contest/list（contests 参赛记录），保留「全部 / 我参加的」语义与 /contest?id= 深链。
 * - 两 Tab 均服务端分页：每页 20 条、切 phase/平台/翻页各 1 个请求，DOM 行数 = pageSize；
 *   不再「探总数 + 串行拉 40 页」也不再把 2000 行塞进 DOM。
 * - 赛程行只打开平台外链（新窗口）；我参加的行走站内 /contest/:id 详情。
 * - 抓取失败不隐藏旧数据：有数据时保留行 + 卡内错误条/重试；无数据时整卡错误态。
 */
import { computed, onMounted, onUnmounted, ref, watch } from "vue"
import { useRoute, useRouter } from "vue-router"
import type {
  ContestCalendarPhase,
  CoreContestCalendarItem,
  CoreContestListData,
} from "@/utils/api"
import API from "@/utils/api"
import { useUserStore } from "@/stores/user"
import { getPlatformLabel, PLATFORM_ORDER } from "@/utils/platform"
import { DAY_MS, shanghaiDateParts } from "@/utils/date"
import AppButton from "@/components/ui/AppButton.vue"
import EmptyState from "@/components/states/EmptyState.vue"
import ErrorState from "@/components/states/ErrorState.vue"
import LoadingState from "@/components/states/LoadingState.vue"
import { useActivationRefresh } from "@/utils/activationRefresh"

defineOptions({ name: "Contest" })

type TopTab = "calendar" | "mine"
type PhaseFilter = Exclude<ContestCalendarPhase, "all">
type MineScope = "all" | "mine"

const TOP_TABS: ReadonlyArray<{ key: TopTab; label: string }> = [
  { key: "calendar", label: "赛程" },
  { key: "mine", label: "我参加的" },
]
const PHASE_TABS: ReadonlyArray<{ key: PhaseFilter; label: string }> = [
  { key: "ongoing", label: "进行中" },
  { key: "upcoming", label: "即将开始" },
  { key: "finished", label: "已结束" },
]
const MINE_SCOPES: ReadonlyArray<{ key: MineScope; label: string }> = [
  { key: "all", label: "全部" },
  { key: "mine", label: "我参加的" },
]

const PAGE_SIZE = 20

const route = useRoute()
const router = useRouter()
const userStore = useUserStore()

const currentUserId = computed(() => Number(userStore.userId) || 0)
const nowSec = ref(Math.floor(Date.now() / 1000))
let nowTimer: ReturnType<typeof setInterval> | null = null
/** 单请求 token：切 Tab / phase / 平台 / 翻页都会失效旧响应，避免串视图覆盖 */
let requestToken = 0

const activeTab = ref<TopTab>("calendar")
/** 公共主页「参加的比赛」入口带的 userId（/contest?id=<userId>）；0 表示当前登录用户 */
const viewUserId = ref(0)
const viewUserName = ref("")

/* ---------------- 赛程 ---------------- */
const calPhase = ref<PhaseFilter>("upcoming")
const calPlatform = ref("")
const calRows = ref<CoreContestCalendarItem[]>([])
const calTotal = ref(0)
const calPage = ref(1)
const calLastSyncedAt = ref(0)
const calLoading = ref(false)
const calLoaded = ref(false)
const calError = ref("")
const calTotalPages = computed(() => Math.max(1, Math.ceil(calTotal.value / PAGE_SIZE)))

/* ---------------- 我参加的 ---------------- */
const mineScope = ref<MineScope>("mine")
const mineRows = ref<CoreContestListData[]>([])
const mineTotal = ref(0)
const minePage = ref(1)
const mineLoading = ref(false)
const mineLoaded = ref(false)
const mineError = ref("")
const mineTotalPages = computed(() => Math.max(1, Math.ceil(mineTotal.value / PAGE_SIZE)))

/* ---------------- 格式化 ---------------- */
const pad2 = (value: number): string => (value < 10 ? "0" + String(value) : String(value))
const shanghaiParts = (seconds: number) => shanghaiDateParts(new Date(Math.max(0, seconds) * 1000))

/** MM-DD HH:mm；非今年补年份 */
const formatContestTime = (seconds: number): string => {
  if (!Number.isFinite(seconds) || seconds <= 0) return "—"
  const parts = shanghaiParts(seconds)
  const nowParts = shanghaiParts(nowSec.value)
  const yearText = parts.year !== nowParts.year ? String(parts.year) + "-" : ""
  return (
    yearText +
    pad2(parts.month) +
    "-" +
    pad2(parts.day) +
    " " +
    pad2(parts.hour) +
    ":" +
    pad2(parts.minute)
  )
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

/** 即将开始的相对日：今天 / 明天 / 后天 / N 天后 */
const relativeDayText = (seconds: number): string => {
  if (seconds <= 0) return ""
  const gap = dayGap(seconds)
  if (gap <= 0) return "今天"
  if (gap === 1) return "明天"
  if (gap === 2) return "后天"
  return String(gap) + " 天后"
}

/** 进行中剩余时间：X 天 X 小时 / X 小时 / X 分钟 */
const countdownText = (diffSeconds: number): string => {
  const diff = Math.max(0, Math.floor(diffSeconds))
  const days = Math.floor(diff / 86400)
  const hours = Math.floor((diff % 86400) / 3600)
  const minutes = Math.floor((diff % 3600) / 60)
  if (days > 0)
    return hours > 0 ? String(days) + " 天 " + String(hours) + " 小时" : String(days) + " 天"
  if (hours > 0)
    return minutes > 0
      ? String(hours) + " 小时 " + String(minutes) + " 分"
      : String(hours) + " 小时"
  return String(Math.max(1, minutes)) + " 分钟"
}

/** 赛程 phase（服务端值）→ 文案/徽章；未知值原样标注，不隐藏 */
const phaseMeta = (phase: string): { text: string; badge: string } => {
  switch (String(phase || "")) {
    case "ongoing":
      return { text: "进行中", badge: "ac" }
    case "upcoming":
      return { text: "即将开始", badge: "ac" }
    case "finished":
      return { text: "已结束", badge: "other" }
    default:
      return { text: String(phase || "未知"), badge: "other" }
  }
}

const safeExternalUrl = (url: string): string => {
  const value = String(url || "").trim()
  return /^https?:\/\//i.test(value) ? value : ""
}

const onCalendarRowClick = (event: Event, row: CoreContestCalendarItem): void => {
  if (safeExternalUrl(row.url)) return
  event.preventDefault()
}

/** 数据同步时间：lastSyncedAt 为 0 表示尚未同步 */
const calSyncedText = computed(() => {
  const syncedAt = calLastSyncedAt.value
  if (syncedAt <= 0) return "尚未同步"
  const diff = Math.max(0, nowSec.value - syncedAt)
  if (diff < 60) return "数据同步于刚刚"
  if (diff < 3600) return "数据同步于 " + String(Math.floor(diff / 60)) + " 分钟前"
  if (diff < 86400) return "数据同步于 " + String(Math.floor(diff / 3600)) + " 小时前"
  return "数据同步于 " + formatContestTime(syncedAt)
})

const calEmpty = computed<{ title: string; description: string }>(() => {
  // 空态按服务端数据区分：从未同步 = 抓取尚未跑过；已同步但无数据 = 当前筛选暂无比赛
  if (calLastSyncedAt.value <= 0) {
    return {
      title: "赛程同步中，请稍后再来",
      description: "后台正在抓取各平台赛程，稍后刷新即可看到。",
    }
  }
  return {
    title: "暂无比赛",
    description: "当前筛选条件下没有比赛，试试切换状态或平台。",
  }
})

/* ---------------- 我参加的：标题 / 空态 ---------------- */
const mineTitle = computed(() => {
  if (viewUserId.value > 0 && viewUserId.value !== currentUserId.value) {
    return (viewUserName.value || "该用户") + "参加的比赛"
  }
  if (mineScope.value === "all" && viewUserId.value <= 0) return "所有比赛"
  return "我参加的比赛"
})

const mineSubtitle = computed(() =>
  mineScope.value === "all" && viewUserId.value <= 0 ? "全站比赛记录" : "本站同步的参赛记录",
)

const mineEmpty = computed<{ title: string; description: string }>(() => {
  if (viewUserId.value > 0 && viewUserId.value !== currentUserId.value) {
    return {
      title: (viewUserName.value || "该用户") + "还没有参加过比赛",
      description: "只展示该用户在本站同步到的比赛记录。",
    }
  }
  if (mineScope.value === "all") {
    return { title: "还没有比赛数据", description: "等 OJ 抓取到比赛记录后会显示在这里。" }
  }
  return {
    title: "你还没有参加过比赛",
    description: "绑定 OJ 账号并同步后，参加过的比赛会自动出现在这里。",
  }
})

const isEnded = (row: CoreContestListData): boolean => {
  const start = Number(row.timeRaw || 0)
  return start <= 0 || start <= nowSec.value
}

/* ---------------- 加载：赛程（1 请求/页） ---------------- */
const loadCalendar = async (): Promise<void> => {
  const token = ++requestToken
  calLoading.value = true
  calError.value = ""
  try {
    const response = await API.core.contest.calendar({
      phase: calPhase.value,
      platform: calPlatform.value,
      limit: PAGE_SIZE,
      offset: (calPage.value - 1) * PAGE_SIZE,
    })
    if (token !== requestToken) return
    if (!response.success) {
      calError.value = response.message || "获取赛程失败"
      return
    }
    const data = response.data.data
    calRows.value = data.items
    calTotal.value = data.total
    calLastSyncedAt.value = data.lastSyncedAt
    calLoaded.value = true
    // 数据缩水导致当前页越界时回退到最后一页（分享链接陈旧等）
    const totalPages = Math.max(1, Math.ceil(calTotal.value / PAGE_SIZE))
    if (calPage.value > totalPages) {
      calPage.value = totalPages
      await loadCalendar()
    }
  } finally {
    if (token === requestToken) calLoading.value = false
  }
}

const switchPhase = (next: PhaseFilter): void => {
  if (calPhase.value === next) return
  calPhase.value = next
  calPage.value = 1
  void loadCalendar()
}

const applyPlatform = (): void => {
  calPage.value = 1
  void loadCalendar()
}

const changeCalPage = (next: number): void => {
  if (calLoading.value) return
  const target = Math.min(Math.max(1, next), calTotalPages.value)
  if (target === calPage.value) return
  calPage.value = target
  void loadCalendar()
}

/* ---------------- 加载：我参加的（1 请求/页） ---------------- */
const effectiveMineUserId = (): number => {
  if (viewUserId.value > 0) return viewUserId.value
  return mineScope.value === "all" ? -1 : currentUserId.value
}

const loadMine = async (): Promise<void> => {
  const owner = effectiveMineUserId()
  if (owner === 0) {
    mineRows.value = []
    mineTotal.value = 0
    mineLoaded.value = true
    mineError.value = "登录状态异常，请刷新页面后重试"
    return
  }
  const token = ++requestToken
  mineLoading.value = true
  mineError.value = ""
  try {
    const response = await API.core.contest.list({
      limit: PAGE_SIZE,
      offset: (minePage.value - 1) * PAGE_SIZE,
      userId: owner,
    })
    if (token !== requestToken) return
    if (!response.success) {
      mineError.value = response.message || "获取比赛列表失败"
      return
    }
    mineRows.value = response.data.data || []
    mineTotal.value = Math.max(0, Number(response.data.total) || 0)
    mineLoaded.value = true
    const totalPages = Math.max(1, Math.ceil(mineTotal.value / PAGE_SIZE))
    if (minePage.value > totalPages) {
      minePage.value = totalPages
      await loadMine()
    }
  } finally {
    if (token === requestToken) mineLoading.value = false
  }
}

const switchMineScope = (next: MineScope): void => {
  if (mineScope.value === next) return
  mineScope.value = next
  minePage.value = 1
  void loadMine()
}

const changeMinePage = (next: number): void => {
  if (mineLoading.value) return
  const target = Math.min(Math.max(1, next), mineTotalPages.value)
  if (target === minePage.value) return
  minePage.value = target
  void loadMine()
}

/* ---------------- Tab / 路由深链 ---------------- */
const switchTab = (next: TopTab): void => {
  if (activeTab.value === next) return
  activeTab.value = next
  if (next === "calendar") void loadCalendar()
  else void loadMine()
}

const loadViewUser = async (): Promise<void> => {
  const id = viewUserId.value
  if (!id) return
  if (id === currentUserId.value) {
    viewUserName.value = userStore.info?.name || ""
    return
  }
  const response = await API.user.profile.getById(id)
  if (response.success) viewUserName.value = response.data.name || response.data.username || ""
}

const applyRoute = (): void => {
  const raw = Number(route.query.id)
  const uid = Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : 0
  viewUserId.value = uid
  viewUserName.value = ""
  if (uid > 0) {
    // 兼容旧深链 /contest?id=<userId>：直接进「我参加的」并加载该用户
    activeTab.value = "mine"
    mineScope.value = "mine"
    minePage.value = 1
    void loadViewUser()
    void loadMine()
    return
  }
  activeTab.value = "calendar"
  calPage.value = 1
  void loadCalendar()
}

const goMatchIOJ = (): void => {
  void router.push("/changeProfile")
}

watch(() => route.query.id, applyRoute, { immediate: true })

onMounted(() => {
  nowTimer = setInterval(() => {
    nowSec.value = Math.floor(Date.now() / 1000)
  }, 30_000)
})

// PR7：KeepAlive 再次进入时按当前 query 重新加载当前视图
useActivationRefresh(() => applyRoute())

onUnmounted(() => {
  requestToken += 1
  if (nowTimer) clearInterval(nowTimer)
})
</script>

<style scoped>
/* 只写布局；颜色字号走公共类与主题变量。 */
.seg-tabs {
  width: fit-content;
}

.contest-filters {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  min-width: 0;
}

.contest-platform {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.contest-platform .lb {
  font-size: 12px;
  color: var(--ink-3);
}

.contest-select {
  width: auto;
  min-width: 140px;
  height: 32px;
  padding: 0 8px;
  font-size: 13px;
}

.contest-refresh {
  margin-left: auto;
}

.contest-link {
  text-decoration: none;
  color: inherit;
}

.contest-link:hover {
  background: var(--card-2);
}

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

.ct-extra {
  margin-left: 6px;
  font-size: 12px;
}

.pager {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 12px;
  padding-top: 12px;
}

@media (max-width: 640px) {
  .contest-filters {
    align-items: flex-start;
  }

  .contest-refresh {
    margin-left: 0;
  }

  .ct-extra {
    display: none;
  }
}
</style>
