/**
 * 高频只读页面的 KeepAlive 缓存口径（App.vue 的 RouterView 使用）。
 *
 * - 白名单按路由名登记，KeepAlive 的 include 按页面组件名匹配：两个名字都列在
 *   CACHED_PAGES 里，routePageCache.test.ts 会核对真实页面组件的名字；
 * - 缓存上限 8（6 个白名单 + 2 个余量），超出由 KeepAlive 按 LRU 淘汰；
 * - 会话 key 由用户 id 与角色组成：App.vue 用它作 KeepAlive 的 key，退出/换号/角色变化
 *   会重建 KeepAlive，旧缓存连同组件实例一起销毁，不会把上一用户的数据留给下一用户；
 * - 表单、登录、编辑、详情、后台与轮询页面不在白名单，KeepAlive 不缓存它们。
 */
export const PAGE_CACHE_MAX = 8

export interface CachedPage {
  /** 路由名（src/app/router/index.ts 的 name） */
  route: string
  /** 页面组件名：<script setup> 按文件名推断，KeepAlive include 用它匹配 */
  component: string
}

export const CACHED_PAGES: readonly CachedPage[] = [
  { route: "Home", component: "HomePage" },
  { route: "Tasks", component: "TasksPage" },
  { route: "Rank", component: "RankPage" },
  { route: "Teams", component: "TeamsPage" },
  { route: "Contests", component: "ContestsPage" },
  { route: "CultureList", component: "CultureListPage" },
]

export const CACHED_PAGE_ROUTE_NAMES: string[] = CACHED_PAGES.map((page) => page.route)
export const CACHED_PAGE_COMPONENT_NAMES: string[] = CACHED_PAGES.map((page) => page.component)

const cachedRouteNames = new Set(CACHED_PAGE_ROUTE_NAMES)

export const isCachedPageRoute = (routeName: string | symbol | null | undefined): boolean =>
  typeof routeName === "string" && cachedRouteNames.has(routeName)

/** 当前会话的缓存命名空间：必须包含用户 id 与角色；匿名用固定值（登录/注册页不缓存） */
export const pageCacheSessionKey = (
  user: { id?: string | null; role?: string | null } | null | undefined,
): string => {
  if (!user?.id) return "anonymous"
  return "user:" + user.id + ":" + (user.role ?? "")
}

/** 白名单路由的实例 key 带上会话；非白名单返回 undefined，不改变它们原有的复用行为 */
export const cachedPageKey = (
  routeName: string | symbol | null | undefined,
  sessionKey: string,
): string | undefined =>
  isCachedPageRoute(routeName) ? sessionKey + ":" + String(routeName) : undefined
