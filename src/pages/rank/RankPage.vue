<template>
  <section class="page">
    <PageHeader :crumbs="crumbs">
      <AppButton v-if="canExport" size="sm" data-testid="rank-export" @click="exportOpen = true">
        导出
      </AppButton>
      <AppButton size="sm" :disabled="loading" data-testid="rank-refresh" @click="refresh"
        >刷新</AppButton
      >
    </PageHeader>

    <div class="card">
      <div class="card-b filters">
        <label class="fld">
          <span>范围</span>
          <select
            :value="scope"
            data-testid="rank-scope"
            @change="onScope(($event.target as HTMLSelectElement).value)"
          >
            <option v-for="option in scopeOptions" :key="option.value" :value="option.value">
              {{ option.label }}
            </option>
          </select>
        </label>

        <label class="fld">
          <span>周期</span>
          <select
            :value="period"
            data-testid="rank-period"
            @change="onPeriod(($event.target as HTMLSelectElement).value)"
          >
            <option value="CAREER">生涯</option>
            <option value="WEEK">本周</option>
          </select>
        </label>
      </div>
    </div>

    <!-- 游标失效是「可恢复」错误：给人话 + 明确的重试按钮 -->
    <div v-if="cursorError" class="card warn-card" data-testid="cursor-error">
      <div class="card-b">
        <p class="warn">{{ errorText }}</p>
        <AppButton size="sm" variant="primary" data-testid="cursor-retry" @click="recover">
          回到第一页重试
        </AppButton>
      </div>
    </div>

    <div class="card" data-testid="layout-card">
      <div class="card-b">
        <p v-if="rankGeneratedText" class="snapshot" data-testid="rank-generated-at">
          {{ rankGeneratedText }}
        </p>
        <RankingTable
          :rows="rows as unknown as Record<string, unknown>[]"
          :loading="loading"
          :error-text="cursorError ? '' : errorText"
          @retry="refresh"
        >
          <template #empty>
            <AppButton size="sm" data-testid="empty-refresh-rank" @click="refresh">刷新</AppButton>
          </template>
        </RankingTable>
        <CursorPager
          :has-prev="hasPrev"
          :has-next="hasNext"
          :depth="depth"
          :disabled="loading"
          @prev="goPrev"
          @next="goNext"
        />
      </div>
    </div>

    <ExportDialog
      :open="exportOpen"
      default-target-type="CLASS"
      :default-target-id="scope === 'CLASS' ? scopeId : ''"
      @close="exportOpen = false"
    />
  </section>
</template>

<script setup lang="ts">
/**
 * 排行榜页（P13 /rank）。
 *
 * - 范围用下拉选：全站 / 我的班级 / 我的团队；后两项的 scope_id 取自本人资料与团队，
 *   拿不到就不出现在下拉里（不摆点了必报错的壳），也不再有手填 UUID 的输入框；
 * - 翻页只用 cursor（游标来自上一页 next 链接，原样回传）；
 * - 非法游标 400 → 「游标已失效」人话 + 「回到第一页重试」（不静默、不自动狂重试）。
 */
import { computed, onMounted, ref } from "vue"
import { ExportDialog } from "@/features/exports"
import { RankingTable, useRankings } from "@/features/rank"
import AppButton from "@/shared/ui/AppButton.vue"
import CursorPager from "@/shared/ui/CursorPager.vue"
import PageHeader from "@/shared/ui/PageHeader.vue"
import { useAuthStore } from "@/shared/stores/auth"
import { formatMonthDayTime } from "@/shared/utils/datetime"
import type { RankingPeriod, RankingScope } from "@/features/rank"

const crumbs = [{ label: "排行榜" }]

const auth = useAuthStore()
/** 班级导出入口：助教 / 管理员 / 教师可见（教师可导出班级，无 OJ 自身数据） */
const canExport = computed(() => auth.isStaff)
const exportOpen = ref(false)

const {
  scope,
  scopeId,
  period,
  rows,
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
  const option = scopeOptions.value.find((item) => item.value === value)
  void applyFilters({ scope: value as RankingScope, scopeId: option?.scopeId ?? "" })
}

const onPeriod = (value: string): void => {
  void applyFilters({ period: value as RankingPeriod })
}

onMounted(() => {
  void load()
  void loadScopeOptions()
})
</script>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: 16px;
  max-width: 1040px;
}
.card {
  border: 1px solid var(--line);
  border-radius: var(--r-card);
  background: var(--card);
}
.card-b {
  padding: 16px;
}
.filters {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 12px;
}
.fld {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 12px;
  color: var(--ink-2);
  min-width: 140px;
}
select {
  height: 34px;
  padding: 0 10px;
  border: 1px solid var(--line);
  border-radius: var(--r-ctl);
  background: var(--card);
  color: var(--ink);
  font-family: var(--font);
  font-size: 13px;
}
.snapshot {
  margin: 0 0 8px;
  color: var(--ink-3);
  font-size: 12px;
}
.warn-card {
  border-color: var(--warn);
}
.warn {
  margin: 0 0 10px;
  color: var(--warn);
  font-size: 13px;
}
</style>
