import { computed, ref, watch } from "vue"
import { useRouter } from "vue-router"
import { problemMessage, type Problem } from "@/shared/api/problem"
import { toast } from "@/shared/utils/toast"
import {
  createExportJob,
  createIdempotencyKey,
  type ExportDialogDefaults,
  type ExportFormat,
  type ExportJob,
  type ExportTargetType,
  type Platform,
} from "./api"
import type { ExportDialogContext } from "./exportDialogContext"
import { buildExportBody, validateExportValues, type ExportFormValues } from "./exportForm"
import { useExportTargets } from "./useExportTargets"

type ExportDialogProps = {
  open: boolean
  defaultTargetType?: ExportTargetType
  defaultTargetId?: string
  defaultTargetName?: string
  /** 打开时的预填选项（调用页从自己的筛选带入；只影响初值，不改契约字段） */
  defaultOptions?: ExportDialogDefaults
}

type ExportDialogEmit = {
  (event: "close"): void
  (event: "created", job: ExportJob): void
}

/**
 * 导出弹窗状态与提交编排。
 * - Idempotency-Key 生命周期：首次提交生成；4xx 失败重试复用；表单被修改或创建成功后清空。
 * - 错误映射：409（已有进行中 → 去「我的导出」）、429（限流）、422（字段级）、403（无权限）。
 */
export function useExportDialog(props: ExportDialogProps, emit: ExportDialogEmit) {
  const router = useRouter()
  const targets = useExportTargets(props)
  const {
    auth,
    canSelf,
    canGroup,
    targetOptions,
    disabledTargets,
    classesLoading,
    classesError,
    teamsLoading,
    teamsError,
    tasksLoading,
    tasksError,
    classOptions,
    teamOptions,
    taskOptions,
    loadClasses,
    loadTeams,
    loadTasks,
  } = targets

  const targetType = ref<ExportTargetType>("USER")
  const targetId = ref("")
  const format = ref<ExportFormat>("CSV")
  const onlyAc = ref(false)
  const fromAt = ref("")
  const toAt = ref("")
  const platforms = ref<Platform[]>([])

  const submitting = ref(false)
  const formError = ref("")
  const targetError = ref("")
  const optionsError = ref("")
  const showExportsLink = ref(false)
  const idempotencyKey = ref<string | null>(null)

  const selfName = computed(() => auth.user?.name || auth.user?.username || "本人")
  const canSubmit = computed(() => !submitting.value && targetOptions.value.some((o) => o.enabled))

  const isTargetEnabled = (value: ExportTargetType): boolean =>
    targetOptions.value.some((option) => option.value === value && option.enabled)

  const firstEnabledTarget = (): ExportTargetType =>
    targetOptions.value.find((option) => option.enabled)?.value ?? "USER"

  const resetForm = (): void => {
    const preferred =
      props.defaultTargetType && isTargetEnabled(props.defaultTargetType)
        ? props.defaultTargetType
        : firstEnabledTarget()
    targetType.value = preferred
    targetId.value =
      preferred === "CLASS" || preferred === "TEAM" || preferred === "TASK"
        ? (props.defaultTargetId ?? "")
        : ""
    format.value = "CSV"
    onlyAc.value = props.defaultOptions?.onlyAc === true
    fromAt.value = ""
    toAt.value = ""
    platforms.value = [...(props.defaultOptions?.platforms ?? [])]
    formError.value = ""
    targetError.value = ""
    optionsError.value = ""
    showExportsLink.value = false
    idempotencyKey.value = null
    if (preferred === "CLASS" && canGroup.value) void loadClasses()
    if (preferred === "TEAM" && canGroup.value) void loadTeams()
    if (preferred === "TASK" && canGroup.value) void loadTasks()
  }

  const onTargetTypeChange = (): void => {
    targetError.value = ""
    optionsError.value = ""
    formError.value = ""
    showExportsLink.value = false
    if (targetType.value === "CLASS" && !targets.classOptions.value.length && !classesError.value) {
      void loadClasses()
    }
    if (targetType.value === "TEAM" && !teamOptions.value.length && !teamsError.value) {
      void loadTeams()
    }
    if (targetType.value === "TASK" && !taskOptions.value.length && !tasksError.value) {
      void loadTasks()
    }
  }

  watch(
    () => props.open,
    (open) => {
      if (open) resetForm()
    },
    { immediate: true },
  )

  // 表单被修改：失败的幂等键不再代表同一次请求；清空后下次提交生成新键。
  watch([targetType, targetId, format, onlyAc, fromAt, toAt, platforms], () => {
    if (!submitting.value) idempotencyKey.value = null
    targetError.value = ""
    optionsError.value = ""
  })

  const formValues = (): ExportFormValues => ({
    targetType: targetType.value,
    targetId: targetId.value,
    format: format.value,
    onlyAc: onlyAc.value,
    fromAt: fromAt.value,
    toAt: toAt.value,
    platforms: platforms.value,
  })

  const validate = (): boolean => {
    const errors = validateExportValues(formValues(), {
      hasEnabledTarget: targetOptions.value.some((option) => option.enabled),
      canSelf: canSelf.value,
    })
    if (!errors) return true
    if (errors.formError) formError.value = errors.formError
    if (errors.targetError) targetError.value = errors.targetError
    if (errors.optionsError) optionsError.value = errors.optionsError
    return false
  }

  const mapProblem = (problem: Problem, retryAfter: number): void => {
    if (problem.status === 409) {
      if (problem.code === "IDEMPOTENCY_IN_PROGRESS") {
        formError.value = "上一次提交仍在处理，请稍候再重试。"
        return
      }
      formError.value = "已有进行中的导出任务，请到「我的导出」查看进度。"
      showExportsLink.value = true
      return
    }
    if (problem.status === 429) {
      formError.value =
        "本小时导出次数已达上限，请稍后再试。" +
        (retryAfter > 0 ? "（约 " + retryAfter + " 秒后）" : "")
      return
    }
    if (problem.status === 403) {
      formError.value = "没有权限导出该目标，请更换目标或联系管理员。"
      return
    }
    if (problem.status === 422) {
      if (problem.code === "IDEMPOTENCY_KEY_REUSED") {
        idempotencyKey.value = null
        formError.value = "提交内容已变更，请重新提交。"
        return
      }
      const detail = problemMessage(problem)
      if (/(范围|行|人数|平台|时间)/.test(detail)) optionsError.value = detail
      else targetError.value = detail
      return
    }
    formError.value = problemMessage(problem)
  }

  const submit = async (): Promise<void> => {
    if (submitting.value) return
    formError.value = ""
    targetError.value = ""
    optionsError.value = ""
    showExportsLink.value = false
    if (!validate()) return

    submitting.value = true
    if (!idempotencyKey.value) idempotencyKey.value = createIdempotencyKey()
    const key = idempotencyKey.value
    const result = await createExportJob(buildExportBody(formValues()), key)
    submitting.value = false

    if (result.problem) {
      mapProblem(result.problem, result.retryAfter)
      return
    }
    if (!result.data) {
      formError.value = "导出任务创建失败，请稍后重试。"
      return
    }

    idempotencyKey.value = null
    toast.success("导出任务已创建，正在生成，可到「我的导出」查看进度。")
    emit("created", result.data)
    emit("close")
    const currentPath = router.currentRoute.value?.path
    if (currentPath !== "/me/exports") void router.push("/me/exports")
  }

  const close = (): void => emit("close")

  const goExports = (): void => {
    emit("close")
    if (router.currentRoute.value?.path !== "/me/exports") void router.push("/me/exports")
  }

  const context: ExportDialogContext & {
    submitting: typeof submitting
    formError: typeof formError
    showExportsLink: typeof showExportsLink
    canSubmit: typeof canSubmit
    submit: typeof submit
    close: typeof close
    goExports: typeof goExports
  } = {
    targetOptions,
    disabledTargets,
    targetType,
    targetId,
    targetError,
    selfName,
    classesLoading,
    classesError,
    classOptions,
    teamsLoading,
    teamsError,
    teamOptions,
    tasksLoading,
    tasksError,
    taskOptions,
    format,
    onlyAc,
    fromAt,
    toAt,
    platforms,
    optionsError,
    onTargetTypeChange,
    loadClasses,
    loadTeams,
    loadTasks,
    submitting,
    formError,
    showExportsLink,
    canSubmit,
    submit,
    close,
    goExports,
  }
  return context
}
