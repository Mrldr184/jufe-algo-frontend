<template>
  <div ref="root" class="rank-table">
    <MyRankBar v-if="myRank" :my-rank="myRank" :can-locate="selfOnPage" @locate="locateSelf" />
    <div
      v-else-if="showInitialLoading"
      class="rank-loading-bar"
      data-testid="rank-bar-skeleton"
      aria-hidden="true"
    >
      <span class="rank-loading-line is-lead"></span>
      <span class="rank-loading-line is-person"></span>
      <span class="rank-loading-line is-stats"></span>
    </div>
    <p v-if="rows.length || showInitialLoading" class="rank-sort-note">
      排序：{{ RANK_SCORE_TITLE }}
    </p>
    <AppTable
      :columns="columns"
      :rows="rows"
      :loading="loading"
      :loading-rows="12"
      :error="errorText"
      :row-key="(row) => String(row.user_id ?? '')"
      :row-class="rowClass"
      empty-title="还没有排名数据"
      empty-description="换个范围或周期试试"
      @retry="$emit('retry')"
    >
      <template v-if="$slots.empty" #empty>
        <slot name="empty" />
      </template>
      <template #cell-rank="{ row }">
        <span
          v-if="medalOf(row)"
          class="rank-medal"
          :data-medal="medalOf(row)"
          :aria-label="'名次 ' + rankTextOf(row)"
          >{{ rankTextOf(row) }}</span
        >
        <span v-else class="rank-pos" :aria-label="'名次 ' + rankTextOf(row)">{{
          rankTextOf(row)
        }}</span>
      </template>
      <template #cell-name="{ row }">
        <div class="rank-name-line">
          <UserLink
            :user-id="String(row.user_id ?? '')"
            :name="String(row.name ?? '')"
            :username="String(row.username ?? '')"
          />
          <MeBadge v-if="isSelf(row)" />
        </div>
        <span class="cell-sub" :title="nameSubOf(row)">{{ nameSubOf(row) }}</span>
        <span class="rank-row-meta">{{ mobileMetaOf(row) }}</span>
      </template>
      <template #cell-score="{ row }">
        <div class="rank-score">
          <span class="rank-score-value">
            <span
              class="num"
              :aria-label="
                '已解决题数 ' + nullableCountText(row.score as number | null | undefined)
              "
              >{{ nullableCountText(row.score as number | null | undefined) }}</span
            >
            <span class="rank-score-unit" aria-hidden="true">题</span>
          </span>
          <span class="rank-score-bar" aria-hidden="true">
            <span class="rank-score-fill" :style="{ width: scoreBarWidth(row) }"></span>
          </span>
        </div>
      </template>
      <template #cell-week="{ row }">
        <!-- 周增量缺失时显示「—」而不是 0（契约：null 表示没有这项数据） -->
        <span
          class="num"
          :class="{ 'rank-dim': isZeroCount(row.week_score) }"
          :aria-label="'本周 ' + nullableCountText(row.week_score as number | null | undefined)"
          >{{ nullableCountText(row.week_score as number | null | undefined) }}</span
        >
      </template>
      <template #cell-last="{ row }">
        <span
          class="rank-last"
          :class="{ 'rank-dim': !row.last_submit_at }"
          :aria-label="'最近提交 ' + formatMonthDayTime(row.last_submit_at)"
          >{{ formatMonthDayTime(row.last_submit_at) }}</span
        >
      </template>
    </AppTable>
  </div>
</template>

<script setup lang="ts">
/**
 * 排行榜表格（W3e-04）：数值列 tabular-nums；null/undefined 一律「—」，不 fallback 成 0。
 * 判空必须发生在转数字之前——Number(null) === 0，先转再判就分辨不出「没有数据」。
 * 空态默认只给标题；页面可传 #empty 插槽放「刷新」等动作（由调用方决定动作与权限）。
 */
import { computed, nextTick, onBeforeUnmount, ref, watch } from "vue"
import AppTable, { type TableColumn } from "@/shared/ui/AppTable.vue"
import MeBadge from "@/shared/ui/MeBadge.vue"
import UserLink from "@/shared/ui/UserLink.vue"
import { useAuthStore } from "@/shared/stores/auth"
import { formatMonthDay, formatMonthDayTime } from "@/shared/utils/datetime"
import { nullableCountText } from "@/shared/utils/nullable"
import type { RankingRow } from "../api"
import { RANK_SCORE_TITLE } from "../constants"
import MyRankBar from "./MyRankBar.vue"

const props = withDefaults(
  defineProps<{
    rows: Record<string, unknown>[]
    loading?: boolean
    errorText?: string
    /** 同一份响应的 my_rank；null/未传时不渲染置顶条，也不预留空间 */
    myRank?: RankingRow | null
  }>(),
  { loading: false, errorText: "", myRank: null },
)

defineEmits<{ retry: [] }>()

const auth = useAuthStore()
const showInitialLoading = computed(() => props.loading && props.rows.length === 0)

/** 只认登录用户 id：同名不同人不能误标；旧后端缺 my_rank 时仍能标出当前页的自己 */
const isSelf = (row: Record<string, unknown>): boolean => {
  const id = auth.user?.id
  return typeof id === "string" && id.length > 0 && row.user_id === id
}

const root = ref<HTMLElement | null>(null)
const highlighted = ref(false)
let locateTimer: ReturnType<typeof setTimeout> | null = null

const clearLocateTimer = (): void => {
  if (locateTimer !== null) {
    clearTimeout(locateTimer)
    locateTimer = null
  }
}

const selfOnPage = computed(() => props.rows.some((row) => isSelf(row)))

const rowClass = (row: Record<string, unknown>): string => {
  if (!isSelf(row)) return ""
  return highlighted.value ? "rank-self-row rank-self-located" : "rank-self-row"
}

/** 只当本人行在已加载页内才给定位入口；无行时置顶条仍显示名次。 */
const locateSelf = async (): Promise<void> => {
  if (!selfOnPage.value) return
  clearLocateTimer()
  highlighted.value = true
  locateTimer = setTimeout(() => {
    highlighted.value = false
    locateTimer = null
  }, 700)
  await nextTick()
  const row = root.value?.querySelector<HTMLElement>('tr[data-testid="data-row"].rank-self-row')
  if (row) {
    try {
      const reduce =
        typeof window !== "undefined" &&
        typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches
      row.scrollIntoView?.({ behavior: reduce ? "auto" : "smooth", block: "center" })
    } catch {
      // 环境不支持平滑滚动时仍保留短暂高亮，不中断交互。
    }
  }
}

watch(
  () => props.rows,
  () => {
    clearLocateTimer()
    highlighted.value = false
  },
)

onBeforeUnmount(clearLocateTimer)

const columns: TableColumn[] = [
  { key: "rank", title: "名次", width: "56px" },
  { key: "name", title: "姓名", primary: true },
  { key: "score", title: RANK_SCORE_TITLE, align: "right", width: "120px" },
  { key: "week", title: "本周", align: "right", width: "88px" },
  { key: "last", title: "最近提交", align: "right", width: "140px" },
]

const rankTextOf = (row: Record<string, unknown>): string =>
  nullableCountText(row.rank as number | null | undefined)

const medalOf = (row: Record<string, unknown>): 1 | 2 | 3 | null => {
  const rank = row.rank
  return rank === 1 || rank === 2 || rank === 3 ? rank : null
}

/** 班级 / 团队统一进姓名次行：表格不再被长班名/队名撑宽（全组状态也适用） */
const nameSubOf = (row: Record<string, unknown>): string => {
  const values = [row.class_name, row.team_name].filter(Boolean).join(" · ")
  return values || "—"
}

const isZeroCount = (value: unknown): boolean =>
  value === null || value === undefined || value === 0 || value === "0"

const mobileMetaOf = (row: Record<string, unknown>): string =>
  [
    nameSubOf(row),
    "本周 " + nullableCountText(row.week_score as number | null | undefined),
    "最近 " + formatMonthDay(row.last_submit_at),
  ].join(" · ")

const maxScore = computed<number>(() => {
  let max = 0
  for (const row of props.rows) {
    const value = row.score
    if (typeof value === "number" && Number.isFinite(value) && value > max) max = value
  }
  return max
})

/** 仅作视觉辅助：按当前页最大 score 归一；null / 0 / 异常值一律 0 宽。 */
const scoreBarWidth = (row: Record<string, unknown>): string => {
  const value = row.score
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) return "0%"
  if (maxScore.value <= 0) return "0%"
  return Math.min(100, (value / maxScore.value) * 100).toFixed(2) + "%"
}
</script>
