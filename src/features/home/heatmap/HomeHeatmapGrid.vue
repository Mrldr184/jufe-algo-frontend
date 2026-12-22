<template>
  <div class="hhm-body">
    <div
      ref="scrollEl"
      class="hhm-scroll"
      data-testid="home-heatmap-scroll"
      tabindex="0"
      role="region"
      aria-label="年度热力图"
    >
      <div class="hhm-canvas">
        <div class="hhm-grid">
          <div class="hhm-days" aria-hidden="true">
            <span
              v-for="label in weekdayLabels"
              :key="label.text"
              data-testid="home-heatmap-weekday"
              :style="{ gridRow: label.row }"
              >{{ label.text }}</span
            >
          </div>
          <div class="hhm-months" aria-hidden="true" :style="columnsStyle">
            <span
              v-for="label in monthLabels"
              :key="label.month"
              data-testid="home-heatmap-month"
              :style="{ gridColumn: label.column }"
              >{{ label.month }}月</span
            >
          </div>
          <div
            ref="cellsEl"
            class="hhm-cells"
            data-testid="home-heatmap-grid"
            role="group"
            :aria-label="heatmapLabel"
            :style="columnsStyle"
            @mouseleave="hoverIndex = null"
          >
            <template v-for="(cell, index) in cells" :key="index">
              <button
                v-if="cell"
                type="button"
                class="hhm-cell"
                :class="[cellClass(cell), { 'is-active': displayIndex === index }]"
                :data-date="cell.date"
                :data-index="index"
                :tabindex="index === tabStopIndex ? 0 : -1"
                :aria-label="cellAria(cell)"
                :title="cellAria(cell)"
                @mouseenter="hoverIndex = index"
                @focus="onCellFocus(index)"
                @blur="onCellBlur"
                @keydown="onKeydown($event, index)"
              ></button>
              <i v-else class="hhm-cell hhm-pad" aria-hidden="true"></i>
            </template>
          </div>
        </div>
      </div>
    </div>

    <div class="hhm-side">
      <div class="hhm-readout" data-testid="heatmap-readout" aria-live="polite">
        {{ readoutText }}
      </div>
      <div class="hhm-meta">{{ year }} 年 · {{ kindLabel }}</div>
      <div class="hhm-meta">
        活跃 <b class="num">{{ activeDays }}</b> 天
        <span aria-hidden="true">·</span>
        最长连续 <b class="num">{{ longestStreak }}</b> 天
      </div>
      <div class="hhm-legend" aria-hidden="true">
        <span>少</span>
        <i class="hhm-sq"></i><i class="hhm-sq l1"></i><i class="hhm-sq l2"></i>
        <i class="hhm-sq l3"></i><i class="hhm-sq l4"></i>
        <span>多</span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue"
import { shanghaiDateParts } from "@/shared/utils/date"
import { heatmapActiveDays, heatmapLongestStreak } from "@/shared/utils/heatmapYear"
import { homeHeatmapMonthLabels, type HomeHeatmapCell } from "./grid"

const props = defineProps<{
  cells: ReadonlyArray<HomeHeatmapCell | null>
  year: number
  kindLabel: string
}>()

const weekdayLabels = [
  { row: 1, text: "周一" },
  { row: 3, text: "周三" },
  { row: 5, text: "周五" },
]
const weeks = computed(() => Math.max(1, Math.ceil(props.cells.length / 7)))
const monthLabels = computed(() => homeHeatmapMonthLabels(props.cells))
const columnsStyle = computed(() => ({
  gridTemplateColumns: "repeat(" + String(weeks.value) + ", minmax(0, 1fr))",
}))
const activeDays = computed(() => heatmapActiveDays(props.cells))
const longestStreak = computed(() => heatmapLongestStreak(props.cells))
const heatmapLabel = computed(
  () =>
    String(props.year) +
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
const pickDefaultIndex = (list: ReadonlyArray<HomeHeatmapCell | null>): number => {
  const today = todayKey()
  const todayIndex = list.findIndex((cell) => cell?.date === today)
  if (todayIndex >= 0) return todayIndex
  for (let index = list.length - 1; index >= 0; index -= 1) {
    if (list[index]) return index
  }
  return 0
}

const tabStopIndex = ref(pickDefaultIndex(props.cells))
const activeIndex = ref<number | null>(null)
const hoverIndex = ref<number | null>(null)
const displayIndex = computed(() => hoverIndex.value ?? activeIndex.value ?? tabStopIndex.value)
const displayCell = computed<HomeHeatmapCell | null>(() => props.cells[displayIndex.value] ?? null)
const cellAria = (cell: HomeHeatmapCell): string =>
  cell.unavailable
    ? cell.date + " · " + props.kindLabel + "每日明细不可用"
    : cell.date + " · " + String(cell.count) + " 次" + props.kindLabel
const readoutText = computed(() => {
  const cell = displayCell.value
  return cell ? cellAria(cell) : "悬停或聚焦格子查看每日数据"
})
const cellClass = (cell: HomeHeatmapCell): string => {
  if (cell.unavailable) return "is-unavailable"
  return cell.level > 0 ? "l" + String(cell.level) : ""
}

const cellsEl = ref<HTMLElement | null>(null)
const scrollEl = ref<HTMLElement | null>(null)
const focusCell = (index: number): void => {
  tabStopIndex.value = index
  activeIndex.value = index
  hoverIndex.value = null
  void nextTick(() => {
    cellsEl.value?.querySelector<HTMLButtonElement>('[data-index="' + String(index) + '"]')?.focus()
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
  while (index >= 0 && index < props.cells.length) {
    if (props.cells[index]) return index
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
  else if (event.key === "End") target = nearestRealCell(props.cells.length - 1, -1)
  if (target === null || target === index) return
  event.preventDefault()
  focusCell(target)
}

const scrollToLatest = (): void => {
  const el = scrollEl.value
  if (el && el.scrollWidth > el.clientWidth) el.scrollLeft = el.scrollWidth
}
onMounted(() => {
  void nextTick(scrollToLatest)
  window.addEventListener("resize", scrollToLatest)
})
onBeforeUnmount(() => {
  window.removeEventListener("resize", scrollToLatest)
})
watch(
  () => props.cells,
  async (next) => {
    hoverIndex.value = null
    activeIndex.value = null
    tabStopIndex.value = pickDefaultIndex(next)
    await nextTick()
    scrollToLatest()
  },
)
</script>
