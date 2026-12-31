<template>
  <div class="toast-container">
    <transition-group name="toast" tag="div">
      <div
        v-for="toast in toasts"
        :key="toast.id"
        class="toast"
        :class="toast.type"
        data-testid="toast"
        :data-type="toast.type"
      >
        <div class="toast-content">
          {{ toast.message }}
        </div>
      </div>
    </transition-group>
  </div>
</template>

<script setup>
import { ref, nextTick, onMounted, onUnmounted } from "vue"
import { resolveToastId } from "@/shared/ui/toastIds"

const toasts = ref([])

const showToast = async (message, type = "info", duration = 5000, eventId) => {
  // 优先使用事件里的单调自增 id 作为列表 key / 定时器标识，
  // 同毫秒连续弹多个 toast 也不会重复；旧事件没有 id 时回退时间戳。
  const id = resolveToastId(eventId)
  const toast = {
    id,
    message,
    type,
    duration,
    timer: null,
  }

  toasts.value.push(toast)

  // 等待DOM更新完成
  await nextTick()

  // 找到对应的toast并设置定时器
  const index = toasts.value.findIndex((t) => t.id === id)
  if (index !== -1) {
    // 设置定时器，duration + 300ms（滑入动画时间）
    toasts.value[index].timer = setTimeout(() => {
      removeToast(id)
    }, duration)
  }
}

const removeToast = (id) => {
  const index = toasts.value.findIndex((t) => t.id === id)
  if (index !== -1) {
    if (toasts.value[index].timer) {
      clearTimeout(toasts.value[index].timer)
    }
    toasts.value.splice(index, 1)
  }
}

// 监听全局toast事件
const handleToastEvent = (event) => {
  const { id, message, type, duration } = event.detail || {}
  showToast(message, type, duration, id)
}

onMounted(() => {
  window.addEventListener("show-toast", handleToastEvent)
})

onUnmounted(() => {
  window.removeEventListener("show-toast", handleToastEvent)
})

// 暴露方法供全局调用
defineExpose({
  showToast,
})
</script>

<style scoped>
.toast-container {
  position: fixed;
  left: 50%;
  bottom: 24px;
  transform: translateX(-50%);
  z-index: 9999;
  display: flex;
  flex-direction: column-reverse;
  align-items: center;
  gap: 8px;
  max-width: calc(100vw - 32px);
  /* 鼠标事件穿透，避免遮挡页面操作 */
  pointer-events: none;
}

.toast {
  max-width: min(560px, calc(100vw - 32px));
  min-height: 40px;
  padding: 10px 16px;
  border-radius: 10px;
  border: 1px solid var(--line);
  background: var(--card);
  color: var(--ink);
  box-shadow: var(--shadow);
  display: flex;
  align-items: center;
}

.toast-enter-active,
.toast-leave-active {
  transition:
    opacity 0.16s ease,
    transform 0.16s ease;
}

.toast-move {
  transition: transform 0.16s ease;
}

.toast-enter-from,
.toast-leave-to {
  opacity: 0;
  transform: translateY(8px);
}

.toast.success {
  border-color: color-mix(in srgb, var(--ok) 40%, var(--line));
}
.toast.success .toast-content {
  color: var(--ok);
}

.toast.warn {
  border-color: color-mix(in srgb, var(--warn) 40%, var(--line));
}
.toast.warn .toast-content {
  color: var(--warn);
}

.toast.error {
  border-color: color-mix(in srgb, var(--bad) 40%, var(--line));
}
.toast.error .toast-content {
  color: var(--bad);
}

.toast.info .toast-content {
  color: var(--ink-2);
}

.toast-content {
  font-size: 13px;
  font-weight: var(--fw-body);
  line-height: 1.45;
  overflow-wrap: anywhere;
}
</style>
