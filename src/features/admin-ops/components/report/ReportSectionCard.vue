<template>
  <section
    class="card report-section"
    data-testid="report-section"
    :data-section-key="section.key"
    :data-kind="section.kind"
    :data-status="section.status"
  >
    <div class="card-h report-section-head">
      <h2 class="card-t report-section-title" :title="section.title">{{ section.title }}</h2>
    </div>
    <div class="card-b report-section-body">
      <template v-if="section.status === 'EMPTY'">
        <EmptyState
          class="report-section-empty"
          :title="section.title"
          :description="section.comment"
          description-test-id="report-section-comment"
        />
      </template>
      <template v-else>
        <ReportMetrics
          v-if="section.kind === 'METRICS' && (section.metrics?.length ?? 0) > 0"
          :metrics="section.metrics ?? []"
        />
        <ReportBars
          v-else-if="section.kind === 'BARS' && (section.bars?.length ?? 0) > 0"
          :bars="section.bars ?? []"
        />
        <ReportSeries
          v-else-if="section.kind === 'SERIES' && (section.series?.length ?? 0) > 0"
          :series="section.series ?? []"
          :title="section.title"
        />
        <ReportTable
          v-else-if="section.kind === 'TABLE' && (section.rows?.length ?? 0) > 0"
          :columns="section.columns ?? []"
          :rows="section.rows ?? []"
        />
        <p class="note report-comment" data-testid="report-section-comment">
          {{ section.comment }}
        </p>
      </template>
    </div>
  </section>
</template>

<script setup lang="ts">
/** 只按服务端 section.kind / status 分发；section.key 不参与展示判断，comment 原样渲染一次。 */
import EmptyState from "@/shared/ui/states/EmptyState.vue"
import type { PeriodReportSection } from "../../reportApi"
import ReportBars from "./ReportBars.vue"
import ReportMetrics from "./ReportMetrics.vue"
import ReportSeries from "./ReportSeries.vue"
import ReportTable from "./ReportTable.vue"

defineProps<{ section: PeriodReportSection }>()
</script>
