/**
 * 文化文章详情：加载 / 乐观点赞收藏（失败回滚）/ staff 审核·置顶·删除。
 *
 * 五态由页面消费：loading / notFound（可不见文章按 404）/ forbidden / error / content。
 */
import { computed, ref, type Ref } from "vue"
import { useAuthStore } from "@/shared/stores/auth"
import { problemMessage } from "@/shared/api/problem"
import {
  deleteCultureArticle,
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

/** 删除结果：removed=false 时 message 是人话；alreadyDeleted=true 表示后端已无这篇（重复删 404） */
export interface CultureRemoveResult {
  removed: boolean
  alreadyDeleted: boolean
  message: string
}

export const useCultureArticle = (articleId: Ref<string> | string) => {
  const articleIdRef = typeof articleId === "string" ? ref(articleId) : articleId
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
  /** 编辑入口：作者本人或 staff；ARCHIVED 是历史墓碑（已删除），不再可编辑 */
  const canEdit = computed(
    () =>
      article.value?.status !== "ARCHIVED" &&
      canEditCultureContent(auth.role, article.value?.author_id, auth.user?.id),
  )
  const canReview = computed(
    () =>
      canReviewCulture(auth.role) &&
      (article.value?.status === "PENDING" || article.value?.status === "DRAFT"),
  )
  const canPin = computed(() => canPinCulture(auth.role) && article.value?.status === "PUBLISHED")
  /**
   * 删除：作者本人或 staff，任何状态都可删（DRAFT/PENDING/REJECTED/PUBLISHED/ARCHIVED）。
   * ARCHIVED 是历史状态（DELETE 已改为硬删除），旧归档行同样只能靠它清理。
   */
  const canDelete = computed(() => !!article.value && (isAuthor.value || isStaff.value))
  const isInteractive = computed(() => article.value?.status === "PUBLISHED")

  // 每次取数/写操作都带序号：切换参数后旧响应一律丢弃，不能覆盖当前文章
  let loadSeq = 0
  let actionSeq = 0

  const load = async (): Promise<void> => {
    const id = articleIdRef.value
    const seq = ++loadSeq
    actionSeq += 1
    // 切换/重试立即清空上一实体，加载或失败态下也不显示旧文章
    article.value = null
    loading.value = true
    errorText.value = ""
    notFound.value = false
    forbidden.value = false
    actionError.value = ""
    mutating.value = false
    const result = await fetchCultureArticle(id)
    if (seq !== loadSeq) return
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
    const seq = loadSeq
    const id = articleIdRef.value
    const actionId = ++actionSeq
    actionError.value = ""
    mutating.value = true
    const result = await action()
    if (actionId === actionSeq) mutating.value = false
    if (seq !== loadSeq || id !== articleIdRef.value) return false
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
    const seq = loadSeq
    const currentId = current.id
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
    const actionId = ++actionSeq
    const result = await setCultureArticleLike(currentId, target)
    if (actionId === actionSeq) mutating.value = false
    if (seq !== loadSeq || article.value?.id !== currentId) return false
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
    const seq = loadSeq
    const currentId = current.id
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
    const actionId = ++actionSeq
    const result = await setCultureArticleFavorite(currentId, target)
    if (actionId === actionSeq) mutating.value = false
    if (seq !== loadSeq || article.value?.id !== currentId) return false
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
    return runMutation(() => updateCultureArticle(articleIdRef.value, body))
  }

  const togglePin = async (): Promise<boolean> => {
    const current = article.value
    if (!current) return false
    return runMutation(() => updateCultureArticle(articleIdRef.value, { pinned: !current.pinned }))
  }

  /**
   * 删除文章（硬删除，不可恢复）。
   *
   * 404 视作「这篇已经被删掉了」（重复删 / 别人先删），不算失败：清本地并让页面回列表。
   * 403（不是作者也不是 staff）与 422（confirm_title 与标题不一致）按 problem 文案原样给出。
   */
  const remove = async (confirmTitle: string): Promise<CultureRemoveResult> => {
    const seq = loadSeq
    const id = articleIdRef.value
    const actionId = ++actionSeq
    actionError.value = ""
    mutating.value = true
    const result = await deleteCultureArticle(id, confirmTitle)
    if (actionId === actionSeq) mutating.value = false
    if (seq !== loadSeq || id !== articleIdRef.value) {
      return { removed: false, alreadyDeleted: false, message: "" }
    }
    if (result.problem) {
      if (result.problem.status === 404) {
        article.value = null
        notFound.value = true
        return { removed: true, alreadyDeleted: true, message: "" }
      }
      actionError.value = problemMessage(result.problem)
      return { removed: false, alreadyDeleted: false, message: actionError.value }
    }
    article.value = null
    notFound.value = true
    return { removed: true, alreadyDeleted: false, message: "" }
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
    canDelete,
    isInteractive,
    load,
    refresh: load,
    toggleLike,
    toggleFavorite,
    review,
    togglePin,
    remove,
  }
}
