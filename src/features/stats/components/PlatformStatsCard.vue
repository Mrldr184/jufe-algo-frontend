<template>
  <section class="card" data-testid="stats-platforms">
    <div class="card-h">
      <div class="card-t">平台维度</div>
    </div>
    <div class="card-b">
      <ErrorState
        v-if="errorText"
        title="平台统计加载失败"
        :message="errorText"
        @retry="$emit('retry')"
      />

      <LoadingState v-else-if="loading" title="正在读取平台统计" subtitle="" :height="90" />

      <EmptyState
        v-else-if="rows.length === 0"
        title="还没有绑定账号"
        description="绑定 OJ 账号并同步一次后，这里会显示各平台统计"
        icon="inbox"
      >
        <AppButton
          size="sm"
          variant="primary"
          data-testid="platform-empty-bind"
          @click="$emit('bind')"
        >
          去绑定 OJ
        </AppButton>
      </EmptyState>

      <AppTable
        v-else
        :columns="columns"
        :rows="rows"
        :row-key="(row) => String(row.platform ?? '')"
      >
        <template #cell-platform="{ row }">
          <span class="pf">
            <i class="pdot" :data-platform="String(row.platform)" aria-hidden="true"></i>
            {{ platformLabelOf(String(row.platform)) }}
          </span>
        </template>
        <template #cell-bound="{ row }">
          <span class="st" :class="row.bound ? 'ok' : 'none'">{{
            row.bound ? "已绑定" : "未绑定"
          }}</span>
        </template>
        <template #cell-solved="{ row }">
          <span class="num" data-testid="platform-solved">{{ row.solvedText }}</span>
        </template>
        <template #cell-submits="{ row }">
          <span class="num" data-testid="platform-submits">{{ row.submitsText }}</span>
        </template>
        <template #cell-ac-submits="{ row }">
          <span class="num" data-testid="platform-ac-submits">{{ row.acSubmitsText }}</span>
        </template>
      </AppTable>
    </div>
  </section>
</template>

<script setup lang="ts">
/**
 * 平台维度卡：平台 / 绑定 / 已解决 / 提交 / AC 次数五列。
 *
 * 三数逐平台直出（力扣来自平台快照，与其它五个事实平台同权展示，不再「仅汇总」）；
 * 未绑定平台三数为 null → 「—」，缺失数值一律「—」。**不出现 0 兜底**。
 * 「力扣没有流水」只在流水/时间窗/热力图处说明，这里不重复。
 * 空态给「去绑定 OJ」出口，跳转由页面消费 bind 事件完成。
 */
import { computed } from "vue"
import AppButton from "@/shared/ui/AppButton.vue"
import AppTable, { type TableColumn } from "@/shared/ui/AppTable.vue"
import EmptyState from "@/shared/ui/states/EmptyState.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import LoadingState from "@/shared/ui/states/LoadingState.vue"
import { platformLabelOf } from "@/shared/utils/platform"
import { nullableCountText } from "../availability"
import type { PlatformStatisticsList } from "../api"

const props = withDefaults(
  defineProps<{
    platforms: PlatformStatisticsList | null
    loading?: boolean
    errorText?: string
  }>(),
  { loading: false, errorText: "" },
)

defineEmits<{ retry: []; bind: [] }>()

const columns: TableColumn[] = [
  { key: "platform", title: "平台" },
  { key: "bound", title: "绑定" },
  { key: "solved", title: "已解决", align: "right" },
  { key: "submits", title: "提交", align: "right" },
  { key: "ac-submits", title: "AC 次数", align: "right" },
]

const rows = computed<Record<string, unknown>[]>(() =>
  (props.platforms?.items ?? []).map((stat) => ({
    platform: stat.platform,
    bound: stat.bound,
    solvedText: nullableCountText(stat.solved),
    submitsText: nullableCountText(stat.submits),
    acSubmitsText: nullableCountText(stat.ac_submits),
  })),
)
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
.card-b {
  padding: 16px;
}
.pf {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  color: var(--ink-2);
}
.pdot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  display: inline-block;
  background: var(--ink-3);
}
.pdot[data-platform="CODEFORCES"] {
  background: var(--oj-codeforces);
}
.pdot[data-platform="ATCODER"] {
  background: var(--oj-atcoder);
}
.pdot[data-platform="NOWCODER"] {
  background: var(--oj-nowcoder);
}
.pdot[data-platform="LUOGU"] {
  background: var(--oj-luogu);
}
.pdot[data-platform="LEETCODE"] {
  background: var(--oj-leetcode);
}
.pdot[data-platform="QOJ"] {
  background: var(--oj-qoj);
}
.num {
  font-variant-numeric: tabular-nums;
}
</style>
