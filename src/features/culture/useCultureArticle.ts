/**
 * 文化文章详情：加载 / 乐观点赞收藏（失败回滚）/ staff 审核·置顶·归档。
 *
 * 五态由页面消费：loading / notFound（可不见文章按 404）/ forbidden / error / content。
 */
import { computed, ref, type Ref } from "vue"
import { useAuthStore } from "@/shared/stores/auth"
import { problemMessage } from "@/shared/api/problem"
import {
  archiveCultureArticle,
  fetchCultureArticle,
  setCultureArticleFavorite,
  setCultureArticleLike,
  updateCultureArticle,
  type ApiResult,
  type CultureArticleDetail,
  type CultureReviewStatus,
} from "./api"
import {
  canEditCultureContent,
  canPinCulture,
  canReviewCulture,
  isCultureStaff,
} from "./permissions"

export const useCultureArticle = (articleId: Ref<string> | string) => {
  const id = typeof articleId === "string" ? ref(articleId) : articleId
  const auth = useAuthStore()

  const article = ref<CultureArticleDetail | null>(null)
  // 详情页挂载即 load()：初始加载态，避免空态/内容闪烁
  const loading = ref(true)
  const errorText = ref("")
  const notFound = ref(false)
  const forbidden = ref(false)
  const mutating = ref(false)
  const actionError = ref("")

  const isAuthor = computed(
    () => !!article.value && !!auth.user?.id && article.value.author_id === auth.user.id,
  )
  const isStaff = computed(() => isCultureStaff(auth.role))
  const canEdit = computed(() =>
    canEditCultureContent(auth.role, article.value?.author_id, auth.user?.id),
  )
  const canReview = computed(
    () =>
      canReviewCulture(auth.role) &&
      (article.value?.status === "PENDING" || article.value?.status === "DRAFT"),
  )
  const canPin = computed(() => canPinCulture(auth.role) && article.value?.status === "PUBLISHED")
  const canArchive = computed(
    () => (isAuthor.value || isStaff.value) && article.value?.status === "PUBLISHED",
  )
  const isInteractive = computed(() => article.value?.status === "PUBLISHED")

  const load = async (): Promise<void> => {
    loading.value = true
    errorText.value = ""
    notFound.value = false
    forbidden.value = false
    actionError.value = ""
    const result = await fetchCultureArticle(id.value)
    loading.value = false
    if (result.problem) {
      if (result.problem.status === 404) {
        notFound.value = true
        return
      }
      if (result.problem.status === 403) {
        forbidden.value = true
        errorText.value = problemMessage(result.problem)
        return
      }
      errorText.value = problemMessage(result.problem)
      return
    }
    article.value = result.data
  }

  const runMutation = async (
    action: () => Promise<ApiResult<CultureArticleDetail>>,
  ): Promise<boolean> => {
    actionError.value = ""
    mutating.value = true
    const result = await action()
    mutating.value = false
    if (result.problem) {
      actionError.value = problemMessage(result.problem)
      return false
    }
    if (result.data) article.value = result.data
    return true
  }

  /**
   * 点赞：先乐观改 UI（计数 ±1，最低 0），请求失败回滚到点击前的状态并给出错误。
   * 服务端 PUT/DELETE 均幂等，成功后再以响应为准（并发时计数以服务端为准）。
   */
  const toggleLike = async (): Promise<boolean> => {
    const current = article.value
    if (!current || mutating.value) return false
    const target = !current.liked
    const previousLiked = current.liked
    const previousCount = current.like_count
    article.value = {
      ...current,
      liked: target,
      like_count: Math.max(0, previousCount + (target ? 1 : -1)),
    }
    actionError.value = ""
    mutating.value = true
    const result = await setCultureArticleLike(current.id, target)
    mutating.value = false
    if (result.problem) {
      article.value = {
        ...current,
        liked: previousLiked,
        like_count: previousCount,
      }
      actionError.value = problemMessage(result.problem)
      return false
    }
    if (result.data && article.value) {
      article.value = {
        ...article.value,
        liked: result.data.liked,
        like_count: result.data.like_count,
      }
    }
    return true
  }

  /** 收藏：同点赞的乐观更新 + 失败回滚 */
  const toggleFavorite = async (): Promise<boolean> => {
    const current = article.value
    if (!current || mutating.value) return false
    const target = !current.favorited
    const previousFavorited = current.favorited
    const previousCount = current.favorite_count
    article.value = {
      ...current,
      favorited: target,
      favorite_count: Math.max(0, previousCount + (target ? 1 : -1)),
    }
    actionError.value = ""
    mutating.value = true
    const result = await setCultureArticleFavorite(current.id, target)
    mutating.value = false
    if (result.problem) {
      article.value = {
        ...current,
        favorited: previousFavorited,
        favorite_count: previousCount,
      }
      actionError.value = problemMessage(result.problem)
      return false
    }
    if (result.data && article.value) {
      article.value = {
        ...article.value,
        favorited: result.data.favorited,
        favorite_count: result.data.favorite_count,
      }
    }
    return true
  }

  const review = async (status: CultureReviewStatus, rejectReason = ""): Promise<boolean> => {
    const body = status === "REJECTED" ? { status, reject_reason: rejectReason.trim() } : { status }
    return runMutation(() => updateCultureArticle(id.value, body))
  }

  const togglePin = async (): Promise<boolean> => {
    const current = article.value
    if (!current) return false
    return runMutation(() => updateCultureArticle(id.value, { pinned: !current.pinned }))
  }

  const archive = async (): Promise<boolean> => {
    actionError.value = ""
    mutating.value = true
    const result = await archiveCultureArticle(id.value, article.value?.title ?? "")
    mutating.value = false
    if (result.problem) {
      actionError.value = problemMessage(result.problem)
      return false
    }
    if (article.value) {
      article.value = { ...article.value, status: "ARCHIVED", pinned: false }
    }
    return true
  }

  return {
    article,
    loading,
    errorText,
    notFound,
    forbidden,
    mutating,
    actionError,
    isAuthor,
    isStaff,
    canEdit,
    canReview,
    canPin,
    canArchive,
    isInteractive,
    load,
    refresh: load,
    toggleLike,
    toggleFavorite,
    review,
    togglePin,
    archive,
  }
}
