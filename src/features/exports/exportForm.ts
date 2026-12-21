import { PLATFORM_ORDER_UPPER } from "@/shared/utils/platform"
import type {
  ExportFormat,
  ExportJobCreateRequest,
  ExportJobOptions,
  ExportTargetType,
  Platform,
} from "./api"

export interface ExportFormValues {
  targetType: ExportTargetType
  targetId: string
  format: ExportFormat
  onlyAc: boolean
  fromAt: string
  toAt: string
  platforms: Platform[]
}

export const toRfc3339 = (value: string): string | null => {
  if (!value) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

export const buildExportBody = (values: ExportFormValues): ExportJobCreateRequest => {
  const options: ExportJobOptions = { only_ac: values.onlyAc }
  const from = toRfc3339(values.fromAt)
  const to = toRfc3339(values.toAt)
  if (from) options.from_at = from
  if (to) options.to_at = to
  if (values.platforms.length > 0 && values.platforms.length < PLATFORM_ORDER_UPPER.length) {
    options.platforms = [...values.platforms]
  }
  return {
    target_type: values.targetType,
    ...(values.targetType === "USER" ? {} : { target_id: values.targetId.trim() }),
    format: values.format,
    options,
  }
}

export interface ExportValidationErrors {
  formError?: string
  targetError?: string
  optionsError?: string
}

export const validateExportValues = (
  values: ExportFormValues,
  flags: { hasEnabledTarget: boolean; canSelf: boolean },
): ExportValidationErrors | null => {
  if (!flags.hasEnabledTarget) {
    return { formError: "当前账号没有可用的导出目标。" }
  }
  if (values.targetType === "USER" && !flags.canSelf) {
    return { targetError: "教师无 OJ 做题数据，不能导出本人记录。" }
  }
  if (values.targetType === "CLASS" && !values.targetId.trim()) {
    return { targetError: "请选择要导出的班级。" }
  }
  if (values.targetType === "TEAM" && !values.targetId.trim()) {
    return { targetError: "请选择要导出的团队。" }
  }
  if (values.targetType === "TASK" && !values.targetId.trim()) {
    return { targetError: "请选择要导出的任务。" }
  }
  const from = values.fromAt ? new Date(values.fromAt) : null
  const to = values.toAt ? new Date(values.toAt) : null
  if (from && Number.isNaN(from.getTime())) {
    return { optionsError: "开始时间格式不正确。" }
  }
  if (to && Number.isNaN(to.getTime())) {
    return { optionsError: "结束时间格式不正确。" }
  }
  if (from && to && from.getTime() >= to.getTime()) {
    return { optionsError: "结束时间必须晚于开始时间。" }
  }
  return null
}
