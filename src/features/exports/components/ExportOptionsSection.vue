<template>
  <section class="section">
    <p class="sec-title">过滤选项</p>

    <label class="check">
      <input v-model="ctx.onlyAc.value" type="checkbox" data-testid="only-ac" />
      <span>仅导出 AC（通过）记录</span>
    </label>

    <div class="range">
      <label class="fld">
        <span>开始时间（可空）</span>
        <input v-model="ctx.fromAt.value" class="inp" type="datetime-local" data-testid="from-at" />
      </label>
      <label class="fld">
        <span>结束时间（可空）</span>
        <input v-model="ctx.toAt.value" class="inp" type="datetime-local" data-testid="to-at" />
      </label>
    </div>
    <p class="hint">按本机时区选择，提交时转为绝对时间；留空表示不限。</p>

    <p class="sec-sub">平台</p>
    <div class="platforms">
      <label v-for="platform in PLATFORM_ORDER_UPPER" :key="platform" class="check">
        <input v-model="ctx.platforms.value" type="checkbox" :value="platform" />
        <span>{{ platformLabelOf(platform) }}</span>
      </label>
    </div>
    <p class="hint">不勾选 = 全部平台；勾选后只导出所选平台的记录。</p>

    <p v-if="ctx.optionsError.value" class="field-err" data-testid="options-error">
      {{ ctx.optionsError.value }}
    </p>
  </section>
</template>

<script setup lang="ts">
import { PLATFORM_ORDER_UPPER, platformLabelOf } from "@/shared/utils/platform"
import { useExportDialogContext } from "../exportDialogContext"

const ctx = useExportDialogContext()
</script>
