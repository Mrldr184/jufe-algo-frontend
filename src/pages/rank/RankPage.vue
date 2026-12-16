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

    <div class="toolbar">
      <label class="field">
        <span class="stat-label">范围</span>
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

      <label class="field">
        <span class="stat-label">周期</span>
        <select
          :value="period"
          data-testid="rank-period"
          @change="onPeriod(($event.target as HTMLSelectElement).value)"
        >
          <option value="CAREER">生涯</option>
          <option value="WEEK">本周</option>
        </select>
      </label>

      <template v-if="period === 'CAREER'">
        <div class="field">
          <span class="stat-label">称号展示</span>
          <div class="display-tabs" role="group" aria-label="称号展示方式">
            <AppButton
              size="sm"
              :variant="display === 'badge' ? 'primary' : 'default'"
              :aria-pressed="display === 'badge'"
              @click="setDisplay('badge')"
            >
              徽章
            </AppButton>
            <AppButton
              size="sm"
              :variant="display === 'title' ? 'primary' : 'default'"
              :aria-pressed="display === 'title'"
              @click="setDisplay('title')"
            >
              称号
            </AppButton>
          </div>
        </div>

        <div class="field title-field">
          <span class="stat-label">佩戴称号</span>
          <TitlePicker
            :options="availableOptions"
            :selected="preferredTitle ? preferred : null"
            @change="onPreferred"
          />
        </div>
      </template>
      <p v-else class="week-note note">周榜不显示称号（段位按生涯已解决题数）</p>
    </div>

    <!-- 游标失效是「可恢复」错误：给人话 + 明确的重试按钮 -->
    <div v-if="cursorError" class="card" data-testid="cursor-error">
      <div class="card-foot">
        <p class="note-bad">{{ errorText }}</p>
        <AppButton size="sm" variant="primary" data-testid="cursor-retry" @click="recover">
          回到第一页重试
        </AppButton>
      </div>
    </div>

    <div class="card" data-testid="layout-card">
      <RankingTable
        :rows="rows as unknown as Record<string, unknown>[]"
        :loading="loading"
        :error-text="cursorError ? '' : errorText"
        :display="display"
        :my-user-id="auth.user?.id ?? ''"
        :preferred-title="preferredTitle"
        :show-titles="period === 'CAREER'"
        @retry="refresh"
      >
        <template #empty>
          <AppButton size="sm" data-testid="empty-refresh-rank" @click="refresh">刷新</AppButton>
        </template>
      </RankingTable>
      <div class="card-foot">
        <p v-if="rankGeneratedText" class="note" data-testid="rank-generated-at">
          {{ rankGeneratedText }}
        </p>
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
import { computed, onMounted, ref, watch } from "vue"
import { ExportDialog } from "@/features/exports"
import {
  RankingTable,
  TitlePicker,
  availableTitleOptions,
  mergeCareerScore,
  readTitleDisplay,
  readTitlePreference,
  titleForKey,
  useRankings,
  writeTitleDisplay,
  writeTitlePreference,
  type TitleDisplay,
} from "@/features/rank"
import { fetchUserStatistics } from "@/features/stats"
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

/** 称号展示偏好：徽章 / 称号 */
const display = ref<TitleDisplay>(readTitleDisplay())
const setDisplay = (value: TitleDisplay): void => {
  display.value = value
  writeTitleDisplay(value)
}

/** 佩戴的称号（只能选已解锁的，只影响自己那行） */
const userId = computed(() => auth.user?.id ?? "")
const preferred = ref<string | null>(readTitlePreference(userId.value))
/**
 * 自己的生涯已解决题数（用于称号解锁判定）：
 * 翻页 / 切范围后自己那行可能不在当前页，缓存首次遇到的值，不随翻页回落；
 * 从未遇到时用统计接口兜底。
 */
const myScoreCache = ref<number | null>(null)
watch(
  [rows, period],
  () => {
    if (period.value !== "CAREER") return
    myScoreCache.value = mergeCareerScore(myScoreCache.value, userId.value, rows.value)
  },
  { immediate: true },
)
const myScore = computed(() => myScoreCache.value ?? 0)

const ensureMyScore = async (): Promise<void> => {
  if (myScoreCache.value !== null || !auth.user?.id) return
  try {
    const result = await fetchUserStatistics(auth.user.id)
    if (myScoreCache.value === null && result.data) {
      myScoreCache.value = Number(result.data.solved_problems ?? 0)
    }
  } catch {
    // 统计接口不可用时沿用当前已解锁的称号，不阻断榜单渲染
  }
}
const availableOptions = computed(() => availableTitleOptions(auth.role ?? "", myScore.value))
const preferredTitle = computed(() => titleForKey(preferred.value, auth.role ?? "", myScore.value))
const onPreferred = (value: string | null): void => {
  preferred.value = value
  writeTitlePreference(userId.value, value)
}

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
  void ensureMyScore()
})
</script>

<style scoped>
.toolbar .field {
  min-width: 160px;
}
.display-tabs {
  display: inline-flex;
  gap: var(--sp-1);
}
.title-field {
  min-width: 220px;
}
.week-note {
  align-self: center;
  margin: 0;
}
</style>
