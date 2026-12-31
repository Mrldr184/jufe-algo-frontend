<template>
  <div class="tag-input">
    <div v-if="modelValue.length > 0" class="tag-chips">
      <span v-for="tag in modelValue" :key="tag" class="tag-chip" :title="tag">
        <span class="tag-text">{{ tag }}</span>
        <button
          type="button"
          class="tag-remove"
          :disabled="disabled"
          :aria-label="'移除标签 ' + tag"
          @click="removeTag(tag)"
        >
          ×
        </button>
      </span>
    </div>
    <div class="tag-add">
      <input
        v-model="input"
        class="inp tag-inp"
        type="text"
        :maxlength="maxRunes"
        :disabled="disabled"
        :placeholder="placeholder"
        @keydown.enter.prevent="commit"
        @keydown.,.prevent="commit"
        @blur="commit"
      />
      <AppButton size="sm" :disabled="disabled || !input.trim()" @click="commit"
        >添加标签</AppButton
      >
      <span class="muted num">{{ modelValue.length }} / {{ maxTags }}</span>
    </div>
    <p v-if="error" class="tag-error">{{ error }}</p>
  </div>
</template>

<script setup lang="ts">
/**
 * 标签编辑器（≤20 个、每个 ≤30 字，Enter / 逗号 / 失焦提交，重复自动忽略）。
 * 与后端 normalizeCultureTags 口径一致，页面不用再手写去重逻辑。
 */
import { ref } from "vue"
import AppButton from "@/shared/ui/AppButton.vue"

const props = withDefaults(
  defineProps<{
    modelValue: string[]
    disabled?: boolean
    maxTags?: number
    maxRunes?: number
    placeholder?: string
  }>(),
  {
    disabled: false,
    maxTags: 20,
    maxRunes: 30,
    placeholder: "输入标签后按 Enter 添加（如：动态规划、校赛）",
  },
)

const emit = defineEmits<{ "update:modelValue": [string[]] }>()

const input = ref("")
const error = ref("")

const commit = () => {
  const tag = input.value.trim()
  if (!tag) return
  error.value = ""
  if (tag.length > props.maxRunes) {
    error.value = "单个标签不能超过 " + props.maxRunes + " 字"
    return
  }
  if (props.modelValue.includes(tag)) {
    input.value = ""
    return
  }
  if (props.modelValue.length >= props.maxTags) {
    error.value = "标签最多 " + props.maxTags + " 个"
    return
  }
  emit("update:modelValue", props.modelValue.concat(tag))
  input.value = ""
}

const removeTag = (tag: string) => {
  if (props.disabled) return
  emit(
    "update:modelValue",
    props.modelValue.filter((item) => item !== tag),
  )
}
</script>

<style scoped>
/* 只写标签布局；chip 颜色走主题变量。 */
.tag-input {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.tag-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.tag-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  max-width: 100%;
  height: 24px;
  padding: 0 4px 0 10px;
  border-radius: var(--r-pill);
  border: 1px solid var(--line);
  background: var(--card-2);
  font-size: var(--fs-2xs);
  color: var(--ink-2);
}

.tag-text {
  min-width: 0;
  max-width: 220px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.tag-remove {
  width: 18px;
  height: 18px;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: var(--ink-3);
  font-size: 14px;
  line-height: 18px;
  padding: 0;
  cursor: pointer;
  flex: none;
}

.tag-remove:hover:not(:disabled) {
  color: var(--bad);
  background: var(--bad-soft);
}

.tag-add {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.tag-inp {
  flex: 1 1 200px;
  max-width: 360px;
  height: 32px;
  font-size: 12px;
}

.tag-error {
  margin: 0;
  color: var(--bad);
  font-size: 12px;
}
@media (max-width: 640px) {
  .tag-inp {
    font-size: 16px;
  }
}
</style>
