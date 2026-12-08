<template>
  <div v-if="error" class="card">
    <ErrorState :title="errorTitle" :message="error" @retry="emit('retry')" />
  </div>
  <div v-else class="card heat-card">
    <div
      ref="scrollEl"
      class="heat-scroll"
      tabindex="0"
      role="region"
      aria-label="热力图，可横向滚动"
    >
      <div class="heat-main">
        <div class="months" aria-hidden="true">
          <span v-for="month in 12" :key="month">{{ month }}月</span>
        </div>
        <div v-if="loading" class="heat-empty" aria-hidden="true">
          <i v-for="index in skeletonCells" :key="index"></i>
        </div>
        <div v-else class="heat" role="img" :aria-label="heatmapLabel">
          <i
            v-for="(cell, index) in cells"
            :key="index"
            :class="cellClass(cell)"
            :title="cellTitle(cell)"
          ></i>
        </div>
      </div>
    </div>
    <div class="heat-side">
      <div class="hs-row">{{ displayYear }} 年 · {{ kindLabel }}</div>
      <div class="hs-row">
        <span
          >活跃 <b class="num">{{ activeDays }}</b> 天</span
        >
        <span
          >最长连续 <b class="num">{{ longestStreak }}</b> 天</span
        >
      </div>
      <div class="hs-row">最近提交 {{ lastSubmitText }}</div>
      <div class="hs-row">同步 {{ lastSyncText }}</div>
      <div class="hs-row only-640 muted">← 左右滑动看全年</div>
      <div class="hs-row hs-legend">
        <span>少</span>
        <i class="sq"></i>
        <i class="sq l1"></i>
        <i class="sq l2"></i>
        <i class="sq l3"></i>
        <i class="sq l4"></i>
        <span>多</span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import { formatMonthDayTime } from "@/shared/utils/datetime"
import {
  buildYearHeatmapCells,
  heatmapActiveDays,
  heatmapLongestStreak,
  type HeatmapCell,
  type HeatmapDatum,
} from "@/shared/utils/heatmapYear"
import { shanghaiDateParts } from "@/shared/utils/date"

/**
 * 年度提交热力图卡（PR2 首页 / PR6 训练页复用）。
 *
 * 结构：demo .card.heat-card = 方格区（.heat-scroll > .heat-main > .months + .heat）
 *       + 右侧信息栏（.heat-side）。无卡头、无单独图例行（图例并入信息栏最后一行）。
 *
 * props 约定（稳定，PR6 直接复用）：
 * - data: 热力图接口数据 [{ date: "YYYY-MM-DD", count }]
 * - year: 展示年份（默认当前上海年）
 * - lastSubmitAt / lastSyncAt: 秒级时间戳，信息栏「最近提交 / 同步」用
 * - loading / error / errorTitle: 五态（error 非空显示卡内错误条 + 重试）
 * - kindLabel: 信息栏指标名（默认「提交」，训练页可传「AC」）
 *
 * emits: retry —— error 态点「重试」时由父组件重新拉数据。
 */
const props = withDefaults(
  defineProps<{
    data?: HeatmapDatum[]
    year?: number
    lastSubmitAt?: number | string
    lastSyncAt?: number | string
    loading?: boolean
    error?: string
    errorTitle?: string
    kindLabel?: string
  }>(),
  {
    data: () => [],
    year: 0,
    lastSubmitAt: 0,
    lastSyncAt: 0,
    loading: false,
    error: "",
    errorTitle: "热力图加载失败",
    kindLabel: "提交",
  },
)

const emit = defineEmits<{ retry: [] }>()

/** 53 周 x 7 天的骨架格数（与 demo 371 格一致） */
const skeletonCells = 53 * 7

const displayYear = computed(() => {
  const year = Number(props.year)
  if (Number.isInteger(year) && year > 1970) return year
  return shanghaiDateParts(new Date()).year
})

const cells = computed(() => buildYearHeatmapCells(displayYear.value, props.data))
const activeDays = computed(() => heatmapActiveDays(cells.value))
const longestStreak = computed(() => heatmapLongestStreak(cells.value))
const lastSubmitText = computed(() => formatMonthDayTime(props.lastSubmitAt))
const lastSyncText = computed(() => formatMonthDayTime(props.lastSyncAt))
const heatmapLabel = computed(
  () =>
    String(displayYear.value) +
    " 年" +
    props.kindLabel +
    "热力图：活跃 " +
    String(activeDays.value) +
    " 天，最长连续 " +
    String(longestStreak.value) +
    " 天",
)

const cellClass = (cell: HeatmapCell | null): string =>
  cell && cell.level > 0 ? "l" + String(cell.level) : ""

const cellTitle = (cell: HeatmapCell | null): string | undefined =>
  cell ? cell.date + " · " + String(cell.count) + " 次" + props.kindLabel : undefined

/* ≤640 时热力图是 898px 定宽横向滚动，默认滚到最近一周（demo heatScroll 行为） */
const scrollEl = ref<HTMLElement | null>(null)

const scrollToLatest = () => {
  const el = scrollEl.value
  if (!el) return
  if (el.scrollWidth > el.clientWidth) {
    el.scrollLeft = el.scrollWidth
  }
}

onMounted(() => {
  void nextTick(scrollToLatest)
  window.addEventListener("resize", scrollToLatest)
})

onBeforeUnmount(() => {
  window.removeEventListener("resize", scrollToLatest)
})

watch([() => props.data, () => props.loading, () => props.year], async () => {
  await nextTick()
  scrollToLatest()
})
</script>
