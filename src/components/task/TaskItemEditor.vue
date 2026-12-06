<template>
  <div class="items-editor">
    <div class="items-toolbar">
      <AppButton size="sm" variant="ghost" :disabled="disabled" @click="pasteOpen = true">
        粘贴题目链接
      </AppButton>
      <span class="muted items-toolbar-hint">从 OJ 题目页复制链接，一次最多解析 20 条</span>
    </div>

    <div v-if="modelValue.length === 0" class="items-empty">
      <p class="muted">还没有任务项，至少添加一个。</p>
      <div class="add-row">
        <AppButton size="sm" variant="primary" @click="addItem('problem')">+ 指定题</AppButton>
        <AppButton size="sm" @click="addItem('count')">+ 刷题量</AppButton>
        <AppButton v-if="allowManual" size="sm" @click="addItem('manual')">+ 手动项</AppButton>
      </div>
    </div>

    <div v-for="(item, index) in modelValue" :key="item.key" class="item-edit">
      <div class="item-edit-h">
        <span class="item-no num">#{{ index + 1 }}</span>
        <select
          class="inp item-type-select"
          :value="item.itemType"
          :disabled="disabled"
          aria-label="任务项类型"
          @change="changeType(index, $event)"
        >
          <option value="problem">指定题</option>
          <option value="count">刷题量</option>
          <option v-if="allowManual" value="manual">手动项</option>
        </select>
        <span class="item-type-hint muted">{{ typeHint(item.itemType) }}</span>
        <div class="item-edit-actions">
          <AppButton
            size="sm"
            :disabled="disabled || index === 0"
            aria-label="上移"
            @click="moveItem(index, -1)"
          >
            ↑
          </AppButton>
          <AppButton
            size="sm"
            :disabled="disabled || index === modelValue.length - 1"
            aria-label="下移"
            @click="moveItem(index, 1)"
          >
            ↓
          </AppButton>
          <AppButton size="sm" variant="danger" :disabled="disabled" @click="removeItem(index)">
            删除
          </AppButton>
        </div>
      </div>

      <div v-if="item.itemType === 'problem'" class="item-fields">
        <label class="fld">
          <span>平台 <em class="req">*</em></span>
          <select
            class="inp"
            :value="item.platform"
            :disabled="disabled"
            @change="updateItem(index, { platform: ($event.target as HTMLSelectElement).value })"
          >
            <option value="" disabled>选择平台</option>
            <option v-for="platform in TASK_PROBLEM_PLATFORMS" :key="platform" :value="platform">
              {{ getPlatformLabel(platform) }}
            </option>
          </select>
        </label>
        <label class="fld">
          <span>题号 <em class="req">*</em></span>
          <input
            class="inp mono"
            type="text"
            :value="item.problemKey"
            :disabled="disabled"
            maxlength="255"
            placeholder="如 P1001 / 1850A / abc372_c"
            @input="updateItem(index, { problemKey: ($event.target as HTMLInputElement).value })"
          />
        </label>
        <label class="fld">
          <span>题名（可选）</span>
          <input
            class="inp"
            type="text"
            :value="item.problemName"
            :disabled="disabled"
            maxlength="500"
            placeholder="方便成员辨认"
            @input="updateItem(index, { problemName: ($event.target as HTMLInputElement).value })"
          />
        </label>
        <label class="fld">
          <span>题目链接（可选）</span>
          <input
            class="inp"
            type="url"
            :value="item.problemUrl"
            :disabled="disabled"
            maxlength="1024"
            placeholder="https://…"
            @input="updateItem(index, { problemUrl: ($event.target as HTMLInputElement).value })"
            @paste="onPasteProblemUrl(index, $event)"
          />
        </label>
      </div>

      <div v-else-if="item.itemType === 'count'" class="item-fields">
        <label class="fld">
          <span>目标题数 <em class="req">*</em></span>
          <input
            class="inp"
            type="number"
            min="1"
            max="100000"
            step="1"
            :value="item.targetCount"
            :disabled="disabled"
            placeholder="如 5"
            @input="updateItem(index, { targetCount: ($event.target as HTMLInputElement).value })"
          />
        </label>
        <p class="item-note muted">
          任务开始~截止区间内 AC 去重题数 ≥ 目标题数；过期后窗口不延长。
        </p>
      </div>

      <div v-else class="item-fields">
        <label class="fld">
          <span>标题 <em class="req">*</em></span>
          <input
            class="inp"
            type="text"
            :value="item.manualTitle"
            :disabled="disabled"
            maxlength="200"
            placeholder="如：完成课后作业第 3 章"
            @input="updateItem(index, { manualTitle: ($event.target as HTMLInputElement).value })"
          />
        </label>
        <label class="fld item-desc-field">
          <span>说明（可选）</span>
          <textarea
            class="inp item-textarea"
            rows="2"
            :value="item.manualDesc"
            :disabled="disabled"
            maxlength="2000"
            placeholder="补充要求，≤2000 字"
            @input="updateItem(index, { manualDesc: ($event.target as HTMLTextAreaElement).value })"
          ></textarea>
        </label>
      </div>
    </div>

    <div v-if="modelValue.length > 0" class="add-row add-row-bottom">
      <AppButton size="sm" variant="primary" :disabled="disabled" @click="addItem('problem')">
        + 指定题
      </AppButton>
      <AppButton size="sm" :disabled="disabled" @click="addItem('count')">+ 刷题量</AppButton>
      <AppButton v-if="allowManual" size="sm" :disabled="disabled" @click="addItem('manual')">
        + 手动项
      </AppButton>
      <span class="muted num">共 {{ modelValue.length }} / 50 项</span>
    </div>

    <TaskItemPasteModal
      :open="pasteOpen"
      :existing-items="problemItems"
      :disabled="disabled"
      @close="pasteOpen = false"
      @add="handlePasteAdd"
    />
  </div>
</template>

<script setup lang="ts">
/**
 * 任务项编辑器（建/改任务共用，spec §8.2）。
 *
 * - 三类 item：指定题（仅 5 个有完整流水的平台，力扣不出现在选项里）、刷题量、手动项；
 * - 手动项只在 allowManual（教师/助教/管理员）时出现；
 * - 受控组件：所有修改通过 update:modelValue 回传新的数组，不在组件内改 props。
 */
import { computed, ref } from "vue"
import AppButton from "@/components/ui/AppButton.vue"
import TaskItemPasteModal from "@/components/task/TaskItemPasteModal.vue"
import { getPlatformLabel } from "@/utils/platform"
import { parseLocalProblemLink, type PasteRow } from "@/utils/problemPaste"
import { TASK_PROBLEM_PLATFORMS } from "@/utils/task"
import { createTaskItemDraft, type TaskItemDraft, type TaskItemDraftType } from "@/utils/taskDraft"
import Toast from "@/utils/toast"

const props = withDefaults(
  defineProps<{
    modelValue: TaskItemDraft[]
    /** 教师/助教/管理员才允许手动项 */
    allowManual?: boolean
    disabled?: boolean
  }>(),
  {
    allowManual: false,
    disabled: false,
  },
)

const emit = defineEmits<{ "update:modelValue": [TaskItemDraft[]] }>()

const typeHint = (itemType: TaskItemDraftType): string => {
  if (itemType === "problem") return "按生涯 AC 判定，布置前做过也算"
  if (itemType === "count") return "按任务窗口内 AC 去重题数判定"
  return "由教师/助教/管理员手动勾选"
}

const update = (next: TaskItemDraft[]) => {
  emit("update:modelValue", next)
}

const addItem = (itemType: TaskItemDraftType) => {
  if (props.disabled) return
  if (itemType === "manual" && !props.allowManual) return
  update(props.modelValue.concat(createTaskItemDraft(itemType)))
}

const removeItem = (index: number) => {
  if (props.disabled) return
  update(props.modelValue.filter((_, current) => current !== index))
}

const moveItem = (index: number, delta: number) => {
  if (props.disabled) return
  const target = index + delta
  if (target < 0 || target >= props.modelValue.length) return
  const next = props.modelValue.slice()
  const [moved] = next.splice(index, 1)
  if (!moved) return
  next.splice(target, 0, moved)
  update(next)
}

const updateItem = (index: number, patch: Partial<TaskItemDraft>) => {
  if (props.disabled) return
  update(
    props.modelValue.map((item, current) => (current === index ? { ...item, ...patch } : item)),
  )
}

const changeType = (index: number, event: Event) => {
  const nextType = String((event.target as HTMLSelectElement).value || "problem")
  if (nextType === "manual" && !props.allowManual) return
  updateItem(index, { itemType: nextType as TaskItemDraftType })
}

/* ---------------- 粘贴题目链接（Phase 2） ---------------- */
const pasteOpen = ref(false)

/** 任务里已有题目：用于弹窗内标记重复（不可重复添加） */
const problemItems = computed(() =>
  props.modelValue
    .filter((item) => item.itemType === "problem")
    .map((item) => ({
      itemType: item.itemType,
      platform: item.platform,
      problemKey: item.problemKey,
    })),
)

/** 弹窗勾选结果 → 指定题草稿（受 50 项上限约束，超出部分丢弃并提示） */
const handlePasteAdd = (rows: PasteRow[]) => {
  if (props.disabled || rows.length === 0) return
  const remaining = Math.max(0, 50 - props.modelValue.length)
  if (remaining === 0) {
    Toast.warn("任务项已达 50 项上限")
    pasteOpen.value = false
    return
  }
  const accepted = rows.slice(0, remaining)
  const drafts = accepted.map((row) => {
    const draft = createTaskItemDraft("problem")
    draft.platform = row.platform
    draft.problemKey = row.problemKey
    draft.problemName = row.problemName
    draft.problemUrl = row.problemUrl
    return draft
  })
  update(props.modelValue.concat(drafts))
  if (accepted.length < rows.length) {
    Toast.warn(`已添加 ${accepted.length} 项，其余超出 50 项上限`)
  } else {
    Toast.success(`已添加 ${accepted.length} 个题目`)
  }
  pasteOpen.value = false
}

/** 题目链接输入框 paste：能本地粗判出单条 OJ 题目页时回填平台/题号/链接；失败静默放行 */
const onPasteProblemUrl = (index: number, event: ClipboardEvent) => {
  if (props.disabled) return
  const text = String(event.clipboardData?.getData("text") || "").trim()
  if (!text) return
  const parsed = parseLocalProblemLink(text)
  if (!parsed) return
  event.preventDefault()
  updateItem(index, {
    platform: parsed.platform,
    problemKey: parsed.problemKey,
    problemUrl: parsed.problemUrl,
  })
  Toast.success(`已从链接识别：${getPlatformLabel(parsed.platform)} ${parsed.problemKey}`)
}
</script>

<style scoped>
/* 只补布局：任务项编辑卡片与字段栅格；颜色字号走公共类。 */
.items-editor {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.items-toolbar {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.items-toolbar-hint {
  font-size: 11px;
}

.items-empty {
  border: 1px dashed var(--line);
  border-radius: var(--r-ctl);
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  align-items: flex-start;
}

.items-empty p {
  margin: 0;
}

.item-edit {
  border: 1px solid var(--line-soft);
  border-radius: var(--r-ctl);
  background: var(--card-2);
  padding: 8px 12px 12px;
}

.item-edit-h {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  padding-bottom: 8px;
}

.item-no {
  color: var(--ink-3);
  font-size: 12px;
  flex: none;
}

.item-type-select {
  width: 112px;
  height: 30px;
  font-size: 12px;
  flex: none;
}

.item-type-hint {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.item-edit-actions {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 4px;
  flex: none;
}

.item-fields {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px 12px;
}

.item-fields .inp {
  height: 32px;
  font-size: 12px;
}

.item-fields .item-desc-field {
  grid-column: 1 / -1;
}

.item-textarea {
  height: auto;
  min-height: 48px;
  padding: 8px 12px;
  resize: vertical;
  line-height: 1.6;
}

.item-note {
  grid-column: 1 / -1;
  margin: 0;
  line-height: 1.6;
}

.req {
  color: var(--bad);
  font-style: normal;
}

.add-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.add-row-bottom {
  padding-top: 4px;
}

@media (max-width: 640px) {
  .item-fields {
    grid-template-columns: minmax(0, 1fr);
  }

  .item-type-hint {
    display: none;
  }
}
</style>
