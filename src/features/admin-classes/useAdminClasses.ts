/**
 * 班级列表状态（W2-18）：type/status 筛选 + 游标分页 + 五态。
 */
import { computed, ref } from "vue"
import {
  archiveClass,
  createClass,
  listClassMembers,
  listClasses,
  mergeClasses,
  patchClass,
  type AdminClass,
  type AdminClassesPage,
  type ClassCreateRequest,
  type ClassMembersPage,
  type ClassMergeResponse,
  type ClassPatchRequest,
  type ClassMergeRequest,
  type ClassesQuery,
} from "./api"
import {
  hasNextPage,
  hasPrevPage,
  nextCursorOf,
  trailBack,
  trailDepth,
  trailForward,
  trailHasPrev,
  trailReset,
  type CursorTrail,
} from "@/shared/utils/cursor"
import { problemMessage } from "@/shared/api/problem"

const cursorOfLink = (link: string | undefined): string | undefined => {
  if (!link) return undefined
  const index = link.indexOf("cursor=")
  return index < 0 ? undefined : link.slice(index + "cursor=".length)
}

export const useAdminClasses = () => {
  const query = ref<ClassesQuery>({ limit: 20 })
  const rows = ref<AdminClass[]>([])
  const page = ref<AdminClassesPage | null>(null)
  const trail = ref<CursorTrail>(trailReset())
  const loading = ref(false)
  const errorText = ref("")

  const hasNext = computed(() => hasNextPage(page.value))
  const hasPrev = computed(() => trailHasPrev(trail.value) || hasPrevPage(page.value))
  const depth = computed(() => trailDepth(trail.value))

  const load = async (cursor?: string): Promise<void> => {
    loading.value = true
    errorText.value = ""
    const result = await listClasses({ ...query.value, ...(cursor ? { cursor } : {}) })
    loading.value = false
    if (result.problem) {
      rows.value = []
      page.value = null
      errorText.value = problemMessage(result.problem)
      return
    }
    rows.value = (result.data?.items ?? []) as AdminClass[]
    page.value = result.data
  }

  const refresh = async (): Promise<void> => load(cursorOfLink(trail.value.current))

  const applyQuery = async (next: Partial<ClassesQuery>): Promise<void> => {
    query.value = { ...query.value, ...next }
    trail.value = trailReset()
    await load()
  }

  const goNext = async (): Promise<void> => {
    const cursor = nextCursorOf(page.value)
    if (!cursor || !page.value?.next) return
    trail.value = trailForward(trail.value, page.value.next)
    await load(cursor)
  }

  const goPrev = async (): Promise<void> => {
    const previous = trailBack(trail.value)
    trail.value = previous
    await load(cursorOfLink(previous.current))
  }

  const create = async (body: ClassCreateRequest) => {
    const result = await createClass(body)
    if (result.problem) return { error: problemMessage(result.problem) }
    await refresh()
    return { error: "" }
  }

  const rename = async (id: string, body: ClassPatchRequest) => {
    const result = await patchClass(id, body)
    if (result.problem) return { error: problemMessage(result.problem) }
    await refresh()
    return { error: "" }
  }

  /** 删除=归档；有成员时 409（提示先转班/合并） */
  const archive = async (id: string) => {
    const result = await archiveClass(id)
    if (result.problem) return { error: problemMessage(result.problem) }
    await refresh()
    return { error: "" }
  }

  const members = async (
    id: string,
    cursor?: string,
  ): Promise<{ page: ClassMembersPage | null; error: string }> => {
    const result = await listClassMembers(id, { limit: 50, ...(cursor ? { cursor } : {}) })
    if (result.problem) return { page: null, error: problemMessage(result.problem) }
    return { page: result.data, error: "" }
  }

  const merge = async (
    body: ClassMergeRequest,
  ): Promise<{ result: ClassMergeResponse | null; error: string }> => {
    const response = await mergeClasses(body)
    if (response.problem) return { result: null, error: problemMessage(response.problem) }
    await refresh()
    return { result: response.data, error: "" }
  }

  return {
    query,
    rows,
    page,
    loading,
    errorText,
    hasNext,
    hasPrev,
    depth,
    refresh,
    applyQuery,
    goNext,
    goPrev,
    create,
    rename,
    archive,
    members,
    merge,
  }
}
