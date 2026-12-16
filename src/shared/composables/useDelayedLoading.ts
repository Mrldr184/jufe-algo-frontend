/**
 * 加载态延迟揭示（全站统一阈值）。
 *
 * 为什么延迟：接口常见 0.1~0.2s 内返回；立即渲染“加载中”/骨架只会闪一下再被内容替换，
 * 比短暂空白更晃眼。挂载后先以透明度 0 占位（DOM 仍在、屏幕阅读器仍可读、布局不跳），
 * 超过阈值才揭示；在阈值内卸载则用户从未看到加载态。
 */
import { onBeforeUnmount, onMounted, ref, type Ref } from "vue"

/** 加载态揭示阈值（毫秒）：小于该值的等待不显示加载态，避免闪烁 */
export const LOADING_REVEAL_DELAY_MS = 300

export interface DelayedLoading {
  /** 是否已到揭示时机；false 时调用方应保持元素占位但视觉不可见 */
  revealed: Ref<boolean>
}

export const useDelayedLoading = (delayMs: number = LOADING_REVEAL_DELAY_MS): DelayedLoading => {
  const revealed = ref(false)
  let timer: ReturnType<typeof setTimeout> | null = null

  onMounted(() => {
    timer = setTimeout(() => {
      timer = null
      revealed.value = true
    }, delayMs)
  })

  onBeforeUnmount(() => {
    if (timer === null) return
    clearTimeout(timer)
    timer = null
  })

  return { revealed }
}
