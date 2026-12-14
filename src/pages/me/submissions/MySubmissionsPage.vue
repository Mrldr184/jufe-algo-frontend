<template>
  <section class="page">
    <PageHeader :crumbs="crumbs">
      <AppButton
        v-if="canExport"
        size="sm"
        data-testid="submissions-export"
        @click="exportOpen = true"
      >
        导出
      </AppButton>
      <AppButton
        size="sm"
        :disabled="loading"
        data-testid="submissions-refresh"
        @click="refreshAll"
      >
        刷新
      </AppButton>
    </PageHeader>

    <div class="card">
      <div class="card-b filters">
        <label class="fld">
          <span>平台</span>
          <select
            :value="platform"
            data-testid="submissions-platform"
            @change="onPlatform(($event.target as HTMLSelectElement).value)"
          >
            <option value="">全部平台</option>
            <option v-for="item in PLATFORM_META" :key="item.platform" :value="item.platform">
              {{ item.label }}
            </option>
          </select>
        </label>
        <label class="fld">
          <span>判题</span>
          <select
            :value="verdict"
            data-testid="submissions-verdict"
            @change="onVerdict(($event.target as HTMLSelectElement).value)"
          >
            <option value="">全部结果</option>
            <option v-for="item in VERDICT_OPTIONS" :key="item.value" :value="item.value">
              {{ item.label }}
            </option>
          </select>
        </label>
        <span class="muted tips">
          力扣只聚合生涯汇总；混合筛选时力扣会被排除并显式标注，不用 0 冒充「有数据」。
        </span>
      </div>
    </div>

    <LeetCodeSummaryBar v-if="leetcodeSummary" :summary="leetcodeSummary" />

    <p v-if="excludedText" class="note" data-testid="submissions-availability">
      {{ excludedText }}
    </p>

    <NoPermission v-if="forbidden" description="当前账号无权查看这些提交记录。" />

    <ErrorState
      v-else-if="errorText"
      title="提交记录加载失败"
      :message="errorText"
      @retry="refresh"
    />

    <LoadingState v-else-if="loading" title="正在读取提交记录" />

    <div v-else-if="isEmpty" class="card" data-testid="submissions-empty">
      <EmptyState
        :title="historyAvailable ? '没有匹配的提交记录' : '该平台没有提交流水'"
        :description="
          historyAvailable
            ? '换个平台或判题筛选看看；也可能还没同步过 OJ 数据'
            : '力扣中国站只提供生涯汇总与最近提交，不提供全历史流水'
        "
        icon="search"
      >
        <AppButton size="sm" data-testid="submissions-empty-action" @click="resetFilters">
          清空筛选
        </AppButton>
      </EmptyState>
    </div>

    <template v-else>
      <div class="card">
        <div class="card-b">
          <AppTable
            :columns="columns"
            :rows="tableRows"
            :row-key="(row) => String(row.id ?? '')"
            empty-title="没有匹配的提交记录"
            empty-description="换个平台或判题筛选看看"
          >
            <template #cell-problem="{ row }">
              <span class="mono" :title="String(row.problem_key ?? '')">{{
                row.problem_key || "—"
              }}</span>
            </template>
            <template #cell-name="{ row }">
              <LongText :text="String(row.problem_name || '—')" />
            </template>
            <template #cell-verdict="{ row }">
              <span
                class="badge"
                :class="String(row.verdictTone)"
                :title="String(row.verdictFull)"
                data-testid="submission-verdict"
                >{{ row.verdictLabel }}</span
              >
            </template>
            <template #cell-submitted="{ row }">
              <span class="num">{{ row.submittedText }}</span>
            </template>
          </AppTable>

          <p v-if="moreError" class="bad" data-testid="submissions-more-error">{{ moreError }}</p>
          <div class="more">
            <AppButton
              v-if="hasMore"
              size="sm"
              :disabled="loadingMore"
              data-testid="submissions-load-more"
              @click="loadMore"
            >
              {{ loadingMore ? "加载中…" : "加载更多" }}
            </AppButton>
            <span v-else class="muted">已经到底了</span>
          </div>
        </div>
      </div>
    </template>

    <!-- 导出：复用导出弹窗（异步作业），默认导出本人；平台/仅 AC 跟随当前筛选 -->
    <ExportDialog
      :open="exportOpen"
      default-target-type="USER"
      :default-options="exportDefaults"
      @close="exportOpen = false"
    />
  </section>
</template>

<script setup lang="ts">
/**
 * 我的提交（P10）：游标分页 + 平台/判题筛选。
 *
 * - 契约：(submitted_at, id) 倒序；next 游标原样回传；
 * - availability.history_available=false 或 excluded_platforms 非空必须显式说明（力扣无流水），
 *   空列表不能伪装成「没有做题」；
 * - 长文本列用 LongText，数值/时间列 tabular-nums 且不省略。
 * - 页头「导出」复用导出弹窗（异步作业），默认本人、平台/仅 AC 跟随当前筛选；
 *   教师无 OJ 流水且 USER 导出会 403，所以对教师隐藏该按钮（两页不合并）。
 * - 筛选卡下方的力扣汇总条读 /statistics/platforms：未绑定或没有快照时整条不出现，
 *   没有 24h 基线时只显示生涯 AC 与上次汇总时间（不把 null 画成 +0）。
 */
import { computed, onMounted, ref } from "vue"
import { PLATFORM_META } from "@/features/oj"
import { ExportDialog, type ExportDialogDefaults } from "@/features/exports"
import {
  LeetCodeSummaryBar,
  normalizeVerdict,
  useLeetCodeSummary,
  useSubmissions,
  type Platform,
  type Verdict,
} from "@/features/stats"
import { useAuthStore } from "@/shared/stores/auth"
import { platformLabelOf } from "@/shared/utils/platform"
import { formatMonthDayTime } from "@/shared/utils/datetime"
import AppButton from "@/shared/ui/AppButton.vue"
import AppTable, { type TableColumn } from "@/shared/ui/AppTable.vue"
import LongText from "@/shared/ui/states/LongText.vue"
import EmptyState from "@/shared/ui/states/EmptyState.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import LoadingState from "@/shared/ui/states/LoadingState.vue"
import NoPermission from "@/shared/ui/states/NoPermission.vue"
import PageHeader from "@/shared/ui/PageHeader.vue"

const crumbs = [{ label: "我的提交" }]

const VERDICT_OPTIONS: { value: Verdict; label: string }[] = [
  { value: "AC", label: "通过 AC" },
  { value: "WRONG_ANSWER", label: "答案错误 WA" },
  { value: "TIME_LIMIT_EXCEEDED", label: "超时 TLE" },
  { value: "MEMORY_LIMIT_EXCEEDED", label: "超内存 MLE" },
  { value: "RUNTIME_ERROR", label: "运行错误 RE" },
  { value: "COMPILE_ERROR", label: "编译错误 CE" },
  { value: "OUTPUT_LIMIT_EXCEEDED", label: "输出超限 OLE" },
  { value: "PRESENTATION_ERROR", label: "格式错误 PE" },
  { value: "UNKNOWN", label: "未知 UNKNOWN" },
]

const columns: TableColumn[] = [
  { key: "platform", title: "平台" },
  { key: "problem", title: "题号" },
  { key: "name", title: "题名" },
  { key: "verdict", title: "判定" },
  { key: "language", title: "语言" },
  { key: "submitted", title: "提交时间", align: "right" },
]

const {
  platform,
  verdict,
  rows,
  loading,
  loadingMore,
  errorText,
  moreError,
  forbidden,
  hasMore,
  isEmpty,
  historyAvailable,
  excludedPlatforms,
  load,
  refresh,
  loadMore,
  applyFilters,
} = useSubmissions()

const tableRows = computed<Record<string, unknown>[]>(() =>
  rows.value.map((row) => {
    const display = normalizeVerdict(row.verdict)
    return {
      id: row.id,
      platform: platformLabelOf(row.platform),
      problem_key: row.problem_key,
      problem_name: row.problem_name || "",
      verdictLabel: display.label,
      verdictTone: display.tone,
      verdictFull: display.full,
      language: row.language || "—",
      submittedText: formatMonthDayTime(row.submitted_at),
    }
  }),
)

const excludedText = computed(() => {
  if (!excludedPlatforms.value.length) return ""
  return (
    excludedPlatforms.value.map((item) => platformLabelOf(item)).join("、") +
    "没有提交流水，已被排除在列表之外。"
  )
})

const auth = useAuthStore()
/** 教师没有本人流水，USER 导出固定 403：入口直接不给 */
const canExport = computed(() => !auth.isTeacher)

/** 力扣汇总条与提交列表并行加载；刷新按钮要同时刷新两处数据。 */
const { summary: leetcodeSummary, load: loadLeetCodeSummary } = useLeetCodeSummary(
  () => auth.user?.id ?? null,
)
const refreshAll = async (): Promise<void> => {
  await Promise.all([refresh(), loadLeetCodeSummary()])
}

const exportOpen = ref(false)
/** 把当前筛选映射到导出选项：平台直接对应；「仅 AC」对应 only_ac；WA 等判定没有契约字段，不映射 */
const exportDefaults = computed<ExportDialogDefaults>(() => ({
  platforms: platform.value ? [platform.value as Platform] : [],
  onlyAc: verdict.value === "AC",
}))

const onPlatform = (value: string): void => {
  void applyFilters({ platform: (value || "") as Platform | "" })
}
const onVerdict = (value: string): void => {
  void applyFilters({ verdict: (value || "") as Verdict | "" })
}
const resetFilters = (): void => {
  void applyFilters({ platform: "", verdict: "" })
}

onMounted(() => {
  void Promise.all([load(), loadLeetCodeSummary()])
})
</script>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: 16px;
  max-width: 1200px;
}
.filters {
  display: flex;
  align-items: flex-end;
  gap: 12px;
  flex-wrap: wrap;
}
.fld {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 150px;
  font-size: 12px;
  color: var(--ink-2);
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
.tips {
  font-size: 12px;
  color: var(--ink-3);
  max-width: 520px;
}
.note {
  margin: 0;
  padding: 8px 12px;
  border: 1px solid var(--line);
  border-radius: var(--r-ctl);
  background: var(--card);
  color: var(--ink-2);
  font-size: 12px;
  overflow-wrap: anywhere;
}
.more {
  display: flex;
  justify-content: center;
  align-items: center;
  min-height: 40px;
  padding-top: 8px;
}
.bad {
  margin: 8px 0 0;
  color: var(--bad);
  font-size: 12px;
}
.muted {
  color: var(--ink-3);
  font-size: 12px;
}
.mono {
  font-family: var(--mono);
  font-size: 12px;
}
@media (max-width: 640px) {
  .fld {
    min-width: 120px;
    flex: 1;
  }
}
</style>
