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

    <RankToolbar
      :tab="tab"
      :scope="scope"
      :period="period"
      :scope-options="scopeOptions"
      @switch-tab="switchTab"
      @scope="onScope"
      @period="onPeriod"
    />

    <RankingBoard
      v-if="tab === 'ranking'"
      :rows="rankRows"
      :my-rank="myRank"
      :loading="loading"
      :error-text="errorText"
      :cursor-error="cursorError"
      :generated-text="rankGeneratedText"
      :has-prev="hasPrev"
      :has-next="hasNext"
      :depth="depth"
      @refresh="refresh"
      @recover="recover"
      @prev="goPrev"
      @next="goNext"
    />

    <RankClassOverview
      v-else
      :classes-forbidden="classesForbidden"
      :classes-error="classesError"
      :classes-loading="classesLoading"
      :classes="classes"
      :classes-has-more="classesHasMore"
      :selected-id="selectedId"
      :class-list-summary="classListSummary"
      :stats="stats"
      :stats-class="statsClass"
      :stats-loading="statsLoading"
      :stats-error="statsError"
      :stats-note="statsNote"
      :class-rank-rows="classRankRows"
      :class-rank-my-rank="classRankMyRank"
      :class-rank-loading="classRankLoading"
      :class-rank-error="classRankError"
      :class-rank-has-prev="classRankHasPrev"
      :class-rank-has-next="classRankHasNext"
      :class-rank-depth="classRankDepth"
      @reload-classes="reloadClasses"
      @select-class="selectClass"
      @retry-stats="retryStats"
      @retry-class-ranking="retryClassRanking"
      @class-rank-go-prev="classRankGoPrev"
      @class-rank-go-next="classRankGoNext"
    />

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
 * 排行榜页（/rank）：排行榜（默认）+ 班级总览（公开只读）两个页签。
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
import { ExportDialog } from "@/features/exports"
import {
  firstQueryValue,
  tabFromQuery,
  useRankClasses,
  useRankings,
  useRankQuery,
  type RankTab,
  type RankingPeriod,
  type RankingScope,
} from "@/features/rank"
import { useAuthStore } from "@/shared/stores/auth"
import { formatMonthDayTime } from "@/shared/utils/datetime"
import { useActivationRefresh } from "@/shared/utils/activationRefresh"
import AppButton from "@/shared/ui/AppButton.vue"
import PageHeader from "@/shared/ui/PageHeader.vue"
import RankClassOverview from "./components/RankClassOverview.vue"
import RankingBoard from "./components/RankingBoard.vue"
import RankToolbar from "./components/RankToolbar.vue"

const crumbs = [{ label: "排行榜" }]

const { route, isRankRoute, replaceQuery } = useRankQuery()
const auth = useAuthStore()
/** 班级导出入口：助教 / 管理员 / 教师可见（教师可导出班级，无 OJ 自身数据） */
const canExport = computed(() => auth.isStaff)
const exportOpen = ref(false)

const initialTab = tabFromQuery(route.query?.tab)
const tab = ref<RankTab>(initialTab)

// ── 排行榜（默认页签）──────────────────────────────────────────────────────
const {
  scope,
  scopeId,
  period,
  rows,
  myRank,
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
const rankRows = computed(() => rows.value as unknown as Record<string, unknown>[])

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
const {
  classes,
  classesLoading,
  classesError,
  classesForbidden,
  selectedId,
  stats,
  statsClass,
  statsLoading,
  statsError,
  classesHasMore,
  classListSummary,
  statsNote,
  classRankRows,
  classRankMyRank,
  classRankLoading,
  classRankError,
  classRankHasPrev,
  classRankHasNext,
  classRankDepth,
  retryStats,
  retryClassRanking,
  classRankGoNext,
  classRankGoPrev,
  reloadClasses,
  selectClass,
  ensureClasses,
  refreshClassesTab,
  enterClassesTab,
  activateFromQuery,
} = useRankClasses({ route, tab, initialTab, isRankRoute, replaceQuery })

const activeLoading = computed(() =>
  tab.value === "ranking"
    ? loading.value
    : classesLoading.value || statsLoading.value || classRankLoading.value,
)

const exportDefaultTargetId = computed(() => {
  if (tab.value === "classes") return selectedId.value
  return scope.value === "CLASS" ? scopeId.value : ""
})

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
    enterClassesTab()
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
    activateFromQuery(rawClass)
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
