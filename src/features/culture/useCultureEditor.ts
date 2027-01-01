/**
 * 投稿/编辑表单状态机：编辑时加载文章、校验、提交（学生投稿落 PENDING；staff 直接发布）。
 *
 * 注意：PATCH 只提交内容字段（title/summary/content_md/tags/cover_asset_id），
 * 不提交 category（契约 PATCH 不接受）、也不提交 status/pinned（审核与置顶走详情页的 staff 操作）。
 */
import { computed, reactive, ref } from "vue"
import { useAuthStore } from "@/shared/stores/auth"
import { problemMessage } from "@/shared/api/problem"
import { useRequest } from "@/shared/composables/useRequest"
import {
  createCultureArticle,
  fetchCultureArticle,
  updateCultureArticle,
  type CultureArticleDetail,
  type CultureArticleStatus,
} from "./api"
import { canEditCultureContent } from "./permissions"
import {
  emptyCultureArticleForm,
  normalizeCultureTags,
  validateCultureArticleForm,
  type CultureArticleForm,
  type CultureArticleFormErrors,
} from "./validation"

export interface CultureEditorSubmitResult {
  ok: boolean
  id?: string
  status?: CultureArticleStatus
}

export const useCultureEditor = (articleId?: string) => {
  const auth = useAuthStore()
  const form = reactive<CultureArticleForm>(emptyCultureArticleForm())
  const existing = ref<CultureArticleDetail | null>(null)

  const notFound = ref(false)
  const forbidden = ref(false)
  const saving = ref(false)
  const submitError = ref("")
  const fieldErrors = ref<CultureArticleFormErrors>({})

  // 编辑模式挂载即 load()：初始加载态，避免先闪空表单再切加载态
  const {
    loading,
    errorText: loadError,
    run: runLoad,
  } = useRequest<CultureArticleDetail>({
    initialLoading: Boolean(articleId),
    errorTextOf: (problem) => (problem.status === 404 ? "" : problemMessage(problem)),
    onError: (problem) => {
      if (problem.status === 404) notFound.value = true
    },
    onSuccess: (article) => {
      if (!article) {
        notFound.value = true
        return
      }
      existing.value = article
      if (!canEditCultureContent(auth.role, article.author_id, auth.user?.id)) {
        forbidden.value = true
        return
      }
      // ARCHIVED 是历史墓碑（已删除）：只读展示，不允许再改内容
      if (article.status === "ARCHIVED") {
        forbidden.value = true
        return
      }
      applyArticle(article)
    },
  })

  const isEdit = computed(() => !!articleId)
  const canEdit = computed(() => {
    if (!articleId) return true
    if (!existing.value) return false
    return canEditCultureContent(auth.role, existing.value.author_id, auth.user?.id)
  })

  const applyArticle = (article: CultureArticleDetail): void => {
    form.category = article.category
    form.title = article.title
    form.summary = article.summary ?? ""
    form.content = article.content_md
    form.tags = article.tags.slice(0, 10)
    form.coverAssetId = article.cover_asset_id
  }

  const load = async (): Promise<void> => {
    if (!articleId) return
    notFound.value = false
    forbidden.value = false
    await runLoad(() => fetchCultureArticle(articleId))
  }

  const submit = async (): Promise<CultureEditorSubmitResult> => {
    fieldErrors.value = validateCultureArticleForm(form)
    submitError.value = ""
    if (Object.keys(fieldErrors.value).length > 0) return { ok: false }

    const body = {
      title: form.title.trim(),
      summary: form.summary.trim() || null,
      content_md: form.content,
      cover_asset_id: form.coverAssetId,
      tags: normalizeCultureTags(form.tags),
    }
    saving.value = true
    const result = articleId
      ? await updateCultureArticle(articleId, body)
      : await createCultureArticle({ ...body, category: form.category })
    saving.value = false
    if (result.problem) {
      submitError.value = problemMessage(result.problem)
      return { ok: false }
    }
    return { ok: true, id: result.data?.id, status: result.data?.status }
  }

  return {
    form,
    existing,
    isEdit,
    canEdit,
    loading,
    loadError,
    notFound,
    forbidden,
    saving,
    submitError,
    fieldErrors,
    load,
    submit,
  }
}
