/**
 * KeepAlive 缓存页的「再次进入」刷新钩子（PR7，2026-12-05）。
 *
 * - 首次挂载不额外请求：页面自己的 onMounted 已经加载过数据；
 * - 之后每次 onActivated（从其他路由返回）时，距上次刷新超过 intervalMs 才重跑 refresh；
 * - 只在 KeepAlive 白名单页使用，不改变页面原有加载逻辑。
 */
import { onActivated, onMounted } from "vue"

export const useActivationRefresh = (
  refresh: () => void | Promise<unknown>,
  intervalMs = 60_000,
): void => {
  let lastRefreshedAt = Date.now()

  onMounted(() => {
    lastRefreshedAt = Date.now()
  })

  onActivated(() => {
    if (Date.now() - lastRefreshedAt < intervalMs) return
    lastRefreshedAt = Date.now()
    void refresh()
  })
}
