/**
 * KeepAlive 缓存组件的「再次激活」刷新钩子。
 *
 * 为什么跳过首次激活：KeepAlive 首次挂载时 onActivated 与 onMounted 几乎同时触发，
 * 页面/卡片自己的 onMounted 已经拉取过首屏数据，首次激活再刷新会重复请求。
 *
 * 之后每次从其他路由/页面返回（再次 onActivated）：距上次刷新满 intervalMs 才调用一次
 * refresh（默认 0 表示每次激活都刷新）。后台刷新失败不向全局冒泡，避免打断激活流程；
 * 旧内容保留与错误展示由调用方决定。组件卸载或 KeepAlive 缓存销毁后 Vue 不再派发激活钩子。
 */
import { onActivated, onBeforeUnmount, onDeactivated } from "vue"

export const useActivationRefresh = (
  refresh: () => void | Promise<unknown>,
  intervalMs = 0,
): void => {
  let firstActivation = true
  // 同一激活周期只处理一次：正常 Vue 只派发一次，这里兜底防止重复触发导致一次返回刷新多次
  let handledInActivation = false
  let stopped = false
  let lastRefreshedAt = 0
  const interval = Math.max(0, intervalMs)

  const runRefresh = (): void => {
    try {
      void Promise.resolve(refresh()).catch(() => {
        // 后台刷新失败不影响页面；调用方按自己的数据/错误态决定怎么展示
      })
    } catch {
      // refresh 同步抛错同样吞掉，避免打断激活流程
    }
  }

  onActivated(() => {
    if (stopped || handledInActivation) return
    handledInActivation = true
    if (firstActivation) {
      firstActivation = false
      // 首屏数据在 onMounted 已拉取；以这次挂载激活作为节流起点
      lastRefreshedAt = Date.now()
      return
    }
    const now = Date.now()
    if (now - lastRefreshedAt < interval) return
    lastRefreshedAt = now
    runRefresh()
  })

  onDeactivated(() => {
    handledInActivation = false
  })

  onBeforeUnmount(() => {
    stopped = true
  })
}
