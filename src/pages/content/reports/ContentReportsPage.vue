<template>
  <section class="page">
    <PageHeader :crumbs="crumbs">
      <AppButton size="sm" :disabled="loading" data-testid="report-refresh" @click="refresh">
        刷新
      </AppButton>
      <AppButton
        v-if="report && !forbidden"
        size="sm"
        variant="primary"
        :disabled="!canExport"
        aria-describedby="report-export-hint"
        data-testid="report-export"
        @click="exportPdf"
      >
        导出 PDF
      </AppButton>
    </PageHeader>

    <section class="card" data-testid="report-controls">
      <div class="card-b control-body">
        <div class="control-line">
          <div class="seg-tabs" role="tablist" aria-label="报告周期">
            <button
              type="button"
              class="t"
              :class="{ on: period === 'WEEK' }"
              role="tab"
              :aria-selected="period === 'WEEK'"
              data-testid="report-tab-week"
              @click="selectPeriod('WEEK')"
            >
              周报
            </button>
            <button
              type="button"
              class="t"
              :class="{ on: period === 'MONTH' }"
              role="tab"
              :aria-selected="period === 'MONTH'"
              data-testid="report-tab-month"
              @click="selectPeriod('MONTH')"
            >
              月报
            </button>
          </div>
          <div class="period-nav">
            <AppButton size="sm" variant="ghost" data-testid="report-prev" @click="goStep(-1)">
              上一期
            </AppButton>
            <span class="stat-label" data-testid="report-range">{{ periodRangeText }}</span>
            <AppButton
              size="sm"
              variant="ghost"
              :disabled="!nextAllowed"
              data-testid="report-next"
              @click="goStep(1)"
            >
              下一期
            </AppButton>
            <AppButton
              v-if="!isCurrent"
              size="sm"
              variant="ghost"
              data-testid="report-current"
              @click="goCurrent"
            >
              回到本期
            </AppButton>
          </div>
        </div>
        <div class="control-line">
          <label class="period-picker">
            <span class="stat-label">定位日期</span>
            <input
              class="inp date-input"
              type="date"
              :max="today"
              :value="dateInputValue"
              aria-label="定位日期"
              data-testid="report-date"
              @change="onDateChange"
            />
          </label>
          <span
            v-if="loading && report"
            class="stat-label"
            role="status"
            data-testid="report-updating"
          >
            正在更新…
          </span>
        </div>
      </div>
    </section>

    <p
      v-if="report && !forbidden"
      id="report-export-hint"
      class="meta-text report-export-hint"
      data-testid="report-export-hint"
    >
      将打开打印窗口：目标选「另存为 PDF」。建议用 Chrome/Edge，并关闭浏览器自带的页眉和页脚。
    </p>

    <NoPermission v-if="forbidden" description="只有管理员、助教和教师可以查看周报与月报。" />
    <ErrorState v-else-if="errorText" title="报告生成失败" :message="errorText" @retry="retry" />
    <LoadingState v-else-if="loading && !report" title="正在汇总报告" subtitle="" :height="160" />
    <article
      v-else-if="report"
      class="report-print-root report-body"
      data-testid="report-body"
      :aria-busy="loading ? 'true' : undefined"
      :data-period="report.period"
      :data-complete="report.is_complete ? 'true' : 'false'"
    >
      <header class="report-print-head" data-testid="report-print-head">
        <p class="report-print-overline">JUFE Algo</p>
        <h1 class="report-print-title" data-testid="report-print-title">
          {{ formatReportKindLabel(report.period) }}
        </h1>
        <p class="report-print-period" data-testid="report-print-period">{{ printPeriodRange }}</p>
        <p class="report-print-meta" data-testid="report-print-meta">{{ printMetaLine }}</p>
        <p class="report-print-meta" data-testid="report-print-scope">{{ printScopeLine }}</p>
      </header>
      <section class="card report-summary" data-testid="report-summary">
        <div class="card-h">
          <div class="card-t">{{ reportTitle }}</div>
        </div>
        <div class="card-b">
          <p class="meta-text" data-testid="report-window">{{ windowLine }}</p>
          <p class="note" data-testid="report-comparison">{{ comparisonLine }}</p>
          <p class="note" data-testid="report-scope">{{ scopeLine }}</p>
        </div>
      </section>
      <ReportSectionCard v-for="section in report.sections" :key="section.key" :section="section" />
    </article>
    <EmptyState v-else title="暂无报告" description="调整周期或刷新后重试" />
  </section>
</template>

<script setup lang="ts">
/**
 * 内容管理周报 / 月报（/content/reports，ADMIN / ASSISTANT / TEACHER）：
 * GET /api/admin/period-reports?period=&anchor=。
 *
 * URL 是唯一状态（period/anchor），控制区用 router.replace 同步 query；
 * 进入/切换/上一期/下一期/定位日期都会重新生成，报告区按服务端 section.kind 通用渲染。
 * 已有报告时刷新保留旧内容并标 aria-busy；失败不保留旧报告（避免误读成当前周期）。
 * 导出走系统打印：临时换 document.title 作默认文件名，afterprint 恢复；Ctrl+P 同样生效。
 */
import { computed, nextTick, onBeforeUnmount, onMounted, watch } from "vue"
import { useRoute, useRouter } from "vue-router"
import {
  ReportSectionCard,
  canGoNextPeriod,
  formatComparisonLine,
  formatPeriodRange,
  formatReportDateRange,
  formatReportExportTitle,
  formatReportKindLabel,
  formatReportPrintMeta,
  formatReportScopeLine,
  formatReportWindowLine,
  isCurrentPeriod,
  isValidAnchor,
  normalizePeriodAnchor,
  stepAnchor,
  todayShanghaiDate,
  usePeriodReport,
  type PeriodReportKind,
} from "@/features/admin-ops"
import AppButton from "@/shared/ui/AppButton.vue"
import PageHeader from "@/shared/ui/PageHeader.vue"
import EmptyState from "@/shared/ui/states/EmptyState.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import LoadingState from "@/shared/ui/states/LoadingState.vue"
import NoPermission from "@/shared/ui/states/NoPermission.vue"

const crumbs = [{ label: "内容管理" }, { label: "周报与月报" }]

const firstQueryValue = (value: unknown): string => {
  const raw = Array.isArray(value) ? value[0] : value
  return typeof raw === "string" ? raw : ""
}

const route = useRoute()
const router = useRouter()
const today = todayShanghaiDate()

const period = computed<PeriodReportKind>(() =>
  firstQueryValue(route.query.period).trim().toUpperCase() === "MONTH" ? "MONTH" : "WEEK",
)
const anchorParam = computed(() => {
  const raw = firstQueryValue(route.query.anchor).trim()
  return isValidAnchor(raw) ? raw : ""
})
const controlAnchor = computed(
  () => normalizePeriodAnchor(period.value, anchorParam.value || today) || today,
)
const periodRangeText = computed(() => formatPeriodRange(period.value, anchorParam.value || today))
const isCurrent = computed(() => isCurrentPeriod(period.value, controlAnchor.value, today))
const nextAllowed = computed(() => canGoNextPeriod(period.value, controlAnchor.value, today))
const dateInputValue = computed(() => anchorParam.value || today)

const { report, loading, errorText, forbidden, load, retry } = usePeriodReport()

watch(
  [period, anchorParam],
  ([nextPeriod, nextAnchor]) => {
    void load(nextPeriod, nextAnchor || undefined)
  },
  { immediate: true },
)

const canExport = computed(() => report.value !== null && !loading.value && !forbidden.value)

/* ---- 系统打印：document.title 作默认文件名，afterprint 恢复；Ctrl+P 走 beforeprint ---- */
let savedTitle: string | null = null

const applyExportTitle = (): void => {
  const current = report.value
  if (!current || savedTitle !== null) return
  savedTitle = document.title
  document.title = formatReportExportTitle(current)
}

const restoreDocumentTitle = (): void => {
  if (savedTitle === null) return
  document.title = savedTitle
  savedTitle = null
}

const onBeforePrint = (): void => {
  if (canExport.value) applyExportTitle()
}

const onAfterPrint = (): void => {
  restoreDocumentTitle()
}

const exportPdf = async (): Promise<void> => {
  if (!canExport.value) return
  applyExportTitle()
  await nextTick()
  if (typeof window.print === "function") window.print()
}

onMounted(() => {
  window.addEventListener("beforeprint", onBeforePrint)
  window.addEventListener("afterprint", onAfterPrint)
})

onBeforeUnmount(() => {
  window.removeEventListener("beforeprint", onBeforePrint)
  window.removeEventListener("afterprint", onAfterPrint)
  restoreDocumentTitle()
})

const replaceQuery = (nextPeriod: PeriodReportKind, nextAnchor?: string): void => {
  const query: Record<string, string> = { period: nextPeriod }
  if (nextAnchor) query.anchor = nextAnchor
  void router.replace({ path: route.path, query })
}

const selectPeriod = (nextPeriod: PeriodReportKind): void => {
  if (nextPeriod === period.value) return
  replaceQuery(nextPeriod, anchorParam.value || undefined)
}

const goStep = (step: number): void => {
  const target = stepAnchor(period.value, controlAnchor.value, step)
  if (target) replaceQuery(period.value, target)
}

const goCurrent = (): void => {
  replaceQuery(period.value, normalizePeriodAnchor(period.value, today))
}

const refresh = (): void => {
  void load(period.value, anchorParam.value || undefined)
}

const onDateChange = (event: Event): void => {
  const value = (event.target as HTMLInputElement).value
  if (isValidAnchor(value)) replaceQuery(period.value, value)
}

const reportTitle = computed(() =>
  report.value ? `${formatReportKindLabel(report.value.period)} · ${report.value.anchor_date}` : "",
)
const windowLine = computed(() => (report.value ? formatReportWindowLine(report.value) : ""))
const comparisonLine = computed(() =>
  report.value ? formatComparisonLine(report.value.comparison) : "",
)
const scopeLine = computed(() => (report.value ? formatReportScopeLine(report.value.scope) : ""))
const printPeriodRange = computed(() =>
  report.value ? formatReportDateRange(report.value.period, report.value.anchor_date) : "",
)
const printMetaLine = computed(() => (report.value ? formatReportPrintMeta(report.value) : ""))
const printScopeLine = computed(() =>
  report.value ? formatReportScopeLine(report.value.scope) : "",
)
</script>

<style scoped>
.control-body {
  display: flex;
  flex-direction: column;
  gap: var(--sp-3);
  padding-top: var(--sp-3);
}
.control-line {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--sp-2) var(--sp-3);
  min-width: 0;
}
.period-nav {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--sp-2);
  min-width: 0;
}
.period-picker {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--sp-2);
  min-width: 0;
}
.date-input {
  width: auto;
  min-width: 148px;
  max-width: 100%;
}
.report-export-hint {
  margin-top: calc(4px - var(--gap));
}
.report-body {
  display: flex;
  flex-direction: column;
  gap: var(--gap);
  min-width: 0;
}
</style>
