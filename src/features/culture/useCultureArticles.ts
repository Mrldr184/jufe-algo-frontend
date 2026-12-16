/**
 * 文化文章列表（游标分页 / 加载更多 / 五态）。
 *
 * 契约：排序由服务端固定 pinned DESC, published_at DESC；next 为 null 即末页。
 * 本 composable 只把 next 链接里的 cursor 原样回传（shared/utils/cursor），不猜 total。
 *
 * favorited="me" 是服务端收藏过滤（W7-R35）：只返回当前用户收藏的**已发布**文章，
 * 排序与游标语义同普通列表（不按收藏时间排序），不新增端点。
 */
import { computed, ref } from "vue"
import {
  fetchCultureArticles,
  type CultureArticle,
  type CultureArticleCategory,
  type CultureArticleListStatus,
  type CultureArticlesPage,
  type CultureArticlesQuery,
} from "./api"
import { problemMessage } from "@/shared/api/problem"
import { hasNextPage, nextCursorOf } from "@/shared/utils/cursor"

export interface UseCultureArticlesOptions {
  category?: CultureArticleCategory | ""
  status?: CultureArticleListStatus | ""
  limit?: number
  /** 传 "me" 即 GET /api/culture/articles?favorited=me（我的收藏；服务端过滤） */
  favorited?: "me"
}

const PAGE_SIZE = 20

/** 我的收藏（服务端 favorited=me；返回结构与其他列表完全一致，页面只需处理五态） */
export const useFavoriteArticles = (limit?: number) =>
  useCultureArticles({ favorited: "me", limit })

export const useCultureArticles = (options: UseCultureArticlesOptions = {}) => {
  const category = ref<CultureArticleCategory | "">(options.category ?? "")
  const status = ref<CultureArticleListStatus | "">(options.status ?? "")
  const favorited = options.favorited
  const limit = Math.min(100, Math.max(1, options.limit ?? PAGE_SIZE))

  const items = ref<CultureArticle[]>([])
  const page = ref<CultureArticlesPage | null>(null)
  // 首次挂载即会 load()：初始就是加载态，避免先闪空态再切加载态
  const loading = ref(true)
  const loadingMore = ref(false)
  const errorText = ref("")
  const moreError = ref("")
  const forbidden = ref(false)

  const hasMore = computed(() => hasNextPage(page.value))
  const isEmpty = computed(
    () => !loading.value && !errorText.value && !forbidden.value && items.value.length === 0,
  )

  /** 请求序号：KeepAlive 返回刷新与栏目切换可能并发，旧响应不能覆盖/追加到新列表 */
  let loadSeq = 0
  let moreSeq = 0

  const queryOf = (cursor?: string): CultureArticlesQuery => {
    const query: CultureArticlesQuery = { limit }
    if (category.value) query.category = category.value
    if (status.value) query.status = status.value
    if (favorited) query.favorited = favorited
    if (cursor) query.cursor = cursor
    return query
  }

  const load = async (): Promise<void> => {
    const ticket = ++loadSeq
    // 刷新/换栏目后，在途的「加载更多」结果作废，不能追加到新列表
    moreSeq += 1
    loadingMore.value = false
    loading.value = true
    errorText.value = ""
    moreError.value = ""
    forbidden.value = false
    const result = await fetchCultureArticles(queryOf())
    if (ticket !== loadSeq) return
    loading.value = false
    if (result.problem) {
      items.value = []
      page.value = null
      if (result.problem.status === 403) {
        forbidden.value = true
        errorText.value = problemMessage(result.problem)
        return
      }
      errorText.value = problemMessage(result.problem)
      return
    }
    items.value = (result.data?.items ?? []) as CultureArticle[]
    page.value = result.data
  }

  const loadMore = async (): Promise<void> => {
    if (loading.value || loadingMore.value || !hasMore.value) return
    const cursor = nextCursorOf(page.value)
    if (!cursor) return
    const ticket = ++moreSeq
    loadingMore.value = true
    moreError.value = ""
    const result = await fetchCultureArticles(queryOf(cursor))
    if (ticket !== moreSeq) return
    loadingMore.value = false
    if (result.problem) {
      // 已加载的内容保留，只在底部提示「加载更多失败」
      moreError.value = problemMessage(result.problem)
      return
    }
    const nextItems = (result.data?.items ?? []) as CultureArticle[]
    const seen = new Set(items.value.map((item) => item.id))
    items.value = items.value.concat(nextItems.filter((item) => !seen.has(item.id)))
    page.value = result.data
  }

  const applyCategory = async (next: CultureArticleCategory | ""): Promise<void> => {
    if (category.value === next) return
    category.value = next
    await load()
  }

  const removeItem = (id: string): void => {
    items.value = items.value.filter((item) => item.id !== id)
  }

  return {
    category,
    status,
    items,
    page,
    loading,
    loadingMore,
    errorText,
    moreError,
    forbidden,
    hasMore,
    isEmpty,
    load,
    refresh: load,
    loadMore,
    applyCategory,
    removeItem,
  }
}
