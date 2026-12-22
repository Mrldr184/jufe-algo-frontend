<template>
  <section class="section">
    <p class="sec-title">文件格式</p>
    <div class="seg-tabs" role="group" aria-label="导出文件格式">
      <button
        type="button"
        class="t"
        :class="{ on: ctx.format.value === 'CSV' }"
        data-testid="format-csv"
        @click="ctx.format.value = 'CSV'"
      >
        CSV
      </button>
      <button
        type="button"
        class="t"
        :class="{ on: ctx.format.value === 'TXT' }"
        data-testid="format-txt"
        @click="ctx.format.value = 'TXT'"
      >
        TXT（Tab 分隔）
      </button>
    </div>
    <p class="hint">两种格式都能用 Excel 直接打开；没有记录的学生也会生成只有表头的文件。</p>
  </section>
</template>

<script setup lang="ts">
import { useExportDialogContext } from "../exportDialogContext"

const ctx = useExportDialogContext()
</script>
