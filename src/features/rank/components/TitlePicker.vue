<template>
  <div ref="root" class="title-picker">
    <button type="button" class="picker-trigger" @click="open = !open">
      <TitleBadge v-if="currentTitle" :title="currentTitle" />
      <span v-else class="trigger-default">默认（按段位/身份）</span>
      <span class="chev" aria-hidden="true">▾</span>
    </button>

    <div v-if="open" class="picker-panel" role="listbox" aria-label="选择佩戴称号">
      <button
        type="button"
        class="picker-item"
        :class="{ on: !selected }"
        role="option"
        :aria-selected="!selected"
        @click="choose(null)"
      >
        <span class="item-default">默认（按段位/身份）</span>
      </button>
      <button
        v-for="option in options"
        :key="option.key"
        type="button"
        class="picker-item"
        :class="{ on: selected === option.key }"
        role="option"
        :aria-selected="selected === option.key"
        @click="choose(option.key)"
      >
        <TitleBadge :title="option.title" />
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * 佩戴称号选择器：面板内直接预览每个称号的标签样式，点选即佩戴。
 * 只展示传入的「已解锁」选项；点击外部自动收起。
 */
import { computed, onBeforeUnmount, onMounted, ref } from "vue"
import TitleBadge from "./TitleBadge.vue"
import type { TitleLike } from "../titles"
import type { TitleOption } from "../titlePreference"

const props = defineProps<{ options: TitleOption[]; selected: string | null }>()
const emit = defineEmits<{ change: [key: string | null] }>()

const root = ref<HTMLElement | null>(null)
const open = ref(false)

const currentTitle = computed<TitleLike | null>(
  () => props.options.find((option) => option.key === props.selected)?.title ?? null,
)

const choose = (key: string | null): void => {
  emit("change", key)
  open.value = false
}

const onDocClick = (event: MouseEvent): void => {
  if (!root.value || !(event.target instanceof Node)) return
  if (!root.value.contains(event.target)) open.value = false
}

onMounted(() => document.addEventListener("click", onDocClick))
onBeforeUnmount(() => document.removeEventListener("click", onDocClick))
</script>

<style scoped>
.title-picker {
  position: relative;
}
.picker-trigger {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  min-height: 34px;
  padding: 4px 10px;
  border: 1px solid var(--line);
  border-radius: var(--r-ctl);
  background: var(--card);
  color: var(--ink-2);
  font-family: var(--font);
  font-size: 13px;
  cursor: pointer;
  text-align: left;
}
.trigger-default {
  flex: 1;
}
.chev {
  margin-left: auto;
  color: var(--ink-3);
  font-size: 11px;
}
.picker-panel {
  position: absolute;
  z-index: 30;
  top: calc(100% + 4px);
  left: 0;
  min-width: 220px;
  max-height: 320px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 6px;
  background: var(--card);
  border: 1px solid var(--line);
  border-radius: var(--r-ctl);
  box-shadow: 0 8px 24px color-mix(in srgb, var(--ink) 12%, transparent);
}
.picker-item {
  display: flex;
  align-items: center;
  min-height: 34px;
  padding: 4px 8px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  cursor: pointer;
  text-align: left;
}
.picker-item:hover {
  background: var(--card-2);
}
.picker-item.on {
  background: var(--accent-soft);
}
.item-default {
  color: var(--ink-2);
  font-size: 12px;
}
</style>
