/**
 * 名单导入日志状态：kind/status 过滤 + 游标分页 + 五态（含 403 无权限）。
 *
 * 游标不解析：next/prev 链接原样进 trail，取 cursor= 时复用 shared/utils/cursor.ts。
 */
import { ref } from "vue"
import { listRosterImports, type RosterQuery } from "./api"
import { useCursorList } from "@/shared/composables/useCursorList"
import type { Problem } from "@/shared/api/problem"

/** 403 PERMISSION_DENIED 才是无权限；CSRF_FAILED 也是 403，但要提示刷新而不是整页拒绝 */
const isPermissionDenied = (problem: Problem): boolean =>
  problem.status === 403 && problem.code !== "CSRF_FAILED"

export const useRosterImports = (initial?: Partial<RosterQuery>) => {
  const query = ref<RosterQuery>({ limit: 20, ...initial })

  const list = useCursorList({
    fetchPage: (cursor) => listRosterImports({ ...query.value, ...(cursor ? { cursor } : {}) }),
    forbiddenOf: isPermissionDenied,
    silentForbidden: isPermissionDenied,
  })

  /** 换筛选：重置到第 1 页（上传成功后也用它回到最新一条日志） */
  const applyQuery = async (next: Partial<RosterQuery>): Promise<void> => {
    query.value = { ...query.value, ...next }
    await list.reload()
  }

  return {
    query,
    ...list,
    applyQuery,
  }
}
