<template>
  <div class="md-editor">
    <div class="md-editor-bar">
      <div class="seg-tabs" role="tablist" aria-label="Markdown 编辑与预览">
        <button
          type="button"
          class="t"
          :class="{ on: tab === 'edit' }"
          :disabled="disabled"
          @click="tab = 'edit'"
        >
          编辑
        </button>
        <button type="button" class="t" :class="{ on: tab === 'preview' }" @click="tab = 'preview'">
          预览
        </button>
      </div>
      <span class="muted num">{{ contentLength }} 字 · {{ sizeText }}</span>
    </div>

    <textarea
      v-if="tab === 'edit'"
      class="inp md-textarea mono"
      data-testid="markdown-editor"
      :value="modelValue"
      :disabled="disabled"
      rows="16"
      maxlength="204800"
      :placeholder="placeholder"
      @input="onInput"
    ></textarea>
    <div v-else class="md-preview">
      <MarkdownView :markdown="modelValue" empty-text="还没有内容，切回「编辑」开始写 Markdown" />
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * Markdown 编辑器（文化投稿 / 编辑页）：编辑 + 预览两个 Tab。
 * 不做富文本工具栏（用 Markdown），预览复用 MarkdownView（marked + DOMPurify）。
 */
import { computed, ref } from "vue"
import MarkdownView from "@/shared/ui/markdown/MarkdownView.vue"

const props = withDefaults(
  defineProps<{
    modelValue: string
    disabled?: boolean
    placeholder?: string
  }>(),
  {
    disabled: false,
    placeholder: "支持 Markdown（GFM）：标题 / 列表 / 代码块 / 链接 / 图片…",
  },
)

const emit = defineEmits<{ "update:modelValue": [string] }>()

const tab = ref<"edit" | "preview">("edit")

const contentLength = computed(() => String(props.modelValue || "").length)

const sizeText = computed(() => {
  // 后端限制 200KB，这里按 UTF-8 字节数给作者一个可见的余量提示
  const bytes =
    typeof TextEncoder !== "undefined"
      ? new TextEncoder().encode(String(props.modelValue || "")).length
      : contentLength.value
  return bytes >= 1024 ? (bytes / 1024).toFixed(1) + " KB" : bytes + " B"
})

const onInput = (event: Event) => {
  emit("update:modelValue", (event.target as HTMLTextAreaElement).value)
}
</script>

<style scoped>
/* 只写编辑器布局；控件视觉走公共类。 */
.md-editor {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.md-editor-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.md-textarea {
  height: auto;
  min-height: 260px;
  padding: 12px;
  font-size: 13px;
  line-height: 1.7;
  resize: vertical;
}

.md-preview {
  min-height: 260px;
  padding: 12px 16px;
  border: 1px solid var(--line);
  border-radius: var(--r-ctl);
  background: var(--bg);
  overflow-y: auto;
  max-height: 520px;
}

@media (max-width: 640px) {
  .md-textarea {
    min-height: 200px;
    font-size: 16px;
  }

  .md-preview {
    min-height: 200px;
    max-height: none;
  }
}
</style>
