/**
 * 单张统计卡的 AC/提交切换状态机：每张卡各自一份，不共享全局模式。
 *
 * - 鼠标/笔：pointerenter 80ms 后显示提交，pointerleave 120ms 后隐藏；再次进入/离开会取消旧 timer，
 *   避免快速划过时卡在提交态。
 * - 键盘：focus 立即显示提交，blur 恢复 AC（鼠标仍悬停或已钉住时保持）。Enter/Space 切换钉住，
 *   Escape 回到 AC。
 * - 触屏：pointerup（pointerType=touch）在提交/AC 间切换并钉住；点卡外或 Escape 复位。
 * - 只改展示态：数据刷新不重置当前态；卸载释放全部 timer 与全局 pointerdown listener。
 */
import {
  computed,
  getCurrentInstance,
  getCurrentScope,
  onMounted,
  onScopeDispose,
  ref,
  type Ref,
} from "vue"

export const HOVER_SHOW_DELAY_MS = 80
export const HOVER_HIDE_DELAY_MS = 120

type Timer = ReturnType<typeof setTimeout>

export const useStatCardSwitch = (canSwitch: () => boolean, root: Ref<HTMLElement | null>) => {
  const pinned = ref(false)
  const hovered = ref(false)
  const focused = ref(false)
  // 显式回 AC（Escape / 再次 Enter / 点外）后压住仍生效的 focus / hover，直到下一次交互
  const suppressed = ref(false)
  let pointerInside = false
  let enterTimer: Timer | null = null
  let leaveTimer: Timer | null = null

  const showing = computed(
    () => canSwitch() && !suppressed.value && (pinned.value || hovered.value || focused.value),
  )

  const clearEnterTimer = (): void => {
    if (enterTimer !== null) {
      clearTimeout(enterTimer)
      enterTimer = null
    }
  }
  const clearLeaveTimer = (): void => {
    if (leaveTimer !== null) {
      clearTimeout(leaveTimer)
      leaveTimer = null
    }
  }
  const clearTimers = (): void => {
    clearEnterTimer()
    clearLeaveTimer()
  }

  const isTouch = (event: Event): boolean => (event as PointerEvent).pointerType === "touch"

  const onPointerEnter = (event: Event): void => {
    if (!canSwitch() || isTouch(event)) return
    clearLeaveTimer()
    if (!pointerInside) suppressed.value = false
    pointerInside = true
    clearEnterTimer()
    enterTimer = setTimeout(() => {
      enterTimer = null
      if (pointerInside) hovered.value = true
    }, HOVER_SHOW_DELAY_MS)
  }

  const onPointerLeave = (event: Event): void => {
    if (!canSwitch() || isTouch(event)) return
    pointerInside = false
    clearEnterTimer()
    clearLeaveTimer()
    leaveTimer = setTimeout(() => {
      leaveTimer = null
      if (!pointerInside) hovered.value = false
    }, HOVER_HIDE_DELAY_MS)
  }

  const onFocus = (): void => {
    if (!canSwitch()) return
    focused.value = true
    suppressed.value = false
  }

  const onBlur = (): void => {
    focused.value = false
    suppressed.value = false
  }

  const togglePinned = (): void => {
    if (!canSwitch()) return
    if (pinned.value) {
      pinned.value = false
      suppressed.value = true
    } else {
      pinned.value = true
      suppressed.value = false
    }
  }

  const onPointerUp = (event: Event): void => {
    if (!canSwitch() || !isTouch(event)) return
    togglePinned()
  }

  const onKeydown = (event: KeyboardEvent): void => {
    if (!canSwitch()) return
    if (event.key === "Enter" || event.key === " " || event.key === "Spacebar") {
      event.preventDefault()
      if (event.repeat) return
      togglePinned()
      return
    }
    if (event.key === "Escape") {
      event.preventDefault()
      pinned.value = false
      hovered.value = false
      suppressed.value = true
      pointerInside = false
      clearTimers()
    }
  }

  const reset = (): void => {
    pinned.value = false
    hovered.value = false
    focused.value = false
    suppressed.value = false
    pointerInside = false
    clearTimers()
  }

  const onDocumentPointerDown = (event: Event): void => {
    if (!canSwitch()) return
    const rootEl = root.value
    const target = event.target
    if (rootEl && target && rootEl.contains(target as Node)) return
    reset()
  }

  const cleanup = (): void => {
    clearTimers()
    pointerInside = false
    if (typeof document !== "undefined") {
      document.removeEventListener("pointerdown", onDocumentPointerDown, true)
    }
  }

  if (getCurrentInstance()) {
    onMounted(() => {
      document.addEventListener("pointerdown", onDocumentPointerDown, true)
    })
  }
  if (getCurrentScope()) onScopeDispose(cleanup)

  return {
    showing,
    onPointerEnter,
    onPointerLeave,
    onPointerUp,
    onFocus,
    onBlur,
    onKeydown,
  }
}
