import { reactive, ref } from "vue"
import type { RosterImport, RosterQuery } from "./api"
import { useRosterImports } from "./useRosterImports"
import { toast } from "@/shared/utils/toast"

/** 「导入名单」页签：上传/导入结果与导入日志分页。 */
export function useUsersRosterImports(initialStatus?: RosterQuery["status"]) {
  const {
    query,
    rows,
    loading,
    errorText,
    forbidden,
    hasNext,
    hasPrev,
    depth,
    refresh,
    applyQuery,
    goNext,
    goPrev,
  } = useRosterImports(initialStatus ? { status: initialStatus } : undefined)

  const lastImport = ref<RosterImport | null>(null)

  const importMessage = (item: RosterImport): string => {
    if (item.inserted_rows === 0 && item.updated_rows === 0) {
      return "名单没有变化（未变 " + item.unchanged_rows + " 行）"
    }
    return (
      "导入完成：总 " +
      item.total_rows +
      " 行，新增 " +
      item.inserted_rows +
      "，更新 " +
      item.updated_rows +
      "，未变 " +
      item.unchanged_rows
    )
  }

  const onImported = (item: RosterImport): void => {
    lastImport.value = item
    toast.success(importMessage(item))
    // 回到第 1 页看最新日志；保留当前 kind/status 过滤
    void applyQuery({})
  }

  const onFailed = (): void => {
    // 解析失败时后端已写一条 FAILED 日志。回到第 1 页，并解开「只看成功」的筛选，
    // 否则刚失败的那条可能被旧筛选或游标挡在视野外。
    const next: Partial<RosterQuery> =
      query.value.status === "SUCCEEDED" ? { status: undefined } : {}
    void applyQuery(next)
  }

  const onImportCancelled = (): void => {
    // 取消只是断开前端请求：服务端可能已经提交，刷新日志让管理员看到到底有没有落地
    void applyQuery({})
  }

  const onTemplateDownloaded = (): void => {
    toast.success("模板已开始下载")
  }

  const markForbidden = (): void => {
    forbidden.value = true
  }

  const dismissImport = (): void => {
    lastImport.value = null
  }

  let load: Promise<void> | null = null
  const ensure = async (): Promise<void> => {
    if (!load) load = refresh()
    await load
  }

  return reactive({
    query,
    rows,
    loading,
    errorText,
    forbidden,
    hasNext,
    hasPrev,
    depth,
    refresh,
    applyQuery,
    goNext,
    goPrev,
    lastImport,
    markForbidden,
    dismissImport,
    onImported,
    onFailed,
    onImportCancelled,
    onTemplateDownloaded,
    ensure,
  })
}

export type UsersRosterImportsContext = ReturnType<typeof useUsersRosterImports>
