<template>
  <div class="card">
    <div class="card-h">
      <div class="card-t">团队统计</div>
      <div class="card-s">OJ 统计快照 · 已解散团队仍可查历史</div>
      <div class="r">
        <AppButton
          size="sm"
          :disabled="loading"
          data-testid="stats-refresh"
          @click="$emit('retry')"
        >
          刷新
        </AppButton>
      </div>
    </div>
    <div class="card-b">
      <LoadingState v-if="loading" title="正在读取团队统计" subtitle="" :height="110" />
      <ErrorState
        v-else-if="error"
        title="团队统计加载失败"
        :message="error"
        @retry="$emit('retry')"
      />
      <EmptyState
        v-else-if="!statistics"
        title="暂无团队统计"
        description="统计快照尚未生成，稍后再试"
        compact
      />
      <div v-else class="stats" data-testid="team-stats">
        <div v-for="item in items" :key="item.key" class="stat">
          <div class="k">{{ item.label }}</div>
          <div class="v num">{{ item.value }}</div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * 团队统计卡（W4-11 / OJD GET /api/teams/{id}/statistics）：
 * 五态拆分（loading / error+retry / empty / data），数值 0 与「不可用」分开 ——
 * active_members 缺失显示「—」，绝不兜成 0。
 */
import { computed } from "vue"
import AppButton from "@/shared/ui/AppButton.vue"
import EmptyState from "@/shared/ui/states/EmptyState.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import LoadingState from "@/shared/ui/states/LoadingState.vue"
import { teamNumberText } from "../format"
import type { TeamStatistics } from "../api"

const props = withDefaults(
  defineProps<{
    statistics?: TeamStatistics | null
    loading?: boolean
    error?: string
  }>(),
  {
    statistics: null,
    loading: false,
    error: "",
  },
)

defineEmits<{ retry: [] }>()

const items = computed(() => [
  { key: "members", label: "成员数", value: teamNumberText(props.statistics?.members) },
  { key: "total", label: "累计已解决", value: teamNumberText(props.statistics?.total_ac) },
  { key: "week", label: "本周已解决", value: teamNumberText(props.statistics?.week_ac) },
  { key: "avg", label: "人均已解决", value: teamNumberText(props.statistics?.avg_ac) },
  {
    key: "active",
    label: "本周活跃",
    value: teamNumberText(props.statistics?.active_members),
  },
])
</script>

<style scoped>
.stats {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 12px;
  padding: 4px 0 8px;
}
.stat {
  min-width: 0;
  padding: 10px 12px;
  border: 1px solid var(--line-soft);
  border-radius: 10px;
  background: var(--card-2);
}
.k {
  font-size: var(--fs-xs);
  line-height: var(--lh-xs);
  color: var(--ink-2);
}
.v {
  margin-top: 2px;
  font-size: 18px;
  line-height: 26px;
  font-weight: var(--fw-bold);
  color: var(--ink);
}
@media (max-width: 860px) {
  .stats {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
@media (max-width: 480px) {
  .stats {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
