/**
 * 公告数据编排：列表（游标「加载更多」）/ 详情 / 编辑器（创建 + 更新）。
 *
 * 设计要点：
 * - 列表只用游标：next 链接原样回传，加载更多是**追加**，不猜 total；
 * - 列表项不含 content_md（正文只在详情返回），列表页不渲染正文；
 * - 写接口的 422/400 与 403/404 分开处理：403 → 无权限五态、404 → 空态、422 → 字段错误。
 */
import { computed, ref } from "vue"
import {
  createBulletin,
  deleteBulletin,
  getBulletin,
  listBulletins,
  updateBulletin,
  type Bulletin,
  type BulletinCreateRequest,
  type BulletinListItem,
  type BulletinsPage,
} from "./api"
import { BULLETIN_CONTENT_MAX, BULLETIN_TITLE_MAX } from "./format"
import { problemMessage } from "@/shared/api/problem"
import { useRequest } from "@/shared/composables/useRequest"
import { hasNextPage, nextCursorOf } from "@/shared/utils/cursor"

/** 公告列表：首屏 + 游标「加载更多」 */
export const useBulletinList = () => {
  const items = ref<BulletinListItem[]>([])
  const page = ref<BulletinsPage | null>(null)
  // 首屏默认 loading：避免挂载瞬间先闪一下「空态」再变加载态（五态不该抖动）
  const loading = ref(true)
  const loadingMore = ref(false)
  const errorText = ref("")
  /** 加载更多的错误单独放：不能把已经渲染出来的列表整块换成错误态 */
  const moreError = ref("")

  const hasNext = computed(() => hasNextPage(page.value))
  const isEmpty = computed(() => !loading.value && !errorText.value && items.value.length === 0)

  const load = async (): Promise<void> => {
    loading.value = true
    errorText.value = ""
    moreError.value = ""
    const result = await listBulletins({ limit: 20 })
    loading.value = false
    if (result.problem) {
      items.value = []
      page.value = null
      errorText.value = problemMessage(result.problem)
      return
    }
    items.value = result.data?.items ?? []
    page.value = result.data
  }

  /** 加载下一页并追加（游标来自上一页 next 链接，原样回传） */
  const loadMore = async (): Promise<void> => {
    const cursor = nextCursorOf(page.value)
    if (!cursor || loadingMore.value) return
    loadingMore.value = true
    moreError.value = ""
    const result = await listBulletins({ limit: 20, cursor })
    loadingMore.value = false
    if (result.problem) {
      moreError.value = problemMessage(result.problem)
      return
    }
    const nextItems = result.data?.items ?? []
    items.value = [...items.value, ...nextItems]
    page.value = result.data
  }

  return {
    items,
    page,
    loading,
    loadingMore,
    errorText,
    moreError,
    hasNext,
    isEmpty,
    load,
    loadMore,
  }
}

/** 公告详情：404 → 空态文案，403 → 无权限五态 */
export const useBulletinDetail = (id: string) => {
  const forbidden = ref(false)
  const notFound = ref(false)
  const {
    data: bulletin,
    loading,
    errorText,
    run,
    fail,
  } = useRequest<Bulletin>({
    initialLoading: true,
    errorTextOf: (problem) =>
      problem.status === 403 || problem.status === 404 ? "" : problemMessage(problem),
    onSuccess: () => {
      forbidden.value = false
    },
    onError: (problem) => {
      if (problem.status === 403) forbidden.value = true
      if (problem.status === 404) notFound.value = true
    },
  })

  const load = async (): Promise<void> => {
    if (!id) {
      fail("")
      notFound.value = true
      return
    }
    notFound.value = false
    await run(() => getBulletin(id))
  }

  /** 删除：返回错误文案（空串 = 成功） */
  const remove = async (): Promise<string> => {
    const result = await deleteBulletin(id)
    if (result.problem) {
      if (result.problem.status === 403) forbidden.value = true
      return problemMessage(result.problem)
    }
    bulletin.value = null
    return ""
  }

  return { bulletin, loading, errorText, forbidden, notFound, load, remove }
}

/**
 * 公告编辑器（新建 / 编辑共用）：
 * - 前端先校验（title 1..200、content_md trim 后非空且 ≤200000），不合法不发请求；
 * - 后端 422 → 归到「正文」字段错误（契约里 content_md 必填非空）；
 * - 保存成功把 id 放进 savedId，由页面决定跳详情还是列表。
 */
export const useBulletinEditor = (id = "") => {
  const isEdit = Boolean(id)

  const title = ref("")
  const contentMd = ref("")
  const isPinned = ref(false)

  const saving = ref(false)
  const titleError = ref("")
  const contentError = ref("")
  const forbidden = ref(false)
  const notFound = ref(false)
  const savedId = ref("")

  // 编辑模式要先 GET 回填，首屏就是加载态；新建模式直接出表单
  const {
    loading,
    errorText,
    run: runLoad,
  } = useRequest<Bulletin>({
    initialLoading: isEdit,
    errorTextOf: (problem) =>
      problem.status === 403 || problem.status === 404 ? "" : problemMessage(problem),
    onError: (problem) => {
      if (problem.status === 403) forbidden.value = true
      if (problem.status === 404) notFound.value = true
    },
    onSuccess: (data) => {
      if (!data) return
      title.value = data.title
      contentMd.value = data.content_md
      isPinned.value = data.is_pinned === true
    },
  })

  const load = async (): Promise<void> => {
    if (!isEdit) return
    await runLoad(() => getBulletin(id))
  }

  /** 表单校验：返回是否通过（错误写进 titleError/contentError） */
  const validate = (): boolean => {
    titleError.value = ""
    contentError.value = ""
    const trimmedTitle = title.value.trim()
    if (!trimmedTitle) {
      titleError.value = "标题不能为空"
    } else if (trimmedTitle.length > BULLETIN_TITLE_MAX) {
      titleError.value = "标题最多 " + BULLETIN_TITLE_MAX + " 个字符"
    }
    const trimmedContent = contentMd.value.trim()
    if (!trimmedContent) {
      contentError.value = "正文（Markdown）不能为空"
    } else if (trimmedContent.length > BULLETIN_CONTENT_MAX) {
      contentError.value = "正文最多 " + BULLETIN_CONTENT_MAX + " 个字符"
    }
    return !titleError.value && !contentError.value
  }

  /** 保存：返回错误文案（空串 = 成功，成功后可读 savedId） */
  const save = async (): Promise<string> => {
    errorText.value = ""
    if (!validate()) return "请先修正表单里的错误"
    const body: BulletinCreateRequest = {
      title: title.value.trim(),
      content_md: contentMd.value.trim(),
      is_pinned: isPinned.value,
    }
    saving.value = true
    const result = isEdit ? await updateBulletin(id, body) : await createBulletin(body)
    saving.value = false
    if (result.problem) {
      if (result.problem.status === 403) {
        forbidden.value = true
        return problemMessage(result.problem)
      }
      if (result.problem.status === 404) {
        notFound.value = true
        return problemMessage(result.problem)
      }
      if (result.problem.status === 422) {
        // 422 UNPROCESSABLE：正文/内容类校验失败，映射到正文字段（不发 Toast）
        contentError.value = problemMessage(result.problem)
        return contentError.value
      }
      errorText.value = problemMessage(result.problem)
      return errorText.value
    }
    savedId.value = result.data?.id ?? id
    return ""
  }

  return {
    isEdit,
    title,
    contentMd,
    isPinned,
    loading,
    saving,
    errorText,
    titleError,
    contentError,
    forbidden,
    notFound,
    savedId,
    load,
    validate,
    save,
  }
}
