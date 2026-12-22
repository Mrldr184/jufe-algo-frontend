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
        <div class="heat-grid">
          <div class="heat-days" aria-hidden="true">
            <span
              v-for="label in weekdayLabels"
              :key="label.text"
              :style="{ gridRow: label.row }"
              >{{ label.text }}</span
            >
          </div>
          <div class="months" aria-hidden="true" :style="monthGridStyle">
            <span
              v-for="label in monthLabels"
              :key="label.month"
              :style="{ gridColumn: label.column + ' / span 3' }"
              >{{ label.month }}月</span
            >
          </div>
          <div v-if="loading" class="heat-empty" aria-hidden="true">
            <i v-for="index in skeletonCells" :key="index"></i>
          </div>
          <div
            v-else
            ref="gridEl"
            class="heat"
            role="group"
            :aria-label="heatmapLabel"
            @mouseleave="hoverIndex = null"
          >
            <template v-for="(cell, index) in cells" :key="index">
              <button
                v-if="cell"
                type="button"
                class="hc"
                :class="[cellClass(cell), { 'is-active': displayIndex === index }]"
                :data-index="index"
                :data-date="cell.date"
                :tabindex="index === tabStopIndex ? 0 : -1"
                :aria-label="cellAria(cell)"
                :title="cellAria(cell)"
                @mouseenter="hoverIndex = index"
                @focus="onCellFocus(index)"
                @blur="onCellBlur"
                @keydown="onKeydown($event, index)"
              ></button>
              <i v-else class="hc pad" aria-hidden="true"></i>
            </template>
          </div>
        </div>
      </div>
    </div>
    <div class="heat-side">
      <div class="hs-row hs-readout" data-testid="heatmap-readout" aria-live="polite">
        {{ readoutText }}
      </div>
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
  heatmapMonthLabels,
  type HeatmapCell,
  type HeatmapDatum,
} from "@/shared/utils/heatmapYear"
import { shanghaiDateParts } from "@/shared/utils/date"

/**
 * 年度热力图卡：周一起始的 7 行 × 53/54 周网格 + 月份 / 星期标记 + 右侧信息栏。
 *
 * 格子用 roving tabindex：整张图只占一个 Tab 位，方向键按日/周移动焦点，
 * hover / focus 时高亮当前格并在信息栏显示日期与次数。
 * count < 0 表示该格每日明细不可用（AC 模式的力扣），不当 0 也不显示负数。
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

const skeletonCells = 53 * 7
const weekdayLabels = [
  { row: 1, text: "周一" },
  { row: 3, text: "周三" },
  { row: 5, text: "周五" },
]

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
const weeks = computed(() => Math.max(1, Math.ceil(cells.value.length / 7)))
const monthLabels = computed(() => heatmapMonthLabels(cells.value))
const monthGridStyle = computed(() => ({
  gridTemplateColumns: "repeat(" + weeks.value + ", minmax(0, 1fr))",
}))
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

const padTwo = (value: number): string => (value < 10 ? "0" + value : String(value))
const todayKey = (): string => {
  const parts = shanghaiDateParts(new Date())
  return parts.year + "-" + padTwo(parts.month) + "-" + padTwo(parts.day)
}
const pickDefaultIndex = (list: ReadonlyArray<HeatmapCell | null>): number => {
  const today = todayKey()
  const todayIndex = list.findIndex((cell) => cell?.date === today)
  if (todayIndex >= 0) return todayIndex
  for (let index = list.length - 1; index >= 0; index -= 1) {
    if (list[index]) return index
  }
  return 0
}

const tabStopIndex = ref(pickDefaultIndex(cells.value))
const activeIndex = ref<number | null>(null)
const hoverIndex = ref<number | null>(null)
const displayIndex = computed(() => hoverIndex.value ?? activeIndex.value ?? tabStopIndex.value)
const displayCell = computed<HeatmapCell | null>(() => cells.value[displayIndex.value] ?? null)

const countTextOf = (cell: HeatmapCell): string =>
  cell.count < 0 ? "明细不可用" : String(cell.count) + " 次" + props.kindLabel
const cellAria = (cell: HeatmapCell): string => cell.date + " · " + countTextOf(cell)
const readoutText = computed(() => {
  const cell = displayCell.value
  if (!cell) return "悬停或聚焦格子查看每日数据"
  if (cell.count < 0) return cell.date + " · " + props.kindLabel + "每日明细不可用"
  return cell.date + " · " + String(cell.count) + " 次" + props.kindLabel
})

const cellClass = (cell: HeatmapCell): string => (cell.count > 0 ? "l" + String(cell.level) : "")

const gridEl = ref<HTMLElement | null>(null)
const focusCell = (index: number): void => {
  tabStopIndex.value = index
  activeIndex.value = index
  hoverIndex.value = null
  void nextTick(() => {
    gridEl.value?.querySelector<HTMLButtonElement>('[data-index="' + String(index) + '"]')?.focus()
  })
}
const onCellFocus = (index: number): void => {
  tabStopIndex.value = index
  activeIndex.value = index
  hoverIndex.value = null
}
const onCellBlur = (): void => {
  activeIndex.value = null
}
const nearestRealCell = (start: number, direction: 1 | -1): number | null => {
  let index = start
  while (index >= 0 && index < cells.value.length) {
    if (cells.value[index]) return index
    index += direction
  }
  return null
}
const onKeydown = (event: KeyboardEvent, index: number): void => {
  let target: number | null = null
  if (event.key === "ArrowLeft") target = nearestRealCell(index - 7, -1)
  else if (event.key === "ArrowRight") target = nearestRealCell(index + 7, 1)
  else if (event.key === "ArrowUp") target = nearestRealCell(index - 1, -1)
  else if (event.key === "ArrowDown") target = nearestRealCell(index + 1, 1)
  else if (event.key === "Home") target = nearestRealCell(0, 1)
  else if (event.key === "End") target = nearestRealCell(cells.value.length - 1, -1)
  if (target === null) return
  event.preventDefault()
  focusCell(target)
}

/* ≤640 时热力图定宽横向滚动，默认滚到最近一周 */
const scrollEl = ref<HTMLElement | null>(null)
const scrollToLatest = (): void => {
  const el = scrollEl.value
  if (!el) return
  if (el.scrollWidth > el.clientWidth) el.scrollLeft = el.scrollWidth
}

onMounted(() => {
  void nextTick(scrollToLatest)
  window.addEventListener("resize", scrollToLatest)
})
onBeforeUnmount(() => {
  window.removeEventListener("resize", scrollToLatest)
})

watch(cells, (next) => {
  hoverIndex.value = null
  activeIndex.value = null
  tabStopIndex.value = pickDefaultIndex(next)
  void nextTick(scrollToLatest)
})
</script>
