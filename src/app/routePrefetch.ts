/**
 * 路由 chunk 预热（app 层基础设施）。
 *
 * 只提前调用路由记录上的动态 import 函数：不导航、不跑守卫、不发 API 请求，
 * 也不改变任何权限状态。页面 chunk 加载完即止；失败静默，留给真正导航时重试。
 */
import type { RouteRecordNormalized, Router } from "vue-router"

/** 与路由守卫同口径的当前角色上下文（不依赖 Pinia，便于测试） */
export interface RoutePrefetchContext {
  isLogin: boolean
  isStaff: boolean
  isAdmin: boolean
}

type RouteComponentLoader = () => Promise<unknown>

/** 供链接事件委托判断：只接受站内绝对路径 */
const isInternalPath = (href: string): boolean => href.startsWith("/") && !href.startsWith("//")

/** 路由是否属于当前上下文可访问的范围（与 meta.requiresRole / meta.public 对齐） */
export const canAccessRoute = (
  route: Pick<RouteRecordNormalized, "meta">,
  ctx: RoutePrefetchContext,
): boolean => {
  const required = route.meta.requiresRole
  if (required === "admin") return ctx.isLogin && ctx.isAdmin
  if (required === "staff") return ctx.isLogin && ctx.isStaff
  if (route.meta.public === true) return !ctx.isLogin
  return ctx.isLogin
}

interface PrefetchableRoute {
  components?: Record<string, unknown> | null
  meta: RouteRecordNormalized["meta"]
}

/** 路由全部懒加载，component 即返回 Promise 的 import 包装；静态函数组件不在此列 */
const loaderOf = (route: PrefetchableRoute): RouteComponentLoader | null => {
  const component = route.components?.default
  return typeof component === "function" ? (component as RouteComponentLoader) : null
}

/** 同一个 loader 的在途/成功 Promise 只保留一份；失败移除，允许后续重试 */
const loaderPromises = new WeakMap<RouteComponentLoader, Promise<void>>()

export const prefetchRouteLoader = (loader: RouteComponentLoader): Promise<void> => {
  const existing = loaderPromises.get(loader)
  if (existing) return existing
  // 推迟到微任务再调用 loader，保证先登记再去重（同步抛错也会进入拒绝分支）
  const pending = Promise.resolve()
    .then(() => loader())
    .then(
      () => undefined,
      () => {
        loaderPromises.delete(loader)
      },
    )
  loaderPromises.set(loader, pending)
  return pending
}

type IdleTask = () => void
type IdleHost = {
  requestIdleCallback?: (callback: IdleTask, options?: { timeout?: number }) => number
  cancelIdleCallback?: (handle: number) => void
}

/**
 * 默认空闲调度：浏览器有 requestIdleCallback 就用它；没有时退回 setTimeout，
 * 延迟一小段时间让首屏先完成渲染/交互。
 */
export const scheduleIdleTask = (task: IdleTask): (() => void) => {
  const host = globalThis as unknown as IdleHost
  if (typeof host.requestIdleCallback === "function") {
    const handle = host.requestIdleCallback(task, { timeout: 2000 })
    return () => host.cancelIdleCallback?.(handle)
  }
  const timer = setTimeout(task, 200)
  return () => clearTimeout(timer)
}

export interface RoutePrefetchOptions {
  /** 当前角色；会话尚未初始化时返回 null，此时不预取 */
  getContext: () => RoutePrefetchContext | null
  /** 事件委托容器；默认 document */
  eventRoot?: Document | HTMLElement | null
  /** 空闲调度器；测试可注入 */
  scheduleIdle?: (task: IdleTask) => () => void
  /** 安装时是否安排一次空闲预取（默认 true） */
  prefetchOnInstall?: boolean
}

export interface RoutePrefetchHandle {
  /** 安排一次空闲预取（同一时刻只保留一个待执行任务） */
  prefetchAccessible: () => void
  /** 立即预取某个站内目标对应的路由 chunk */
  prefetchTarget: (to: string) => void
  /** 撤销监听与尚未执行的任务 */
  dispose: () => void
}

export const installRoutePrefetch = (
  router: Router,
  options: RoutePrefetchOptions,
): RoutePrefetchHandle => {
  const scheduleIdle = options.scheduleIdle ?? scheduleIdleTask
  const eventRoot = options.eventRoot ?? (typeof document === "undefined" ? null : document)
  let pendingIdleCancel: (() => void) | null = null
  let disposed = false

  const prefetchAccessibleNow = (): void => {
    const ctx = options.getContext()
    if (!ctx) return
    for (const record of router.getRoutes()) {
      if (!canAccessRoute(record, ctx)) continue
      const loader = loaderOf(record)
      if (loader) void prefetchRouteLoader(loader)
    }
  }

  const prefetchAccessible = (): void => {
    if (disposed || pendingIdleCancel) return
    pendingIdleCancel = scheduleIdle(() => {
      pendingIdleCancel = null
      if (!disposed) prefetchAccessibleNow()
    })
  }

  const matchedRecordOf = (to: string): PrefetchableRoute | null => {
    try {
      const matched = router.resolve(to).matched
      for (let index = matched.length - 1; index >= 0; index -= 1) {
        const record = matched[index]
        if (record && loaderOf(record)) return record
      }
    } catch {
      // 非法或站外目标不预取
    }
    return null
  }

  const prefetchTarget = (to: string): void => {
    if (disposed || !isInternalPath(to)) return
    const ctx = options.getContext()
    if (!ctx) return
    const record = matchedRecordOf(to)
    if (!record || !canAccessRoute(record, ctx)) return
    const loader = loaderOf(record)
    if (loader) void prefetchRouteLoader(loader)
  }

  const onHoverOrFocus = (event: Event): void => {
    const target = event.target
    if (!(target instanceof Element)) return
    const anchor = target.closest("a[href]")
    if (!anchor) return
    const href = anchor.getAttribute("href")
    if (href) prefetchTarget(href)
  }

  eventRoot?.addEventListener("mouseover", onHoverOrFocus)
  eventRoot?.addEventListener("focusin", onHoverOrFocus)

  if (options.prefetchOnInstall !== false) prefetchAccessible()

  return {
    prefetchAccessible,
    prefetchTarget,
    dispose: () => {
      if (disposed) return
      disposed = true
      pendingIdleCancel?.()
      pendingIdleCancel = null
      eventRoot?.removeEventListener("mouseover", onHoverOrFocus)
      eventRoot?.removeEventListener("focusin", onHoverOrFocus)
    },
  }
}
