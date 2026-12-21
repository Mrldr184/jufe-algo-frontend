import { inject, type ComputedRef, type InjectionKey, type Ref } from "vue"
import type { ExportFormat, ExportTargetType, Platform } from "./api"
import type { NamedOption, TargetOption } from "./useExportTargets"

/** 导出弹窗表单上下文：子区块只负责渲染与双向绑定，提交/权限仍由弹窗编排。 */
export interface ExportDialogContext {
  targetOptions: ComputedRef<TargetOption[]>
  disabledTargets: ComputedRef<TargetOption[]>
  targetType: Ref<ExportTargetType>
  targetId: Ref<string>
  targetError: Ref<string>
  selfName: ComputedRef<string>
  classesLoading: Ref<boolean>
  classesError: Ref<string>
  classOptions: ComputedRef<NamedOption[]>
  teamsLoading: Ref<boolean>
  teamsError: Ref<string>
  teamOptions: ComputedRef<NamedOption[]>
  tasksLoading: Ref<boolean>
  tasksError: Ref<string>
  taskOptions: ComputedRef<NamedOption[]>
  format: Ref<ExportFormat>
  onlyAc: Ref<boolean>
  fromAt: Ref<string>
  toAt: Ref<string>
  platforms: Ref<Platform[]>
  optionsError: Ref<string>
  onTargetTypeChange: () => void
  loadClasses: () => Promise<void>
  loadTeams: () => Promise<void>
  loadTasks: () => Promise<void>
}

export const exportDialogKey: InjectionKey<ExportDialogContext> = Symbol("exportDialog")

export const useExportDialogContext = (): ExportDialogContext => {
  const context = inject(exportDialogKey)
  if (!context) throw new Error("ExportDialog sections must be used inside ExportDialog")
  return context
}
