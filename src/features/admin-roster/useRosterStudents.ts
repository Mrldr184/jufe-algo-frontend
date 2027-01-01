/**
 * 名单学生状态：班型 / 班级 / 关键字过滤 + 学号 keyset 游标 + 五态（含 403 无权限）。
 *
 * 游标不解析：next/prev 链接原样进 trail，取 cursor= 时复用 shared/utils/cursor.ts。
 * 班级下拉选项沿 next 收集全量 ACTIVE 班，筛选与编辑弹窗共用；未取完时明确报错。
 */
import { computed, ref } from "vue"
import {
  listRosterClasses,
  listRosterStudents,
  type RosterClassOption,
  type RosterStudentsQuery,
} from "./api"
import { useCursorList } from "@/shared/composables/useCursorList"
import { useRequest } from "@/shared/composables/useRequest"
import { problemMessage, type Problem } from "@/shared/api/problem"

/** 403 PERMISSION_DENIED 才是无权限；CSRF_FAILED 也是 403，但要提示刷新而不是整页拒绝 */
const isPermissionDenied = (problem: Problem): boolean =>
  problem.status === 403 && problem.code !== "CSRF_FAILED"

export const useRosterStudents = (initial?: Partial<RosterStudentsQuery>) => {
  const query = ref<RosterStudentsQuery>({ limit: 20, ...initial })

  const classesReq = useRequest<RosterClassOption[]>({
    errorTextOf: problemMessage,
  })
  const {
    data: classesData,
    loading: classesLoading,
    errorText: classesError,
    run: runClasses,
  } = classesReq
  const classes = computed(() => classesData.value ?? [])

  const list = useCursorList({
    fetchPage: (cursor) => listRosterStudents({ ...query.value, ...(cursor ? { cursor } : {}) }),
    forbiddenOf: isPermissionDenied,
    silentForbidden: isPermissionDenied,
  })

  /** 换筛选：重置到第 1 页 */
  const applyQuery = async (next: Partial<RosterStudentsQuery>): Promise<void> => {
    query.value = { ...query.value, ...next }
    await list.reload()
  }

  /** 班级下拉选项：只加载一次；失败不阻塞名单表格（筛选里给提示） */
  const loadClasses = async (): Promise<void> => {
    if (classesLoading.value || classes.value.length > 0) return
    await runClasses(() => listRosterClasses())
  }

  return {
    query,
    classes,
    classesLoading,
    classesError,
    ...list,
    applyQuery,
    loadClasses,
  }
}
