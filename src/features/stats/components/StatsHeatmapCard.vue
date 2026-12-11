<template>
  <section class="card" data-testid="stats-heatmap">
    <div class="card-h">
      <div class="card-t">近 365 天热力图</div>
      <div class="card-s">
        {{ mode === "AC" ? "按每日 AC 题数" : "按每日提交次数" }}
        <template v-if="acUnavailable"> · 每日 AC 明细不可用（力扣采样）</template>
      </div>
      <div class="card-h-actions">
        <AppButton
          size="sm"
          :variant="mode === 'SUBMIT' ? 'primary' : 'default'"
          data-testid="heatmap-mode-submit"
          @click="$emit('mode', 'SUBMIT')"
          >提交</AppButton
        >
        <AppButton
          size="sm"
          :variant="mode === 'AC' ? 'primary' : 'default'"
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

      <LoadingState v-else-if="loading" title="正在读取热力图" subtitle="" :height="120" />

      <template v-else-if="heatmap">
        <HeatmapCard
          :data="cells"
          :loading="false"
          :year="year"
          :kind-label="mode === 'AC' ? 'AC' : '提交'"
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
 * 热力图卡（W3e-03）：数据来自 OJD /statistics/heatmap。
 *
 * AC 模式注意：day.ac 为 null 表示该平台无每日 AC 明细（力扣），
 * 这里既不做 0 兜底，也不把 null 当 0 画格子，而是显式提示「仅汇总」。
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
  }>(),
  { mode: "SUBMIT", loading: false, errorText: "" },
)

defineEmits<{ retry: []; mode: [mode: HeatmapMode] }>()

const acUnavailable = computed(() => heatmapAcUnavailable(props.heatmap?.availability))

/** 选中的模式取不到明细时，格子按提交数画（不把 null 当 0） */
const cells = computed(() => {
  const days = props.heatmap?.days ?? []
  return days.map((day) => {
    const source = props.mode === "AC" ? day.ac : day.submits
    return {
      date: day.date,
      // null 表示不可用：用 -1 让 HeatmapCard 视为占位（不画成 0 的浅色实心）
      count: source === null || source === undefined ? -1 : source,
    }
  })
})

const year = computed(() => {
  const to = props.heatmap?.to ?? ""
  const parsed = Number(to.slice(0, 4))
  return Number.isFinite(parsed) && parsed > 0 ? parsed : new Date().getFullYear()
})

const totalsText = computed(() => {
  const totals = props.heatmap?.totals
  if (!totals) return ""
  return (
    "合计提交 " + nullableCountText(totals.submits) + " · 合计 AC " + nullableCountText(totals.ac)
  )
})
</script>

<style scoped>
.card {
  border: 1px solid var(--line);
  border-radius: var(--r-card);
  background: var(--card);
}
.card-h {
  padding: 14px 16px;
  border-bottom: 1px solid var(--line);
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
.card-t {
  font-size: 14px;
  font-weight: var(--fw-bold);
  color: var(--ink);
}
.card-s {
  font-size: 12px;
  color: var(--ink-3);
}
.card-h-actions {
  display: flex;
  gap: 6px;
}
.card-b {
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.note {
  margin: 0;
  font-size: 12px;
  color: var(--ink-3);
}
</style>
