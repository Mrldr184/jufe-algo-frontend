/**
 * 弹层焦点：进入后聚焦面板，Tab 限制在栈顶面板内循环，关闭后回到打开前元素。
 * 多个弹层叠加时只由栈顶处理 Tab，避免各自循环互相抢焦点。
 */
import { onBeforeUnmount, onMounted, watch, type Ref } from "vue"

const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not(:disabled)",
  "input:not(:disabled)",
  "select:not(:disabled)",
  "textarea:not(:disabled)",
  '[tabindex]:not([tabindex="-1"])',
].join(",")

const stack: HTMLElement[] = []

const focusableIn = (panel: HTMLElement): HTMLElement[] =>
  Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) => typeof el.checkVisibility !== "function" || el.checkVisibility(),
  )

export const useDialogFocus = (
  panelRef: Readonly<Ref<HTMLElement | null>>,
  isOpen: () => boolean,
): void => {
  let panel: HTMLElement | null = null
  let opener: HTMLElement | null = null
  let listening = false

  const onKeydown = (event: KeyboardEvent): void => {
    if (event.key !== "Tab" || !panel || stack[stack.length - 1] !== panel) return
    const items = focusableIn(panel)
    if (items.length === 0) {
      event.preventDefault()
      return
    }
    const first = items[0] as HTMLElement
    const last = items[items.length - 1] as HTMLElement
    const current = document.activeElement
    if (!current || !panel.contains(current)) {
      event.preventDefault()
      first.focus()
      return
    }
    if (event.shiftKey) {
      if (current === first || current === panel) {
        event.preventDefault()
        last.focus()
      }
    } else if (current === last) {
      event.preventDefault()
      first.focus()
    }
  }

  const activate = (): void => {
    const el = panelRef.value
    if (listening || !el) return
    panel = el
    opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
    listening = true
    if (!stack.includes(el)) stack.push(el)
    document.addEventListener("keydown", onKeydown)
    if (!el.contains(document.activeElement)) el.focus({ preventScroll: true })
  }

  const deactivate = (): void => {
    if (!listening || !panel) return
    listening = false
    document.removeEventListener("keydown", onKeydown)
    const index = stack.lastIndexOf(panel)
    if (index !== -1) stack.splice(index, 1)
    const previous = opener
    panel = null
    opener = null
    if (previous?.isConnected) previous.focus({ preventScroll: true })
  }

  onMounted(() => {
    if (isOpen()) activate()
  })

  watch(
    isOpen,
    (open) => {
      if (open) activate()
      else deactivate()
    },
    { flush: "post" },
  )

  onBeforeUnmount(deactivate)
}
