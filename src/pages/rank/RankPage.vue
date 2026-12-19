<template>
  <section class="page">
    <PageHeader :crumbs="crumbs">
      <AppButton v-if="canExport" size="sm" data-testid="rank-export" @click="exportOpen = true">
        导出
      </AppButton>
      <AppButton
        size="sm"
        :disabled="activeLoading"
        data-testid="rank-refresh"
        @click="refreshActiveTab"
      >
        刷新
      </AppButton>
    </PageHeader>

    <div class="card">
      <div class="card-b toolbar">
        <div class="seg-tabs" role="tablist" aria-label="排行榜视图">
          <button
            type="button"
            class="t"
            :class="{ on: tab === 'ranking' }"
            role="tab"
            :aria-selected="tab === 'ranking'"
            data-testid="rank-tab-ranking"
            @click="switchTab('ranking')"
          >
            排行榜
          </button>
          <button
            type="button"
            class="t"
            :class="{ on: tab === 'classes' }"
            role="tab"
            :aria-selected="tab === 'classes'"
            data-testid="rank-tab-classes"
            @click="switchTab('classes')"
          >
            班级总览
          </button>
        </div>

        <template v-if="tab === 'ranking'">
          <label class="field">
            <span class="stat-label">范围</span>
            <select
              :value="scope"
              data-testid="rank-scope"
              @change="onScope(($event.target as HTMLSelectElement).value)"
            >
              <option v-for="option in scopeOptions" :key="option.value" :value="option.value">
                {{ option.label }}
              </option>
            </select>
          </label>

          <label class="field">
            <span class="stat-label">周期</span>
            <select
              :value="period"
              data-testid="rank-period"
              @change="onPeriod(($event.target as HTMLSelectElement).value)"
            >
              <option value="CAREER">生涯</option>
              <option value="WEEK">本周</option>
            </select>
          </label>
        </template>
      </div>
    </div>

    <template v-if="tab === 'ranking'">
      <!-- 游标失效是「可恢复」错误：给人话 + 明确的重试按钮 -->
      <div v-if="cursorError" class="card" data-testid="cursor-error">
        <div class="card-foot">
          <p class="note-bad">{{ errorText }}</p>
          <AppButton size="sm" variant="primary" data-testid="cursor-retry" @click="recover">
            回到第一页重试
          </AppButton>
        </div>
      </div>

      <div class="card" data-testid="layout-card">
        <RankingTable
          :rows="rows as unknown as Record<string, unknown>[]"
          :loading="loading"
          :error-text="cursorError ? '' : errorText"
          @retry="refresh"
        >
          <template #empty>
            <AppButton size="sm" data-testid="empty-refresh-rank" @click="refresh">
              刷新
            </AppButton>
          </template>
        </RankingTable>
        <div class="card-foot">
          <p v-if="rankGeneratedText" class="note" data-testid="rank-generated-at">
            {{ rankGeneratedText }}
          </p>
          <CursorPager
            :has-prev="hasPrev"
            :has-next="hasNext"
            :depth="depth"
            :disabled="loading"
            @prev="goPrev"
            @next="goNext"
          />
        </div>
      </div>
    </template>

    <template v-else>
      <NoPermission v-if="classesForbidden" description="当前账号无权查看班级总览。" />

      <ErrorState
        v-else-if="classesError"
        title="班级列表加载失败"
        :message="classesError"
        @retry="reloadClasses"
      />

      <LoadingState v-else-if="classesLoading && classes.length === 0" title="正在读取班级列表" />

      <div v-else-if="classes.length === 0" class="card" data-testid="coach-empty">
        <EmptyState
          title="还没有可查看的班级"
          description="名单导入或管理员建班后，这里会出现班级与统计"
          icon="inbox"
        >
          <AppButton size="sm" @click="reloadClasses">刷新</AppButton>
        </EmptyState>
      </div>

      <div v-else class="grid">
        <section class="card" data-testid="coach-class-list">
          <div class="card-h">
            <div class="card-t">班级列表</div>
            <div class="card-s">{{ classListSummary }}</div>
          </div>
          <div class="card-b class-list" role="group" aria-label="班级列表">
            <button
              v-for="item in classes"
              :key="item.id"
              type="button"
              class="select-item"
              :class="{ on: item.id === selectedId }"
              :aria-pressed="item.id === selectedId"
              :data-testid="'coach-class-' + item.id"
              @click="selectClass(item.id)"
            >
              <span class="class-name">{{ item.name }}</span>
              <span class="meta meta-text">
                <span class="badge other">{{ classTypeLabel(item.type) }}</span>
                <span class="num">名单 {{ item.member_count ?? 0 }} 人</span>
              </span>
            </button>
          </div>
        </section>

        <div class="main-col">
          <section class="card" data-testid="coach-class-stats">
            <div class="card-h">
              <div class="card-t">班级统计</div>
              <div class="card-s">
                <template v-if="!statsLoading && statsClass">{{ statsClass.name }} · </template>
                <RouterLink v-if="selectedId" :to="'/classes/' + selectedId" class="link">
                  查看班级详情 →
                </RouterLink>
              </div>
            </div>
            <div class="card-b">
              <ErrorState
                v-if="statsError"
                title="班级统计加载失败"
                :message="statsError"
                @retry="retryStats"
              />
              <template v-else-if="stats">
                <dl class="kpis" :aria-busy="statsLoading ? 'true' : undefined">
                  <div class="kpi stat-tile">
                    <dt class="stat-label">成员</dt>
                    <dd class="stat-value stat-value-lg num">{{ stats.member_count }}</dd>
                  </div>
                  <div class="kpi stat-tile">
                    <dt class="stat-label">已解决题数</dt>
                    <dd class="stat-value stat-value-lg num">{{ stats.total_ac }}</dd>
                  </div>
                  <div class="kpi stat-tile">
                    <dt class="stat-label">本周已解决</dt>
                    <dd class="stat-value stat-value-lg num">{{ stats.week_ac }}</dd>
                  </div>
                  <div class="kpi stat-tile">
                    <dt class="stat-label">人均已解决</dt>
                    <dd class="stat-value stat-value-lg num">{{ stats.avg_ac.toFixed(1) }}</dd>
                  </div>
                  <div class="kpi stat-tile">
                    <dt class="stat-label">本周活跃</dt>
                    <dd class="stat-value stat-value-lg num">
                      {{ stats.active_members ?? "—" }}
                    </dd>
                  </div>
                </dl>
                <p v-if="statsNote" class="note" data-testid="coach-availability">
                  {{ statsNote }}
                </p>
              </template>
              <LoadingState
                v-else-if="statsLoading"
                title="正在读取班级统计"
                subtitle=""
                :height="90"
              />
              <EmptyState v-else title="暂无班级统计" description="同步一次 OJ 数据后再看看" />
            </div>
          </section>

          <section class="card" data-testid="coach-class-ranking">
            <div class="card-h">
              <div class="card-t">班内榜</div>
              <div class="card-s">本班成员按已解决题数排名</div>
            </div>
            <div class="card-b">
              <RankingTable
                :rows="classRankRows"
                :loading="classRankLoading"
                :error-text="classRankError"
                @retry="retryClassRanking"
              />
              <CursorPager
                :has-prev="classRankHasPrev"
                :has-next="classRankHasNext"
                :depth="classRankDepth"
                :disabled="classRankLoading"
                @prev="classRankGoPrev"
                @next="classRankGoNext"
              />
            </div>
          </section>
        </div>
      </div>
    </template>

    <ExportDialog
      :open="exportOpen"
      default-target-type="CLASS"
      :default-target-id="exportDefaultTargetId"
      @close="exportOpen = false"
    />
  </section>
</template>

<script setup lang="ts">
/**
 * 排行榜页（P13 /rank）：排行榜（默认）+ 班级总览（公开只读）两个页签。
 *
 * 排行榜：范围 全站 / 我的班级 / 我的团队，周期 生涯 / 本周，只用 cursor 翻页；
 * 坏游标 400 → 人话 +「回到第一页重试」；导出仍仅 staff 可见。
 *
 * 班级总览（?tab=classes&class=<id>）：原「全组状态」能力对所有登录用户公开，
 * 班级列表 = GET /api/classes（登录可读，缺省只返回 ACTIVE）、
 * 班级统计 = GET /api/classes/{id}/statistics、班内榜 = GET /api/rankings?scope=CLASS；
 * 无写操作、无后台入口。首次进入班级总览才请求班级列表，选中班级后才请求统计与班内榜。
 * 切班级时统计带请求序号 + 选中 id 校验，迟到响应不得覆盖新班；保留旧值并标 aria-busy。
 * 保留 KeepAlive 激活刷新：排行榜刷新当前页；班级总览刷新列表并刷新有效选中班的统计/榜。
 */
import { computed, onMounted, ref, watch } from "vue"
import { RouterLink, useRoute, useRouter } from "vue-router"
import { ExportDialog } from "@/features/exports"
import { RankingTable, useRankings } from "@/features/rank"
import { listClasses, type AdminClass } from "@/features/admin-classes"
import { fetchClassStatistics, type ClassStatistics } from "@/features/stats"
import { problemMessage } from "@/shared/api/problem"
import AppButton from "@/shared/ui/AppButton.vue"
import CursorPager from "@/shared/ui/CursorPager.vue"
import EmptyState from "@/shared/ui/states/EmptyState.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import LoadingState from "@/shared/ui/states/LoadingState.vue"
import NoPermission from "@/shared/ui/states/NoPermission.vue"
import PageHeader from "@/shared/ui/PageHeader.vue"
import { useAuthStore } from "@/shared/stores/auth"
import { formatMonthDayTime } from "@/shared/utils/datetime"
import { platformLabelOf } from "@/shared/utils/platform"
import { useActivationRefresh } from "@/shared/utils/activationRefresh"
import type { RankingPeriod, RankingScope } from "@/features/rank"

type RankTab = "ranking" | "classes"
type QueryPatch = Record<string, string | null | undefined>

const crumbs = [{ label: "排行榜" }]

const firstQueryValue = (value: unknown): string => {
  const raw = Array.isArray(value) ? value[0] : value
  return typeof raw === "string" ? raw : ""
}

const tabFromQuery = (value: unknown): RankTab =>
  firstQueryValue(value) === "classes" ? "classes" : "ranking"

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
/** 班级导出入口：助教 / 管理员 / 教师可见（教师可导出班级，无 OJ 自身数据） */
const canExport = computed(() => auth.isStaff)
const exportOpen = ref(false)

const initialTab = tabFromQuery(route.query?.tab)
const tab = ref<RankTab>(initialTab)
let requestedClassId = initialTab === "classes" ? firstQueryValue(route.query?.class) : ""

/** 仅当前导航仍是排行榜时才允许同步/改写 query（KeepAlive 失活后本页 watcher 仍存活） */
const isRankRoute = (): boolean => route.name === "Rank" || route.path === "/rank"

const replaceQuery = (updates: QueryPatch): void => {
  if (!isRankRoute()) return
  const query = { ...(route.query ?? {}) } as Record<string, string | null | undefined>
  for (const [key, value] of Object.entries(updates)) {
    if (value === null) delete query[key]
    else if (value !== undefined) query[key] = value
  }
  void router.replace({ query: query as Record<string, string | null> })
}

// ── 排行榜（默认页签）──────────────────────────────────────────────────────
const {
  scope,
  scopeId,
  period,
  rows,
  generatedAt,
  loading,
  errorText,
  cursorError,
  scopeOptions,
  hasNext,
  hasPrev,
  depth,
  load,
  refresh,
  loadScopeOptions,
  applyFilters,
  goNext,
  goPrev,
  recover,
} = useRankings()

/**
 * 数据新鲜度：抓取与插件同步都有延迟，这里只说「数据生成于 X」，
 * 不写成「实时」；没有生成时间就整句不显示，不拿当前时间冒充。
 */
const rankGeneratedText = computed(() => {
  if (!generatedAt.value) return ""
  return (
    "数据生成于 " + formatMonthDayTime(generatedAt.value) + "（抓取与插件同步有延迟，可能不是最新）"
  )
})

/** 切范围：scope_id 从下拉项里取（全站不带 scope_id） */
const onScope = (value: string): void => {
  const option = scopeOptions.value.find((item) => item.value === (value as RankingScope))
  void applyFilters({ scope: value as RankingScope, scopeId: option?.scopeId ?? "" })
}

const onPeriod = (value: string): void => {
  void applyFilters({ period: value as RankingPeriod })
}

// ── 班级总览（公开只读）──────────────────────────────────────────────────
const classes = ref<AdminClass[]>([])
const classesLoading = ref(initialTab === "classes")
const classesError = ref("")
const classesForbidden = ref(false)
const classesHasMore = ref(false)
const selectedId = ref("")
let classesStarted = false
let classesSeq = 0

const stats = ref<ClassStatistics | null>(null)
const statsClassId = ref("")
const statsLoading = ref(false)
const statsError = ref("")
let statsSeq = 0

const classBoard = useRankings()
const {
  rows: classRankRowsRaw,
  loading: classRankLoading,
  errorText: classRankError,
  hasNext: classRankHasNext,
  hasPrev: classRankHasPrev,
  depth: classRankDepth,
  applyFilters: applyClassFilters,
  refresh: refreshClassRank,
  goNext: classRankGoNext,
  goPrev: classRankGoPrev,
  clear: clearClassBoard,
} = classBoard

const classRankRows = computed(() => classRankRowsRaw.value as unknown as Record<string, unknown>[])
const selectedClass = computed(
  () => classes.value.find((item) => item.id === selectedId.value) ?? null,
)
const statsClass = computed(
  () => classes.value.find((item) => item.id === statsClassId.value) ?? null,
)
const classListSummary = computed(() =>
  classesHasMore.value
    ? "显示前 " + classes.value.length + " 个在用班级"
    : "共 " + classes.value.length + " 个在用班级",
)
const statsNote = computed(() => {
  const excluded = stats.value?.availability?.excluded_platforms ?? []
  if (!excluded.length) return ""
  return (
    excluded.map((item) => platformLabelOf(item)).join("、") +
    "没有每日 AC 明细，今日/本周聚合不含这些平台。"
  )
})
const classTypeLabel = (type: unknown): string => (type === "ELECTIVE" ? "选课班" : "行政班")

const activeLoading = computed(() =>
  tab.value === "ranking"
    ? loading.value
    : classesLoading.value || statsLoading.value || classRankLoading.value,
)

const exportDefaultTargetId = computed(() => {
  if (tab.value === "classes") return selectedId.value
  return scope.value === "CLASS" ? scopeId.value : ""
})

const resetClassPanels = (): void => {
  statsSeq += 1
  stats.value = null
  statsClassId.value = ""
  statsError.value = ""
  statsLoading.value = false
  clearClassBoard()
}

const loadStats = async (classId: string): Promise<void> => {
  if (!classId) return
  const seq = ++statsSeq
  const ticketId = classId
  statsLoading.value = true
  statsError.value = ""
  const result = await fetchClassStatistics(ticketId)
  if (seq !== statsSeq || ticketId !== selectedId.value) return
  statsLoading.value = false
  if (result.problem) {
    stats.value = null
    statsClassId.value = ""
    statsError.value = problemMessage(result.problem)
    return
  }
  stats.value = result.data
  statsClassId.value = ticketId
}

const retryStats = (): void => {
  if (selectedId.value) void loadStats(selectedId.value)
}

const loadClassRanking = async (classId: string): Promise<void> => {
  if (!classId) return
  await applyClassFilters({ scope: "CLASS", scopeId: classId, period: "CAREER" })
}

const retryClassRanking = (): void => {
  if (selectedId.value) void loadClassRanking(selectedId.value)
}

// 选中班级才发统计与班内榜；清空选择时作废旧请求并清空两块内容
watch(
  selectedId,
  (classId) => {
    if (!classId) {
      resetClassPanels()
      return
    }
    void loadStats(classId)
    void loadClassRanking(classId)
  },
  { flush: "sync" },
)

const fetchClasses = async (): Promise<boolean> => {
  const seq = ++classesSeq
  classesLoading.value = true
  classesError.value = ""
  classesForbidden.value = false
  const result = await listClasses({ limit: 100, status: "ACTIVE" })
  if (seq !== classesSeq) return false
  classesLoading.value = false
  if (result.problem) {
    if (result.problem.status === 403) {
      classes.value = []
      classesHasMore.value = false
      classesForbidden.value = true
      requestedClassId = ""
      if (selectedId.value) selectedId.value = ""
      else resetClassPanels()
      return false
    }
    classesError.value = problemMessage(result.problem)
    return false
  }
  classes.value = result.data?.items ?? []
  classesHasMore.value = Boolean(result.data?.next)
  return true
}

const reconcileClassSelection = (): void => {
  if (!isRankRoute()) return
  if (!classes.value.length) {
    requestedClassId = ""
    if (selectedId.value) selectedId.value = ""
    else resetClassPanels()
    return
  }
  const next =
    requestedClassId && classes.value.some((item) => item.id === requestedClassId)
      ? requestedClassId
      : classes.value[0]!.id
  requestedClassId = next
  if (selectedId.value !== next) selectedId.value = next
  if (
    firstQueryValue(route.query?.tab) !== "classes" ||
    firstQueryValue(route.query?.class) !== next
  ) {
    replaceQuery({ tab: "classes", class: next })
  }
}

const syncClassList = async (): Promise<boolean> => {
  const ok = await fetchClasses()
  if (ok && isRankRoute() && tab.value === "classes") reconcileClassSelection()
  return ok
}

const ensureClasses = (): void => {
  if (classesStarted) return
  classesStarted = true
  void syncClassList()
}

const reloadClasses = (): void => {
  void syncClassList()
}

const activateClasses = (): void => {
  ensureClasses()
  if (classes.value.length) reconcileClassSelection()
}

const selectClass = (classId: string): void => {
  if (!classes.value.some((item) => item.id === classId)) return
  requestedClassId = classId
  if (selectedId.value !== classId) selectedId.value = classId
  if (
    firstQueryValue(route.query?.tab) !== "classes" ||
    firstQueryValue(route.query?.class) !== classId
  ) {
    replaceQuery({ tab: "classes", class: classId })
  }
}

const refreshClassesTab = async (): Promise<void> => {
  const before = selectedId.value
  const ok = await syncClassList()
  if (!ok || !isRankRoute() || tab.value !== "classes" || !selectedId.value) return
  // 选中项变了由 watch(selectedId) 触发加载；没变则手动刷新统计与班内榜
  if (selectedId.value === before) {
    void loadStats(selectedId.value)
    void refreshClassRank()
  }
}

const refreshActiveTab = async (): Promise<void> => {
  if (tab.value === "ranking") {
    await refresh()
    return
  }
  await refreshClassesTab()
}

const switchTab = (next: RankTab): void => {
  if (tab.value === next) return
  tab.value = next
  if (next === "classes") {
    requestedClassId = selectedId.value
    replaceQuery({ tab: "classes", class: selectedId.value || null })
    activateClasses()
  } else {
    replaceQuery({ tab: null, class: null })
  }
}

// 外部 query 变化（深链、前进后退、同路由 KeepAlive 复用）：同步页签与班级选择
watch(
  () =>
    [
      route.name,
      route.path,
      firstQueryValue(route.query?.tab),
      firstQueryValue(route.query?.class),
    ] as const,
  ([routeName, routePath, rawTab, rawClass]) => {
    // 缓存的 RankPage 在目的页（/contests?tab=… 等）仍会收到路由变化：不得动目的页 query
    if (routeName !== "Rank" && routePath !== "/rank") return
    if (rawTab !== "classes") {
      if (tab.value !== "ranking") tab.value = "ranking"
      const query = route.query ?? {}
      if ("tab" in query || "class" in query) {
        replaceQuery({
          tab: "tab" in query ? null : undefined,
          class: "class" in query ? null : undefined,
        })
      }
      return
    }
    if (tab.value !== "classes") tab.value = "classes"
    requestedClassId = rawClass
    activateClasses()
  },
)

const normalizeRankingQuery = (): void => {
  if (!isRankRoute() || tab.value !== "ranking") return
  const query = route.query ?? {}
  if (!("tab" in query) && !("class" in query)) return
  replaceQuery({
    tab: "tab" in query ? null : undefined,
    class: "class" in query ? null : undefined,
  })
}

onMounted(() => {
  normalizeRankingQuery()
  // 排行榜主实例首屏照常加载（即使初始是班级总览，切回不等待）
  void load()
  void loadScopeOptions()
  if (initialTab === "classes") ensureClasses()
})

// 页面被 KeepAlive 缓存后回访：当前页签后台刷新（首次激活不重复请求）
useActivationRefresh(refreshActiveTab)
</script>

<style scoped>
.toolbar {
  align-items: center;
}
.toolbar .field {
  min-width: 160px;
}
.grid {
  display: grid;
  grid-template-columns: 300px minmax(0, 1fr);
  gap: var(--gap);
  align-items: start;
  min-width: 0;
}
.main-col {
  display: flex;
  flex-direction: column;
  gap: var(--gap);
  min-width: 0;
}
.class-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-height: 520px;
  overflow-y: auto;
}
.select-item {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  width: 100%;
  padding: 8px 10px;
  text-align: left;
  border: 1px solid var(--line);
  border-radius: var(--r-ctl);
  background: var(--card);
  color: var(--ink);
  cursor: pointer;
}
.select-item:hover {
  border-color: var(--accent);
}
.select-item.on {
  border-color: var(--accent);
  background: var(--accent-soft);
}
.class-name {
  min-width: 0;
  overflow-wrap: anywhere;
}
.meta {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.kpis {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 12px;
  margin: 0;
}
.kpi {
  margin: 0;
}
.kpi dd {
  margin: 4px 0 0;
}
.note {
  margin: 12px 0 0;
  overflow-wrap: anywhere;
}
@media (max-width: 1024px) {
  .grid {
    grid-template-columns: minmax(0, 1fr);
  }
  .class-list {
    flex-direction: row;
    flex-wrap: nowrap;
    max-height: none;
    overflow-x: auto;
    overflow-y: hidden;
  }
  .select-item {
    width: 220px;
    min-width: 0;
    flex: 0 0 220px;
  }
  .kpis {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
@media (max-width: 640px) {
  .kpis {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
