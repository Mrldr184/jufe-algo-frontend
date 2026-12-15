<template>
  <div v-if="html" class="md-body" data-testid="markdown-body" v-html="html"></div>
  <p v-else class="md-empty muted">{{ emptyText }}</p>
</template>

<script setup lang="ts">
/**
 * Markdown 安全渲染（文化文章正文 / 编辑器预览）。
 *
 * 所有内容先 marked 渲染、再 DOMPurify.sanitize 清洗后才交给 v-html（spec §9 / R20），
 * 页面里禁止自己拼 HTML 或用 v-html 渲染未清洗内容。
 */
import { computed } from "vue"
import { renderMarkdown } from "@/shared/utils/markdown"

const props = withDefaults(
  defineProps<{
    markdown: string
    emptyText?: string
  }>(),
  { emptyText: "暂无正文" },
)

const html = computed(() => renderMarkdown(props.markdown))
</script>

<style scoped>
/* 只写 Markdown 内容排版；颜色/字体全部走主题变量，不覆盖公共类。 */
.md-body {
  max-width: 680px;
  font-size: var(--fs-md);
  line-height: 28px;
  font-weight: var(--fw-body);
  color: var(--ink);
  overflow-wrap: anywhere;
}

.md-body :deep(h1),
.md-body :deep(h2),
.md-body :deep(h3),
.md-body :deep(h4),
.md-body :deep(h5),
.md-body :deep(h6) {
  margin: 24px 0 12px;
  color: var(--ink);
  font-weight: var(--fw-bold);
  line-height: 1.4;
}

.md-body :deep(h1) {
  font-size: var(--fs-2xl);
  line-height: var(--lh-2xl);
}

.md-body :deep(h2) {
  font-size: var(--fs-xl);
  line-height: var(--lh-xl);
}

.md-body :deep(h3) {
  font-size: var(--fs-lg);
  line-height: var(--lh-lg);
}

.md-body :deep(h4),
.md-body :deep(h5),
.md-body :deep(h6) {
  font-size: var(--fs-md);
  line-height: var(--lh-md);
}

.md-body :deep(p) {
  margin: 0 0 20px;
}

.md-body :deep(a) {
  color: var(--accent);
  text-decoration: underline;
  text-underline-offset: 2px;
}

.md-body :deep(ul),
.md-body :deep(ol) {
  margin: 0 0 20px;
  padding-left: 24px;
}

.md-body :deep(li) {
  margin-bottom: 8px;
}

.md-body :deep(blockquote) {
  margin: 0 0 12px;
  padding: 4px 12px;
  border-left: 3px solid var(--line);
  color: var(--ink-3);
  background: var(--card-2);
  border-radius: 0 8px 8px 0;
}

.md-body :deep(code) {
  font-family: var(--mono);
  font-size: var(--fs-sm);
  background: var(--card-2);
  border-radius: 4px;
  padding: 1px 5px;
}

.md-body :deep(pre) {
  margin: 0 0 12px;
  padding: 12px;
  background: var(--card-2);
  border: 1px solid var(--line-soft);
  border-radius: var(--r-ctl);
  overflow-x: auto;
}

.md-body :deep(pre code) {
  background: transparent;
  padding: 0;
  font-size: var(--fs-sm);
  line-height: 22px;
  white-space: pre;
}

/*
 * 正文图只保证「等比 + 不溢出 + 不放大」：max-width 封顶、height:auto 让浏览器按原图比例算高。
 * 不要在这里写 width/height/object-fit(cover) —— 作者的内联 style 已被 DOMPurify 剥掉
 * （shared/utils/markdown.ts 的 FORBID_ATTR），所以「比例」只能由这条规则负责。
 */
.md-body :deep(img) {
  max-width: 100%;
  height: auto;
  vertical-align: bottom;
  border-radius: var(--r-ctl);
  border: 1px solid var(--line-soft);
}

.md-body :deep(table) {
  display: block;
  width: 100%;
  max-width: 100%;
  overflow-x: auto;
  border-collapse: collapse;
  margin: 0 0 12px;
}

.md-body :deep(th),
.md-body :deep(td) {
  border: 1px solid var(--line-soft);
  padding: 8px 12px;
  font-size: var(--fs-xs);
  text-align: left;
  white-space: nowrap;
}

.md-body :deep(hr) {
  border: 0;
  border-top: 1px solid var(--line-soft);
  margin: 16px 0;
}

.md-empty {
  margin: 0;
  line-height: 1.8;
}
</style>
