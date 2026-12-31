<template>
  <div class="items">
    <p v-if="!modelValue.length" class="empty-tip">还没有题项。请添加指定题 / 计题数 / 人工题。</p>

    <article
      v-for="(item, index) in modelValue"
      :key="index"
      class="item"
      :data-testid="'task-item-' + index"
    >
      <header class="item-h">
        <span class="item-no">#{{ index + 1 }}</span>
        <span class="item-type">{{ itemTypeText(item.type) }}</span>
        <span class="item-actions">
          <AppButton
            size="sm"
            variant="ghost"
            :disabled="index === 0"
            :data-testid="'item-up-' + index"
            @click="$emit('move', index, -1)"
          >
            上移
          </AppButton>
          <AppButton
            size="sm"
            variant="ghost"
            :disabled="index === modelValue.length - 1"
            :data-testid="'item-down-' + index"
            @click="$emit('move', index, 1)"
          >
            下移
          </AppButton>
          <AppButton
            size="sm"
            variant="ghost"
            :data-testid="'item-remove-' + index"
            @click="$emit('remove', index)"
          >
            删除
          </AppButton>
        </span>
      </header>

      <div v-if="item.type === 'PROBLEM'" class="item-b">
        <label class="fld">
          <span>平台</span>
          <select
            :value="item.platform ?? ''"
            :data-testid="'item-platform-' + index"
            @change="setPlatform(index, ($event.target as HTMLSelectElement).value)"
          >
            <option v-for="platform in TASK_PROBLEM_PLATFORMS" :key="platform" :value="platform">
              {{ platformLabelOf(platform) }}
            </option>
          </select>
        </label>
        <label class="fld grow">
          <span>题目 key</span>
          <input
            :value="item.problem_key ?? ''"
            maxlength="128"
            placeholder="例如 1900A / abc300_a / P1001"
            :data-testid="'item-key-' + index"
            @input="setField(index, { problem_key: ($event.target as HTMLInputElement).value })"
          />
        </label>
        <label class="fld grow">
          <span>题名（可选）</span>
          <input
            :value="item.problem_name ?? ''"
            maxlength="200"
            :data-testid="'item-name-' + index"
            @input="setField(index, { problem_name: ($event.target as HTMLInputElement).value })"
          />
        </label>
        <label class="fld grow">
          <span>规范化链接（可选）</span>
          <input
            :value="item.problem_url ?? ''"
            maxlength="512"
            :data-testid="'item-url-' + index"
            @input="setField(index, { problem_url: ($event.target as HTMLInputElement).value })"
          />
        </label>
      </div>

      <div v-else-if="item.type === 'COUNT'" class="item-b">
        <label class="fld">
          <span>窗口内 AC 目标题数（1..10000）</span>
          <input
            type="number"
            min="1"
            max="10000"
            :value="item.target_count ?? 1"
            :data-testid="'item-count-' + index"
            @input="setCount(index, ($event.target as HTMLInputElement).value)"
          />
        </label>
        <p class="tips">
          判定窗口 [开始时间, 截止时间)，力扣不在计题数范围内；过期后新 AC 不再计入。
        </p>
      </div>

      <div v-else class="item-b">
        <label class="fld grow">
          <span>人工题标题</span>
          <input
            :value="item.manual_title ?? ''"
            maxlength="200"
            :data-testid="'item-manual-title-' + index"
            @input="setField(index, { manual_title: ($event.target as HTMLInputElement).value })"
          />
        </label>
        <label class="fld grow">
          <span>说明（可选）</span>
          <textarea
            :value="item.manual_desc ?? ''"
            maxlength="2000"
            rows="2"
            :data-testid="'item-manual-desc-' + index"
            @input="setField(index, { manual_desc: ($event.target as HTMLTextAreaElement).value })"
          ></textarea>
        </label>
      </div>
    </article>
  </div>
</template>

<script setup lang="ts">
/** 题项编辑器：只编辑草稿，校验在 validation.ts / 页面提交前统一执行。 */
import AppButton from "@/shared/ui/AppButton.vue"
import { platformLabelOf } from "@/shared/utils/platform"
import type { TaskDraftItem } from "../validation"
import { TASK_ITEM_TYPE_TEXT, TASK_PROBLEM_PLATFORMS } from "../constants"

const props = defineProps<{ modelValue: TaskDraftItem[] }>()

const emit = defineEmits<{
  "update:modelValue": [items: TaskDraftItem[]]
  remove: [index: number]
  move: [index: number, delta: number]
}>()

const itemTypeText = (type: TaskDraftItem["type"]): string => TASK_ITEM_TYPE_TEXT[type] ?? type

const setField = (index: number, patch: Partial<TaskDraftItem>): void => {
  emit(
    "update:modelValue",
    props.modelValue.map((item, position) => (position === index ? { ...item, ...patch } : item)),
  )
}

const setPlatform = (index: number, platform: string): void => {
  setField(index, { platform })
}

const setCount = (index: number, value: string): void => {
  const count = Number(value)
  setField(index, { target_count: Number.isFinite(count) ? count : null })
}
</script>

<style scoped>
.items {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.empty-tip {
  margin: 0;
  padding: 12px;
  border: 1px dashed var(--line);
  border-radius: var(--r-ctl);
  font-size: 12px;
  color: var(--ink-3);
}
.item {
  border: 1px solid var(--line);
  border-radius: var(--r-ctl);
  background: var(--card);
}
.item-h {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 40px;
  padding: 0 12px;
  border-bottom: 1px solid var(--line-soft);
}
.item-no {
  font-size: 12px;
  color: var(--ink-3);
  font-variant-numeric: tabular-nums;
}
.item-type {
  font-size: 12px;
  font-weight: var(--fw-medium);
  color: var(--ink-2);
}
.item-actions {
  margin-left: auto;
  display: flex;
  gap: 2px;
}
.item-b {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  padding: 12px;
}
.fld {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 12px;
  color: var(--ink-2);
  min-width: 160px;
}
.fld.grow {
  flex: 1 1 200px;
}
input,
select,
textarea {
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
textarea {
  height: auto;
  padding: 8px 10px;
  resize: vertical;
}
.tips {
  margin: 0;
  font-size: 12px;
  color: var(--ink-3);
  align-self: flex-end;
}
</style>
