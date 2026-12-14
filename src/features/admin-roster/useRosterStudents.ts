/**
 * 名单学生状态：班型 / 班级 / 关键字过滤 + 学号 keyset 游标 + 五态（含 403 无权限）。
 *
 * 游标不解析：next/prev 链接原样进 trail，取 cursor= 时复用 shared/utils/cursor.ts。
 * 班级下拉选项一次取全量 ACTIVE 班（后端不分页），筛选与编辑弹窗共用。
 */
import { computed, ref } from "vue"
import {
  listRosterClasses,
  listRosterStudents,
  type RosterClassOption,
  type RosterStudent,
  type RosterStudentsPage,
  type RosterStudentsQuery,
} from "./api"
import {
  cursorFromLink,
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
import { problemMessage, type Problem } from "@/shared/api/problem"

/** 403 PERMISSION_DENIED 才是无权限；CSRF_FAILED 也是 403，但要提示刷新而不是整页拒绝 */
const isPermissionDenied = (problem: Problem): boolean =>
  problem.status === 403 && problem.code !== "CSRF_FAILED"

export const useRosterStudents = (initial?: Partial<RosterStudentsQuery>) => {
  const query = ref<RosterStudentsQuery>({ limit: 20, ...initial })
  const rows = ref<RosterStudent[]>([])
  const page = ref<RosterStudentsPage | null>(null)
  const trail = ref<CursorTrail>(trailReset())
  const loading = ref(false)
  const errorText = ref("")
  const forbidden = ref(false)

  const classes = ref<RosterClassOption[]>([])
  const classesLoading = ref(false)
  const classesError = ref("")

  const hasNext = computed(() => hasNextPage(page.value))
  const hasPrev = computed(() => trailHasPrev(trail.value) || hasPrevPage(page.value))
  const depth = computed(() => trailDepth(trail.value))

  const load = async (cursor?: string): Promise<void> => {
    loading.value = true
    errorText.value = ""
    forbidden.value = false
    const result = await listRosterStudents({ ...query.value, ...(cursor ? { cursor } : {}) })
    loading.value = false
    if (result.problem) {
      rows.value = []
      page.value = null
      if (isPermissionDenied(result.problem)) {
        forbidden.value = true
        return
      }
      errorText.value = problemMessage(result.problem)
      return
    }
    rows.value = result.data?.items ?? []
    page.value = result.data ?? null
  }

  const refresh = async (): Promise<void> => {
    await load(cursorFromLink(trail.value.current))
  }

  /** 换筛选：重置到第 1 页 */
  const applyQuery = async (next: Partial<RosterStudentsQuery>): Promise<void> => {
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
    await load(cursorFromLink(previous.current))
  }

  /** 班级下拉选项：只加载一次；失败不阻塞名单表格（筛选里给提示） */
  const loadClasses = async (): Promise<void> => {
    if (classesLoading.value || classes.value.length > 0) return
    classesLoading.value = true
    classesError.value = ""
    const result = await listRosterClasses()
    classesLoading.value = false
    if (result.problem) {
      classesError.value = problemMessage(result.problem)
      return
    }
    classes.value = result.data ?? []
  }

  return {
    query,
    rows,
    page,
    loading,
    errorText,
    forbidden,
    classes,
    classesLoading,
    classesError,
    hasNext,
    hasPrev,
    depth,
    refresh,
    applyQuery,
    goNext,
    goPrev,
    loadClasses,
  }
}
