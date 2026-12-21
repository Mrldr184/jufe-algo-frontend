<template>
  <section class="card" data-testid="stats-heatmap" :aria-busy="loading ? 'true' : undefined">
    <div class="card-h">
      <div class="card-t">{{ title }}</div>
      <div class="card-s">
        {{ displayMode === "AC" ? "按每日 AC 题数" : "按每日提交次数" }}
        <template v-if="acUnavailable"> · 每日 AC 明细不可用（力扣采样）</template>
      </div>
      <div class="r">
        <template v-if="yearOptions.length">
          <AppButton
            v-for="option in yearOptions"
            :key="option"
            size="sm"
            :variant="selectedYear === option ? 'primary' : 'default'"
            :aria-pressed="selectedYear === option"
            :data-testid="'heatmap-year-' + option"
            @click="$emit('year', option)"
            >{{ option }} 年</AppButton
          >
        </template>
        <AppButton
          size="sm"
          :variant="mode === 'SUBMIT' ? 'primary' : 'default'"
          :aria-pressed="mode === 'SUBMIT'"
          data-testid="heatmap-mode-submit"
          @click="$emit('mode', 'SUBMIT')"
          >提交</AppButton
        >
        <AppButton
          size="sm"
          :variant="mode === 'AC' ? 'primary' : 'default'"
          :aria-pressed="mode === 'AC'"
          data-testid="heatmap-mode-ac"
          @click="$emit('mode', 'AC')"
          >AC</AppButton
        >
      </div>
    </div>
    <div class="card-b">
      <ErrorState
        v-if="errorText"
        title="热力图加载失败"
        :message="errorText"
        @retry="$emit('retry')"
      />

      <LoadingState
        v-else-if="loading && !heatmap"
        title="正在读取热力图"
        subtitle=""
        :height="120"
      />

      <template v-else-if="heatmap">
        <HeatmapCard
          :data="cells"
          :loading="false"
          :year="displayYear"
          :kind-label="displayMode === 'AC' ? 'AC' : '提交'"
          :error="''"
        />
        <p v-if="acUnavailable" class="note" data-testid="heatmap-aggregate-note">
          {{ AGGREGATE_ONLY_TEXT }}模式：该账号存在无每日明细的平台（力扣），这些平台的每日 AC
          不计入。
        </p>
        <p v-else-if="totalsText" class="note">{{ totalsText }}</p>
      </template>

      <EmptyState
        v-else
        title="没有热力图数据"
        description="同步一次 OJ 数据后再来看看"
        icon="inbox"
      />
    </div>
  </section>
</template>

<script setup lang="ts">
/**
 * 热力图卡：数据来自 OJD /statistics/heatmap。
 *
 * 换年份 / 换模式时保留旧内容到新响应到达（根节点 aria-busy），避免整卡闪成骨架；
 * AC 模式 day.ac 为 null 时不当 0 画格，而是显式提示「仅汇总」。
 */
import { computed } from "vue"
import AppButton from "@/shared/ui/AppButton.vue"
import EmptyState from "@/shared/ui/states/EmptyState.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import LoadingState from "@/shared/ui/states/LoadingState.vue"
import HeatmapCard from "./HeatmapCard.vue"
import { AGGREGATE_ONLY_TEXT, heatmapAcUnavailable, nullableCountText } from "../availability"
import type { Heatmap, HeatmapMode } from "../api"

const props = withDefaults(
  defineProps<{
    heatmap: Heatmap | null
    mode?: HeatmapMode
    loading?: boolean
    errorText?: string
    title?: string
    year?: number
    yearOptions?: number[]
  }>(),
  {
    mode: "SUBMIT",
    loading: false,
    errorText: "",
    title: "近 365 天热力图",
    year: 0,
    yearOptions: () => [],
  },
)

defineEmits<{ retry: []; mode: [mode: HeatmapMode]; year: [year: number] }>()

const acUnavailable = computed(() => heatmapAcUnavailable(props.heatmap?.availability))

const yearFromHeatmap = computed(() => {
  const to = props.heatmap?.to ?? ""
  const parsed = Number(to.slice(0, 4))
  return Number.isFinite(parsed) && parsed > 1970 ? parsed : 0
})

/** 按钮高亮跟随请求选择；响应回来前旧图仍按响应自己的年份/模式渲染。 */
const selectedYear = computed(() => (props.year > 1970 ? props.year : yearFromHeatmap.value))
const displayYear = computed(() => yearFromHeatmap.value || selectedYear.value)
const displayMode = computed<HeatmapMode>(() => (props.heatmap ? props.heatmap.mode : props.mode))

/** 选中的模式取不到明细时，格子按 -1 占位（不把 null 当 0） */
const cells = computed(() => {
  const days = props.heatmap?.days ?? []
  return days.map((day) => {
    const source = displayMode.value === "AC" ? day.ac : day.submits
    return {
      date: day.date,
      count: source === null || source === undefined ? -1 : source,
    }
  })
})

const totalsText = computed(() => {
  const totals = props.heatmap?.totals
  if (!totals) return ""
  return (
    "合计提交 " + nullableCountText(totals.submits) + " · 合计 AC " + nullableCountText(totals.ac)
  )
})
</script>
