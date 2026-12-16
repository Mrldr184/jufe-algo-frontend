<template>
  <div ref="root" class="title-picker" @focusout="onFocusOut">
    <AppButton
      class="picker-trigger"
      size="md"
      aria-haspopup="listbox"
      :aria-expanded="open"
      :aria-controls="listboxId"
      @click="toggle"
      @keydown="onTriggerKeydown"
    >
      <TitleBadge v-if="currentTitle" :title="currentTitle" />
      <span v-else class="trigger-default">默认（按段位/身份）</span>
      <span class="chev" aria-hidden="true">▾</span>
    </AppButton>

    <div
      v-if="open"
      :id="listboxId"
      ref="panel"
      class="picker-panel"
      role="listbox"
      aria-label="选择佩戴称号"
      @keydown="onPanelKeydown"
    >
      <AppButton
        class="picker-item"
        :class="{ on: !selected }"
        size="sm"
        variant="ghost"
        role="option"
        :aria-selected="!selected"
        @click="choose(null)"
      >
        <span class="item-default">默认（按段位/身份）</span>
      </AppButton>
      <AppButton
        v-for="option in options"
        :key="option.key"
        class="picker-item"
        :class="{ on: selected === option.key }"
        size="sm"
        variant="ghost"
        role="option"
        :aria-selected="selected === option.key"
        @click="choose(option.key)"
      >
        <TitleBadge :title="option.title" />
      </AppButton>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * 佩戴称号选择器：只展示传入的已解锁选项。
 * 列表可用方向键 / Home / End 移动焦点，Escape 收起并把焦点还给触发按钮。
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId } from "vue"
import AppButton from "@/shared/ui/AppButton.vue"
import TitleBadge from "./TitleBadge.vue"
import type { TitleLike } from "../titles"
import type { TitleOption } from "../titlePreference"

const props = defineProps<{ options: TitleOption[]; selected: string | null }>()
const emit = defineEmits<{ change: [key: string | null] }>()

const root = ref<HTMLElement | null>(null)
const panel = ref<HTMLElement | null>(null)
const open = ref(false)
const listboxId = useId()

const currentTitle = computed<TitleLike | null>(
  () => props.options.find((option) => option.key === props.selected)?.title ?? null,
)

const triggerElement = (): HTMLElement | null =>
  root.value?.querySelector<HTMLElement>(".picker-trigger") ?? null

const optionElements = (): HTMLElement[] =>
  Array.from(panel.value?.querySelectorAll<HTMLElement>('[role="option"]') ?? [])

const focusSelectedOption = async (): Promise<void> => {
  await nextTick()
  const items = optionElements()
  const selectedItem = items.find((item) => item.getAttribute("aria-selected") === "true")
  ;(selectedItem ?? items[0])?.focus()
}

const openPicker = (): void => {
  open.value = true
  void focusSelectedOption()
}

const closePicker = (restoreFocus: boolean): void => {
  open.value = false
  if (restoreFocus) {
    void nextTick(() => triggerElement()?.focus())
  }
}

const toggle = (): void => {
  if (open.value) {
    closePicker(false)
    return
  }
  openPicker()
}

const choose = (key: string | null): void => {
  emit("change", key)
  closePicker(true)
}

const onTriggerKeydown = (event: KeyboardEvent): void => {
  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    event.preventDefault()
    if (!open.value) {
      openPicker()
      return
    }
    const items = optionElements()
    const target = event.key === "ArrowDown" ? items[0] : items[items.length - 1]
    target?.focus()
  } else if (event.key === "Escape" && open.value) {
    event.preventDefault()
    closePicker(true)
  }
}

const onPanelKeydown = (event: KeyboardEvent): void => {
  const items = optionElements()
  if (!items.length) return
  const currentIndex = items.indexOf(document.activeElement as HTMLElement)
  switch (event.key) {
    case "ArrowDown":
      event.preventDefault()
      items[(currentIndex + 1 + items.length) % items.length]?.focus()
      break
    case "ArrowUp":
      event.preventDefault()
      items[(currentIndex - 1 + items.length) % items.length]?.focus()
      break
    case "Home":
      event.preventDefault()
      items[0]?.focus()
      break
    case "End":
      event.preventDefault()
      items[items.length - 1]?.focus()
      break
    case "Escape":
      event.preventDefault()
      closePicker(true)
      break
  }
}

const onFocusOut = (event: FocusEvent): void => {
  if (!open.value) return
  const next = event.relatedTarget
  if (next instanceof Node && root.value?.contains(next)) return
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
  min-width: 0;
}
.title-picker > .picker-trigger {
  width: 100%;
  justify-content: space-between;
}
.trigger-default {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-align: left;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.chev {
  margin-left: auto;
  color: var(--ink-3);
  font-size: var(--fs-2xs);
  line-height: 1;
}
.picker-panel {
  position: absolute;
  z-index: 30;
  top: calc(100% + 4px);
  left: 0;
  min-width: 220px;
  max-width: min(320px, calc(100vw - 32px));
  max-height: 320px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: var(--sp-1);
  padding: var(--sp-2);
  background: var(--card);
  border: 1px solid var(--line);
  border-radius: var(--r-ctl);
  box-shadow: 0 8px 24px color-mix(in srgb, var(--ink) 12%, transparent);
}
.title-picker .picker-item {
  width: 100%;
  justify-content: flex-start;
}
.title-picker .picker-item.on {
  background: var(--accent-soft);
}
.item-default {
  color: var(--ink-2);
  font-size: var(--fs-xs);
  line-height: var(--lh-xs);
}
</style>
