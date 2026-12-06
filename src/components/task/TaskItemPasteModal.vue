<template>
  <AppModal
    :open="open"
    title="粘贴题目链接"
    subtitle="支持 CodeForces / 洛谷 / QOJ / 牛客 / AtCoder，一次最多 20 条"
    :width="640"
    @close="requestClose"
  >
    <div class="paste">
      <label class="paste-input">
        <span class="paste-label">题目链接（每行一条）</span>
        <textarea
          v-model="rawText"
          class="inp paste-textarea"
          rows="5"
          :disabled="disabled || phase === 'parsing'"
          placeholder="如 https://codeforces.com/problemset/problem/1679/B"
          @input="onInput"
        ></textarea>
        <span class="paste-count muted num">
          {{ lineCount }} / {{ MAX_PASTE_LINES }} 条
          <template v-if="overflowCount > 0">（超出部分不会解析）</template>
        </span>
      </label>

      <div class="paste-actions">
        <AppButton size="sm" variant="primary" :disabled="parseDisabled" @click="parse">
          {{ phase === "parsing" ? "解析中…" : "解析" }}
        </AppButton>
        <span class="muted paste-hint">解析失败的行不可勾选，可回任务项里手动补填</span>
      </div>

      <p v-if="localError" class="paste-error">{{ localError }}</p>
      <p v-if="requestError" class="paste-error">{{ requestError }}</p>

      <template v-if="rows.length > 0">
        <p class="paste-summary muted">
          共 {{ rows.length }} 条 · 可添加 {{ selectableCount }} 条 · 失败 {{ failedCount }} 条 ·
          重复 {{ duplicateCount }} 条
        </p>
        <div class="paste-table">
          <div class="paste-tr paste-th">
            <span class="paste-c-check"></span>
            <span>平台</span>
            <span>题号</span>
            <span class="paste-c-name">题名</span>
            <span>状态</span>
          </div>
          <label
            v-for="row in rows"
            :key="row.key"
            class="paste-tr"
            :class="{ 'is-failed': !row.ok, 'is-dup': row.duplicate }"
          >
            <span class="paste-c-check">
              <input
                v-model="row.selected"
                type="checkbox"
                :disabled="rowDisabled(row)"
                :aria-label="'选择 ' + (row.problemKey || row.raw)"
              />
            </span>
            <span class="paste-cell">{{
              row.platform ? getPlatformLabel(row.platform) : "—"
            }}</span>
            <span class="paste-cell mono">{{ row.problemKey || "—" }}</span>
            <span class="paste-cell paste-c-name" :title="row.problemName">{{
              row.problemName || "—"
            }}</span>
            <span class="paste-cell paste-status" :class="rowStatusClass(row)">{{
              rowStatusText(row)
            }}</span>
          </label>
        </div>
      </template>
      <template v-else-if="phase === 'preview'">
        <p class="muted paste-hint">没有解析出有效题目，请检查链接后重试。</p>
      </template>
    </div>

    <template #footer>
      <AppButton size="sm" :disabled="phase === 'parsing'" @click="requestClose">取消</AppButton>
      <AppButton size="sm" variant="primary" :disabled="selectableCount === 0" @click="confirmAdd">
        添加 {{ selectableCount }} 项
      </AppButton>
    </template>
  </AppModal>
</template>

<script setup lang="ts">
/**
 * 粘贴题目链接弹窗（Phase 2）：多行粘贴 → POST /api/core/problem/resolve → 预览勾选 → add(rows)。
 *
 * - 状态机：idle（空）/ input（有输入待解析）/ parsing / preview（有结果）/ failed（整批失败）；
 * - 单条失败不整批失败：失败行保留展示、不可勾选；重复行（任务里已有）同样不可勾选；
 * - 解析失败 / 超时 / 429 只在本弹窗内报错，不弹全局 Toast；
 * - 纯展示 + 选择，实际写任务项由父组件负责。
 */
import { computed, ref, watch } from "vue"
import API from "@/utils/api"
import AppButton from "@/components/ui/AppButton.vue"
import AppModal from "@/components/ui/AppModal.vue"
import { getPlatformLabel } from "@/utils/platform"
import {
  MAX_PASTE_LINES,
  dedupeRows,
  pasteRowErrorText,
  splitLines,
  toPasteRows,
  type ExistingProblemItem,
  type PasteRow,
} from "@/utils/problemPaste"

type Phase = "idle" | "input" | "parsing" | "preview" | "failed"

const props = withDefaults(
  defineProps<{
    open: boolean
    /** 任务里已有的题目项，用于标记重复（不可重复添加） */
    existingItems?: ExistingProblemItem[]
    disabled?: boolean
  }>(),
  {
    existingItems: () => [],
    disabled: false,
  },
)

const emit = defineEmits<{ close: []; add: [rows: PasteRow[]] }>()

const phase = ref<Phase>("idle")
const rawText = ref("")
const rows = ref<PasteRow[]>([])
const localError = ref("")
const requestError = ref("")

const allLines = computed(() => splitLines(rawText.value))
const lineCount = computed(() => Math.min(allLines.value.length, MAX_PASTE_LINES))
const overflowCount = computed(() => Math.max(0, allLines.value.length - MAX_PASTE_LINES))
const selectableCount = computed(
  () => rows.value.filter((row) => row.ok && !row.duplicate && row.selected).length,
)
const failedCount = computed(() => rows.value.filter((row) => !row.ok).length)
const duplicateCount = computed(() => rows.value.filter((row) => row.duplicate).length)
const parseDisabled = computed(
  () => props.disabled || phase.value === "parsing" || lineCount.value === 0,
)

const reset = () => {
  phase.value = "idle"
  rawText.value = ""
  rows.value = []
  localError.value = ""
  requestError.value = ""
}

watch(
  () => props.open,
  (open) => {
    if (open) reset()
  },
)

const onInput = () => {
  localError.value = ""
  requestError.value = ""
  if (phase.value === "parsing") return
  rows.value = []
  phase.value = lineCount.value > 0 ? "input" : "idle"
}

const parse = async () => {
  if (props.disabled || phase.value === "parsing") return
  localError.value = ""
  requestError.value = ""
  const lines = allLines.value.slice(0, MAX_PASTE_LINES)
  if (lines.length === 0) {
    localError.value = "请先粘贴至少一个题目链接"
    phase.value = "input"
    return
  }
  phase.value = "parsing"
  const response = await API.core.problem.resolve({ lines })
  if (!response.success) {
    rows.value = []
    phase.value = "failed"
    requestError.value = response.message || "解析失败，请稍后重试"
    return
  }
  rows.value = dedupeRows(toPasteRows(response.data.items), props.existingItems)
  phase.value = "preview"
  if (rows.value.length === 0) {
    requestError.value = "没有解析出有效题目，请检查链接后重试"
  }
}

const rowDisabled = (row: PasteRow): boolean =>
  props.disabled || phase.value === "parsing" || !row.ok || row.duplicate

const rowStatusText = (row: PasteRow): string => {
  if (!row.ok) return pasteRowErrorText(row)
  if (row.duplicate) return "已在任务中"
  if (!row.known) return row.mySolved ? "可添加 · 已通过" : "可添加（题名待补）"
  return row.mySolved ? "可添加 · 已通过" : "可添加"
}

const rowStatusClass = (row: PasteRow): string => {
  if (!row.ok) return "bad"
  if (row.duplicate) return "none"
  return "ok"
}

const requestClose = () => {
  if (phase.value === "parsing") return
  emit("close")
}

const confirmAdd = () => {
  if (props.disabled) return
  const picked = rows.value.filter((row) => row.ok && !row.duplicate && row.selected)
  if (picked.length === 0) return
  emit("add", picked)
  emit("close")
}
</script>

<style scoped>
/* 只写布局；颜色/字号走公共类与 theme token。 */
.paste {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.paste-input {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.paste-label {
  font-size: 12px;
  color: var(--ink-2);
}

.paste-textarea {
  width: 100%;
  height: auto;
  min-height: 96px;
  padding: 8px 12px;
  font-family: var(--mono);
  font-size: 12px;
  line-height: 1.7;
  resize: vertical;
}

.paste-count {
  align-self: flex-end;
  font-size: 11px;
}

.paste-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.paste-hint {
  margin: 0;
  font-size: 11px;
  line-height: 1.6;
}

.paste-error {
  margin: 0;
  color: var(--bad);
  font-size: 12px;
  line-height: 1.6;
}

.paste-summary {
  margin: 0;
  font-size: 12px;
  line-height: 1.6;
}

.paste-table {
  border: 1px solid var(--line);
  border-radius: var(--r-ctl);
  overflow: hidden auto;
  max-height: 260px;
}

.paste-tr {
  display: grid;
  grid-template-columns: 28px 84px 96px minmax(120px, 1fr) 120px;
  align-items: center;
  gap: 8px;
  padding: 6px 8px;
  border-bottom: 1px solid var(--line-soft);
  font-size: 12px;
  color: var(--ink-2);
}

.paste-tr:last-child {
  border-bottom: 0;
}

.paste-th {
  position: sticky;
  top: 0;
  z-index: 1;
  background: var(--card-2);
  color: var(--ink-3);
  font-size: 11px;
  font-weight: var(--fw-medium);
}

.paste-tr.is-failed {
  opacity: 0.72;
}

.paste-c-check {
  display: flex;
  justify-content: center;
}

.paste-c-check input {
  width: 14px;
  height: 14px;
  margin: 0;
  accent-color: var(--accent);
  cursor: pointer;
}

.paste-c-check input:disabled {
  cursor: not-allowed;
}

.paste-cell {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.paste-status {
  font-size: 11px;
}

.paste-status.ok {
  color: var(--ok);
}

.paste-status.bad {
  color: var(--bad);
}

.paste-status.none {
  color: var(--ink-3);
}

@media (max-width: 640px) {
  .paste-tr {
    grid-template-columns: 24px 64px minmax(72px, 1fr) 96px;
  }

  .paste-c-name {
    display: none;
  }
}
</style>
