/**
 * 系统配置状态（W5 ADM/OPS）：键列表 + 单键编辑（JSON 草稿）+ 保存。
 *
 * 安全口径（《部署与运维》 / ADR-009）：
 * - 列表接口**不回显 value**，页面也不能从列表行里读到敏感值 —— 只有点开某个 key
 *   走 GET /api/system-configs/{key} 才拿 value；
 * - 保存是 upsert（整值替换），成功后由调用方刷新列表（更新 updated_at/updated_by）；
 * - 422 / 400 归到字段错误（配置值下面的提示），403 归到整页提示。
 */
import { ref } from "vue"
import {
  getSystemConfig,
  listSystemConfigs,
  patchSystemConfig,
  type SystemConfig,
  type SystemConfigKey,
} from "./api"
import { parseConfigDraft, prettyConfigValue, validateSystemConfigValue } from "./configValue"
import { problemMessage } from "@/shared/api/problem"

export const useSystemConfigs = () => {
  const keys = ref<SystemConfigKey[]>([])
  const loading = ref(false)
  const errorText = ref("")
  const forbidden = ref(false)

  const editorOpen = ref(false)
  const editingKey = ref("")
  const detail = ref<SystemConfig | null>(null)
  const detailLoading = ref(false)
  const detailError = ref("")
  const draft = ref("")
  const fieldError = ref("")
  const saveError = ref("")
  const saving = ref(false)

  /** 通过校验、等待二次确认后提交的值（页面在 ConfirmDialog 里确认时才用它） */
  let pendingValue: Record<string, unknown> | null = null

  /** 配置键列表（一次性返回，不分页；403 → 无权限五态） */
  const load = async (): Promise<void> => {
    loading.value = true
    errorText.value = ""
    const result = await listSystemConfigs()
    loading.value = false
    if (result.problem) {
      keys.value = []
      if (result.problem.status === 403) forbidden.value = true
      errorText.value = problemMessage(result.problem)
      return
    }
    forbidden.value = false
    keys.value = result.data ?? []
  }

  /** 打开编辑抽屉：清空旧草稿 → GET 单键（含 value）→ 填进 JSON 编辑器 */
  const openEditor = async (key: string): Promise<void> => {
    editorOpen.value = true
    editingKey.value = key
    detail.value = null
    detailError.value = ""
    detailLoading.value = true
    fieldError.value = ""
    saveError.value = ""
    draft.value = ""
    pendingValue = null
    const result = await getSystemConfig(key)
    if (editingKey.value !== key) return
    detailLoading.value = false
    if (result.problem) {
      detailError.value = problemMessage(result.problem)
      return
    }
    detail.value = result.data
    draft.value = prettyConfigValue(result.data?.value ?? {})
  }

  const retryDetail = async (): Promise<void> => {
    if (editingKey.value) await openEditor(editingKey.value)
  }

  /** 关闭抽屉：清掉草稿与错误（敏感值不留在内存里） */
  const closeEditor = (): void => {
    editorOpen.value = false
    editingKey.value = ""
    detail.value = null
    detailError.value = ""
    draft.value = ""
    fieldError.value = ""
    saveError.value = ""
    pendingValue = null
  }

  const setDraft = (value: string): void => {
    draft.value = value
  }

  /**
   * 保存前校验：JSON 语法 → 必须对象 → 已知键形状。
   * 通过则把值暂存到 pendingValue 并返回 true；失败把原因写进 fieldError。
   */
  const prepareSave = (): boolean => {
    fieldError.value = ""
    saveError.value = ""
    const parsed = parseConfigDraft(draft.value)
    if (parsed.error || !parsed.value) {
      fieldError.value = parsed.error
      pendingValue = null
      return false
    }
    const shapeError = validateSystemConfigValue(editingKey.value, parsed.value)
    if (shapeError) {
      fieldError.value = shapeError
      pendingValue = null
      return false
    }
    pendingValue = parsed.value
    return true
  }

  /** 提交待保存值（页面二次确认后调用）；成功返回 true */
  const save = async (): Promise<boolean> => {
    if (!pendingValue || saving.value) return false
    const value = pendingValue
    saving.value = true
    const result = await patchSystemConfig(editingKey.value, value)
    saving.value = false
    if (result.problem) {
      const problem = result.problem
      const message = problemMessage(problem)
      if (problem.status === 422 || problem.status === 400) {
        fieldError.value = message
      } else {
        saveError.value = message
      }
      return false
    }
    pendingValue = null
    return true
  }

  return {
    keys,
    loading,
    errorText,
    forbidden,
    editorOpen,
    editingKey,
    detail,
    detailLoading,
    detailError,
    draft,
    fieldError,
    saveError,
    saving,
    load,
    openEditor,
    retryDetail,
    closeEditor,
    setDraft,
    prepareSave,
    save,
  }
}
