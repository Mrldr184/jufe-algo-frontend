<template>
  <section class="card" data-testid="stats-summary">
    <div class="card-h">
      <div class="card-t">刷题总览</div>
      <div class="card-s">{{ periodLabel }} · 数据来自统计服务</div>
    </div>
    <div class="card-b">
      <ErrorState
        v-if="errorText"
        title="统计加载失败"
        :message="errorText"
        @retry="$emit('retry')"
      />

      <LoadingState v-else-if="loading" title="正在统计" subtitle="" :height="90" />

      <template v-else-if="statistics">
        <div class="grid grid-even4">
          <div class="metric">
            <div class="stat-label" data-testid="stat-label">
              {{ periodMetricLabel("已解决题数") }}
            </div>
            <div class="stat-value stat-value-lg num" data-testid="stat-solved">
              {{ nullableCountText(statistics.solved_problems) }}
            </div>
          </div>
          <div class="metric">
            <div class="stat-label" data-testid="stat-label">
              {{ periodMetricLabel("AC 次数") }}
            </div>
            <div class="stat-value stat-value-lg num" data-testid="stat-ac-submits">
              {{ nullableCountText(statistics.ac_submits) }}
            </div>
          </div>
          <div class="metric">
            <div class="stat-label" data-testid="stat-label">
              {{ periodMetricLabel("提交次数") }}
            </div>
            <div class="stat-value stat-value-lg num" data-testid="stat-submits">
              {{ nullableCountText(statistics.submits) }}
            </div>
          </div>
          <div class="metric">
            <div class="stat-label" data-testid="stat-label">活跃天数</div>
            <div class="stat-value stat-value-lg num">
              {{ nullableCountText(statistics.active_days) }}
            </div>
          </div>
        </div>

        <p class="meta">
          <span class="stat-label" data-testid="stat-label">最近提交</span>
          <span class="muted num">{{ formatMonthDayTime(statistics.last_submit_at) }}</span>
        </p>

        <!-- 力扣「无流水」只在时间窗/明细处说明，不能把 null 显示成 0 -->
        <p v-if="note" class="note" data-testid="availability-note">{{ note }}</p>
      </template>

      <EmptyState
        v-else
        title="还没有统计数据"
        description="绑定 OJ 账号并同步一次后这里会出现统计数据"
        icon="inbox"
      />
    </div>
  </section>
</template>

<script setup lang="ts">
/**
 * 统计战报卡：三数（已解决题数 / AC 次数 / 提交次数）+ 活跃天数 + 最近提交。
 *
 * 词表是全站唯一叫法（《统计怎么算》）：已解决题数、AC 次数、提交次数。
 * CAREER 的三数已含力扣，因此**不再单列「生涯 AC」**。
 * 非 CAREER 周期把周期名当前缀（本周已解决题数…）；CAREER 不加前缀，
 * 周期只出现在卡头，避免「生涯已解决题数」这种同义重复。
 *
 * **null 语义**：后端用 availability + null 表达"该平台不提供时间窗明细"，
 * 缺失字段显示「—」，绝不当 0；有 excluded_platforms 时给出「时间窗不含」的说明。
 */
import { computed } from "vue"
import EmptyState from "@/shared/ui/states/EmptyState.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import LoadingState from "@/shared/ui/states/LoadingState.vue"
import { formatMonthDayTime } from "@/shared/utils/datetime"
import { platformLabelOf } from "@/shared/utils/platform"
import { availabilityNote, nullableCountText } from "../availability"
import type { UserStatistics } from "../api"

const props = withDefaults(
  defineProps<{
    statistics: UserStatistics | null
    loading?: boolean
    errorText?: string
  }>(),
  { loading: false, errorText: "" },
)

defineEmits<{ retry: [] }>()

const PERIOD_LABELS: Record<string, string> = {
  TODAY: "今日",
  WEEK: "本周",
  MONTH: "本月",
  YEAR: "本年",
  CAREER: "生涯",
}

const periodLabel = computed(() => PERIOD_LABELS[props.statistics?.period ?? "CAREER"] ?? "本期")
const isCareer = computed(() => (props.statistics?.period ?? "CAREER") === "CAREER")

/** 非 CAREER 周期给三数加周期前缀；CAREER 的周期信息只在卡头出现一次 */
const periodMetricLabel = (label: string): string =>
  isCareer.value ? label : periodLabel.value + label

const note = computed(() => availabilityNote(props.statistics?.availability, platformLabelOf))
</script>

<style scoped>
.metric {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}
.meta {
  display: flex;
  align-items: baseline;
  gap: 8px;
  margin: 0;
}
@media (max-width: 640px) {
  .grid-even4 {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
