<template>
  <AppModal
    :open="open"
    title="新建导出"
    subtitle="导出历史做题记录；班级 / 团队 / 任务会打包为 ZIP"
    :width="560"
    @close="close"
  >
    <form class="form" @submit.prevent="submit">
      <div v-if="formError" class="form-err" role="alert" data-testid="form-error">
        <span class="form-err-text">{{ formError }}</span>
        <AppButton
          v-if="showExportsLink"
          size="sm"
          variant="ghost"
          data-testid="go-exports"
          @click="goExports"
        >
          去我的导出
        </AppButton>
      </div>

      <ExportTargetSection />
      <ExportFormatSection />
      <ExportOptionsSection />

      <p class="hint foot-hint">
        同一时间只能有 1 个进行中的导出任务；文件生成后保留 24 小时，过期需重新导出。
      </p>
    </form>

    <template #footer>
      <AppButton size="sm" :disabled="submitting" @click="close">取消</AppButton>
      <AppButton
        size="sm"
        variant="primary"
        :disabled="!canSubmit"
        data-testid="export-submit"
        @click="submit"
      >
        {{ submitting ? "提交中…" : "开始导出" }}
      </AppButton>
    </template>
  </AppModal>
</template>

<script setup lang="ts">
/**
 * 导出弹窗（W5-11 / EXP）。
 *
 * - 目标：USER=本人（教师禁用）；CLASS/TEAM/TASK=staff 下拉选择（2026-12-09 后端已启用 TEAM/TASK）。
 * - Idempotency-Key 生命周期：首次提交生成；4xx 失败重试复用；表单被修改或创建成功后清空。
 * - 错误映射：409（已有进行中 → 去「我的导出」）、429（限流）、422（字段级）、403（无权限）。
 */
import { provide } from "vue"
import AppButton from "@/shared/ui/AppButton.vue"
import AppModal from "@/shared/ui/AppModal.vue"
import type { ExportDialogDefaults, ExportJob, ExportTargetType } from "./api"
import ExportFormatSection from "./components/ExportFormatSection.vue"
import ExportOptionsSection from "./components/ExportOptionsSection.vue"
import ExportTargetSection from "./components/ExportTargetSection.vue"
import { exportDialogKey } from "./exportDialogContext"
import { useExportDialog } from "./useExportDialog"

const props = defineProps<{
  open: boolean
  defaultTargetType?: ExportTargetType
  defaultTargetId?: string
  defaultTargetName?: string
  /** 打开时的预填选项（调用页从自己的筛选带入；只影响初值，不改契约字段） */
  defaultOptions?: ExportDialogDefaults
}>()

const emit = defineEmits<{ close: []; created: [job: ExportJob] }>()

const dialog = useExportDialog(props, emit)
provide(exportDialogKey, dialog)
const { formError, showExportsLink, submitting, canSubmit, submit, close, goExports } = dialog
</script>

<style scoped>
.form {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.form-err {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  padding: 8px 12px;
  border: 1px solid var(--bad);
  border-radius: var(--r-ctl);
  background: var(--bad-soft);
  color: var(--bad);
  font-size: 12px;
  font-weight: var(--fw-medium);
}

.form-err-text {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}

:deep(.section) {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-top: 12px;
  border-top: 1px solid var(--line-soft);
}

:deep(.section:first-of-type) {
  padding-top: 0;
  border-top: 0;
}

:deep(.sec-title) {
  margin: 0;
  font-size: 13px;
  font-weight: var(--fw-medium);
  color: var(--ink);
}

:deep(.sec-sub) {
  margin: 4px 0 0;
  font-size: 12px;
  font-weight: var(--fw-medium);
  color: var(--ink-2);
}

:deep(.fld) {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 12px;
  color: var(--ink-2);
  min-width: 0;
}

:deep(.inp) {
  height: 34px;
  padding: 0 10px;
  border: 1px solid var(--line);
  border-radius: var(--r-ctl);
  background: var(--card);
  color: var(--ink);
  font-family: var(--font);
  font-size: 13px;
  min-width: 0;
}

:deep(.inp:focus-visible) {
  outline: none;
  box-shadow: var(--focus-ring);
}

:deep(.range) {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

:deep(.check) {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: var(--ink-2);
  cursor: pointer;
}

:deep(.platforms) {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 16px;
}

:deep(.hint) {
  margin: 0;
  font-size: 12px;
  color: var(--ink-3);
  overflow-wrap: anywhere;
}

:deep(.field-err) {
  margin: 0;
  font-size: 12px;
  color: var(--bad);
  overflow-wrap: anywhere;
}

.foot-hint {
  padding-top: 4px;
}

@media (max-width: 640px) {
  :deep(.range) {
    grid-template-columns: minmax(0, 1fr);
  }
}

/* 父级自己的底部提示也复用 .hint 规则 */
.hint {
  margin: 0;
  font-size: 12px;
  color: var(--ink-3);
  overflow-wrap: anywhere;
}
</style>
