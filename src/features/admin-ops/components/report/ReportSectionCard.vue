<template>
  <section
    class="card"
    data-testid="report-section"
    :data-kind="section.kind"
    :data-status="section.status"
  >
    <div class="card-h">
      <div class="card-t" :title="section.title">{{ section.title }}</div>
    </div>
    <div class="card-b">
      <template v-if="section.status === 'EMPTY'">
        <EmptyState compact :title="section.title" :description="section.note || '本期暂无数据'" />
        <p v-if="section.note" class="note" data-testid="report-section-note">
          {{ section.note }}
        </p>
      </template>
      <template v-else>
        <ReportMetrics v-if="section.kind === 'METRICS'" :metrics="section.metrics ?? []" />
        <ReportBars v-else-if="section.kind === 'BARS'" :bars="section.bars ?? []" />
        <ReportSeries
          v-else-if="section.kind === 'SERIES'"
          :series="section.series ?? []"
          :title="section.title"
        />
        <ReportTable
          v-else-if="section.kind === 'TABLE'"
          :columns="section.columns ?? []"
          :rows="section.rows ?? []"
        />
        <p v-if="section.note" class="note" data-testid="report-section-note">
          {{ section.note }}
        </p>
      </template>
    </div>
  </section>
</template>

<script setup lang="ts">
/** 只按服务端 section.kind / status 分发；section.key 不参与展示判断。 */
import EmptyState from "@/shared/ui/states/EmptyState.vue"
import type { PeriodReportSection } from "../../reportApi"
import ReportBars from "./ReportBars.vue"
import ReportMetrics from "./ReportMetrics.vue"
import ReportSeries from "./ReportSeries.vue"
import ReportTable from "./ReportTable.vue"

defineProps<{ section: PeriodReportSection }>()
</script>
