<template>
  <Teleport to="body">
    <Transition name="ops-drawer">
      <div v-if="open" class="mask" role="presentation" @click.self="handleBackdrop">
        <aside
          ref="panelEl"
          class="drawer"
          role="dialog"
          aria-modal="true"
          tabindex="-1"
          :aria-label="title"
          :style="{ maxWidth: width + 'px' }"
        >
          <header class="drawer-h">
            <div class="tt">
              <div class="tt-title">{{ title }}</div>
              <div v-if="subtitle" class="tt-sub">{{ subtitle }}</div>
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
          </header>
          <div class="drawer-b">
            <slot />
          </div>
          <footer v-if="$slots.footer" class="drawer-f">
            <slot name="footer" />
          </footer>
        </aside>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
/**
 * 右侧详情抽屉（后台审计/配置页共用）。
 *
 * 与 AppModal 的分工：弹窗用于短确认；抽屉用于「列表行 → 只读详情 / 编辑」，
 * 内容可纵向滚动，宽度受 max-width 限制（≤640 占满可视宽度）。
 * 交互：Esc / 右上角 × / 点遮罩（closeOnBackdrop）关闭；打开时锁 body 滚动。
 */
import { onBeforeUnmount, ref, watch } from "vue"
import { useDialogFocus } from "@/shared/composables/useDialogFocus"
import AppButton from "@/shared/ui/AppButton.vue"

const props = withDefaults(
  defineProps<{
    open: boolean
    title: string
    subtitle?: string
    /** 抽屉最大宽度（桌面端；≤640 由样式压到整屏） */
    width?: number
    /** 点遮罩是否关闭；编辑类抽屉建议传 false，避免误触丢失草稿 */
    closeOnBackdrop?: boolean
  }>(),
  {
    subtitle: "",
    width: 560,
    closeOnBackdrop: true,
  },
)

const emit = defineEmits<{ close: [] }>()

const panelEl = ref<HTMLElement | null>(null)
useDialogFocus(panelEl, () => props.open)

/* body 滚动锁：多个抽屉/弹窗叠加时用计数，避免先关的解锁了后开的 */
let lockCount = 0
let savedOverflow = ""
let locked = false

const lockBody = (): void => {
  if (typeof document === "undefined" || locked) return
  if (lockCount === 0) {
    savedOverflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
  }
  lockCount += 1
  locked = true
}

const unlockBody = (): void => {
  if (!locked) return
  locked = false
  lockCount = Math.max(0, lockCount - 1)
  if (lockCount === 0 && typeof document !== "undefined") {
    document.body.style.overflow = savedOverflow
    savedOverflow = ""
  }
}

const requestClose = (): void => {
  if (!props.open) return
  emit("close")
}

const handleBackdrop = (): void => {
  if (props.closeOnBackdrop) requestClose()
}

let listening = false
const onDocumentKeydown = (event: KeyboardEvent): void => {
  if (event.key !== "Escape") return
  requestClose()
}

const startListening = (): void => {
  if (listening || typeof document === "undefined") return
  listening = true
  document.addEventListener("keydown", onDocumentKeydown)
}

const stopListening = (): void => {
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
.mask {
  position: fixed;
  inset: 0;
  z-index: 180;
  display: flex;
  justify-content: flex-end;
  background: var(--scrim-mask);
}

.drawer {
  width: 100%;
  height: 100%;
  min-width: 0;
  display: flex;
  flex-direction: column;
  background: var(--card);
  border-left: 1px solid var(--line);
}
.drawer:focus {
  outline: none;
}

.drawer-h {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 12px 12px 8px 16px;
  border-bottom: 1px solid var(--line);
}

.tt {
  flex: 1;
  min-width: 0;
}

.tt-title {
  font-size: 15px;
  font-weight: var(--fw-bold);
  line-height: 22px;
  color: var(--ink);
  overflow-wrap: anywhere;
}

.tt-sub {
  margin-top: 2px;
  font-size: 12px;
  line-height: 18px;
  color: var(--ink-3);
  overflow-wrap: anywhere;
}

.ico {
  width: 16px;
  height: 16px;
}

.drawer-b {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 16px;
  font-size: 13px;
  color: var(--ink-2);
}

.drawer-f {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  padding: 12px 16px;
  border-top: 1px solid var(--line);
}

.ops-drawer-enter-active,
.ops-drawer-leave-active {
  transition: opacity 0.16s var(--ds-ease);
}

.ops-drawer-enter-active .drawer,
.ops-drawer-leave-active .drawer {
  transition: transform 0.16s var(--ds-ease);
}

.ops-drawer-enter-from,
.ops-drawer-leave-to {
  opacity: 0;
}

.ops-drawer-enter-from .drawer,
.ops-drawer-leave-to .drawer {
  transform: translateX(24px);
}
</style>
