import { useRoute, useRouter } from "vue-router"

export type RankTab = "ranking" | "classes"
export type QueryPatch = Record<string, string | null | undefined>

export const firstQueryValue = (value: unknown): string => {
  const raw = Array.isArray(value) ? value[0] : value
  return typeof raw === "string" ? raw : ""
}

export const tabFromQuery = (value: unknown): RankTab =>
  firstQueryValue(value) === "classes" ? "classes" : "ranking"

/** 排行榜页的 URL query 读写：仅当前导航仍是排行榜时才允许同步/改写 query。 */
export function useRankQuery() {
  const route = useRoute()
  const router = useRouter()

  /** KeepAlive 失活后本页 watcher 仍存活，必须确认当前路由仍是排行榜 */
  const isRankRoute = (): boolean => route.name === "Rank" || route.path === "/rank"

  const replaceQuery = (updates: QueryPatch): void => {
    if (!isRankRoute()) return
    const query = { ...(route.query ?? {}) } as Record<string, string | null | undefined>
    for (const [key, value] of Object.entries(updates)) {
      if (value === null) delete query[key]
      else if (value !== undefined) query[key] = value
    }
    void router.replace({ query: query as Record<string, string | null> })
  }

  return { route, isRankRoute, replaceQuery }
}
