<template>
  <Teleport to="body">
    <Transition name="modal-fade">
      <div
        v-if="open"
        class="modal-mask"
        role="presentation"
        data-testid="modal-mask"
        @click.self="handleBackdrop"
      >
        <div
          ref="panelEl"
          class="modal"
          role="dialog"
          aria-modal="true"
          tabindex="-1"
          :aria-label="title"
          :style="{ maxWidth: width + 'px' }"
        >
          <div class="modal-h">
            <div class="modal-tt">
              <div class="modal-t">{{ title }}</div>
              <div v-if="subtitle" class="modal-s">{{ subtitle }}</div>
            </div>
            <AppButton size="icon" variant="ghost" aria-label="关闭" @click="requestClose">
              <svg
                class="ico"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.8"
                stroke-linecap="round"
                aria-hidden="true"
              >
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </AppButton>
          </div>
          <div class="modal-b">
            <slot />
          </div>
          <div v-if="$slots.footer" class="modal-f">
            <slot name="footer" />
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
/**
 * 统一弹窗（DESIGN_SYSTEM §九「以后可以继续抽的公共组件」）。
 *
 * 用法：props open/title，footer 插槽放操作按钮；内容放默认插槽。
 * 交互：点遮罩 / 右上角 × / Esc 关闭（emit close）；打开时锁 body 滚动，关闭或卸载时恢复。
 * 说明：按钮一律用 AppButton；视觉只用 theme.css token，无写死色值。
 */
import { onBeforeUnmount, ref, watch } from "vue"
import { useDialogFocus } from "@/shared/composables/useDialogFocus"
import AppButton from "@/shared/ui/AppButton.vue"

const props = withDefaults(
  defineProps<{
    open: boolean
    title: string
    subtitle?: string
    /** 弹窗最大宽度（桌面端；≤640 由样式压到可视宽度） */
    width?: number
    /** 点遮罩是否关闭；默认 true */
    closeOnBackdrop?: boolean
  }>(),
  {
    subtitle: "",
    width: 480,
    closeOnBackdrop: true,
  },
)

const emit = defineEmits<{ close: [] }>()

const panelEl = ref<HTMLElement | null>(null)
useDialogFocus(panelEl, () => props.open)

let previousBodyOverflow = ""
let listening = false

const lockBody = () => {
  if (typeof document === "undefined") return
  previousBodyOverflow = document.body.style.overflow
  document.body.style.overflow = "hidden"
}

const unlockBody = () => {
  if (typeof document === "undefined") return
  document.body.style.overflow = previousBodyOverflow
  previousBodyOverflow = ""
}

const requestClose = () => {
  if (!props.open) return
  emit("close")
}

const handleBackdrop = () => {
  if (props.closeOnBackdrop) requestClose()
}

/** Esc 关闭：监听 document（焦点不在弹窗内时也能关） */
const onDocumentKeydown = (event: KeyboardEvent) => {
  if (event.key !== "Escape") return
  requestClose()
}

const startListening = () => {
  if (listening || typeof document === "undefined") return
  listening = true
  document.addEventListener("keydown", onDocumentKeydown)
}

const stopListening = () => {
  if (!listening || typeof document === "undefined") return
  listening = false
  document.removeEventListener("keydown", onDocumentKeydown)
}

watch(
  () => props.open,
  (open) => {
    if (open) {
      lockBody()
      startListening()
    } else {
      unlockBody()
      stopListening()
    }
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  unlockBody()
  stopListening()
})
</script>

<style scoped>
.modal-mask {
  position: fixed;
  inset: 0;
  z-index: 200;
  background: var(--scrim-mask);
  display: flex;
  align-items: flex-start;
  justify-content: center;
  padding: 48px 16px;
  overflow-y: auto;
}

.modal {
  width: 100%;
  background: var(--card);
  border: 1px solid var(--line);
  border-radius: var(--r-card);
  box-shadow: var(--shadow-modal);
  overflow: hidden;
}
.modal:focus {
  outline: none;
}

.modal-h {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 12px 12px 8px 16px;
}

.modal-tt {
  flex: 1;
  min-width: 0;
}

.modal-t {
  font-size: 15px;
  font-weight: var(--fw-bold);
  line-height: 22px;
  color: var(--ink);
  overflow-wrap: anywhere;
}

.modal-s {
  font-size: 12px;
  color: var(--ink-3);
  line-height: 18px;
  margin-top: 2px;
}

.modal-h .ico {
  width: 16px;
  height: 16px;
}

.modal-b {
  padding: 4px 16px 16px;
  font-size: 13px;
  color: var(--ink-2);
  line-height: 1.7;
  overflow-wrap: anywhere;
}

.modal-f {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  padding: 0 16px 16px;
}

.modal-fade-enter-active,
.modal-fade-leave-active {
  transition: opacity 0.16s ease;
}

.modal-fade-enter-active .modal,
.modal-fade-leave-active .modal {
  transition: transform 0.16s var(--ds-ease);
}

.modal-fade-enter-from,
.modal-fade-leave-to {
  opacity: 0;
}

.modal-fade-enter-from .modal,
.modal-fade-leave-to .modal {
  transform: translateY(8px);
}

@media (max-width: 640px) {
  .modal-mask {
    padding: 16px;
    align-items: center;
  }

  .modal {
    max-height: calc(100vh - 32px);
    display: flex;
    flex-direction: column;
  }

  .modal-b {
    overflow-y: auto;
  }
}
</style>
