<template>
  <AppModal
    :open="open"
    title="新建导出"
    subtitle="导出历史做题记录；班级 / 团队 / 任务会打包为 ZIP"
    :width="560"
    @close="close"
  >
    <form class="form" @submit.prevent="submit">
      <div v-if="formError" class="form-err" role="alert" data-testid="form-error">
        <span class="form-err-text">{{ formError }}</span>
        <AppButton
          v-if="showExportsLink"
          size="sm"
          variant="ghost"
          data-testid="go-exports"
          @click="goExports"
        >
          去我的导出
        </AppButton>
      </div>

      <section class="section">
        <p class="sec-title">导出目标</p>

        <label class="fld">
          <span>目标类型</span>
          <select
            v-model="targetType"
            class="inp"
            data-testid="export-target-type"
            @change="onTargetTypeChange"
          >
            <option
              v-for="option in targetOptions"
              :key="option.value"
              :value="option.value"
              :disabled="!option.enabled"
            >
              {{ option.label }}{{ option.enabled ? "" : "（不可用）" }}
            </option>
          </select>
        </label>

        <p
          v-for="option in disabledTargets"
          :key="'hint-' + option.value"
          class="hint"
          data-testid="target-disabled-hint"
        >
          {{ option.label }}：{{ option.hint }}
        </p>

        <p v-if="targetError" class="field-err" data-testid="target-error">{{ targetError }}</p>

        <p v-if="targetType === 'USER'" class="hint">
          将导出当前登录账号（{{ selfName }}）的全部历史做题记录。
        </p>

        <template v-else-if="targetType === 'CLASS'">
          <label class="fld">
            <span>选择班级</span>
            <select
              v-model="targetId"
              class="inp"
              data-testid="export-class"
              :disabled="classesLoading"
            >
              <option value="">{{ classesLoading ? "班级加载中…" : "请选择班级" }}</option>
              <option v-for="option in classOptions" :key="option.id" :value="option.id">
                {{ option.label }}
              </option>
            </select>
          </label>
          <p v-if="classesError" class="field-err" data-testid="class-error">
            {{ classesError }}
            <AppButton size="sm" data-testid="class-retry" @click="loadClasses">重试</AppButton>
          </p>
        </template>

        <template v-else-if="targetType === 'TEAM'">
          <label class="fld">
            <span>选择团队</span>
            <select
              v-model="targetId"
              class="inp"
              data-testid="export-team"
              :disabled="teamsLoading"
            >
              <option value="">{{ teamsLoading ? "团队加载中…" : "请选择团队" }}</option>
              <option v-for="option in teamOptions" :key="option.id" :value="option.id">
                {{ option.label }}
              </option>
            </select>
          </label>
          <p v-if="teamsError" class="field-err" data-testid="team-error">
            {{ teamsError }}
            <AppButton size="sm" data-testid="team-retry" @click="loadTeams">重试</AppButton>
          </p>
        </template>

        <template v-else-if="targetType === 'TASK'">
          <label class="fld">
            <span>选择作业/任务</span>
            <select
              v-model="targetId"
              class="inp"
              data-testid="export-task"
              :disabled="tasksLoading"
            >
              <option value="">{{ tasksLoading ? "作业/任务加载中…" : "请选择作业/任务" }}</option>
              <option v-for="option in taskOptions" :key="option.id" :value="option.id">
                {{ option.label }}
              </option>
            </select>
          </label>
          <p v-if="tasksError" class="field-err" data-testid="task-error">
            {{ tasksError }}
            <AppButton size="sm" data-testid="task-retry" @click="loadTasks">重试</AppButton>
          </p>
        </template>

        <p v-else class="hint">该目标暂未开放，敬请期待。</p>
      </section>

      <section class="section">
        <p class="sec-title">文件格式</p>
        <div class="seg-tabs" role="group" aria-label="导出文件格式">
          <button
            type="button"
            class="t"
            :class="{ on: format === 'CSV' }"
            data-testid="format-csv"
            @click="format = 'CSV'"
          >
            CSV
          </button>
          <button
            type="button"
            class="t"
            :class="{ on: format === 'TXT' }"
            data-testid="format-txt"
            @click="format = 'TXT'"
          >
            TXT（Tab 分隔）
          </button>
        </div>
        <p class="hint">两种格式都能用 Excel 直接打开；没有记录的学生也会生成只有表头的文件。</p>
      </section>

      <section class="section">
        <p class="sec-title">过滤选项</p>

        <label class="check">
          <input v-model="onlyAc" type="checkbox" data-testid="only-ac" />
          <span>仅导出 AC（通过）记录</span>
        </label>

        <div class="range">
          <label class="fld">
            <span>开始时间（可空）</span>
            <input v-model="fromAt" class="inp" type="datetime-local" data-testid="from-at" />
          </label>
          <label class="fld">
            <span>结束时间（可空）</span>
            <input v-model="toAt" class="inp" type="datetime-local" data-testid="to-at" />
          </label>
        </div>
        <p class="hint">按本机时区选择，提交时转为绝对时间；留空表示不限。</p>

        <p class="sec-sub">平台</p>
        <div class="platforms">
          <label v-for="platform in PLATFORM_ORDER_UPPER" :key="platform" class="check">
            <input v-model="platforms" type="checkbox" :value="platform" />
            <span>{{ platformLabelOf(platform) }}</span>
          </label>
        </div>
        <p class="hint">不勾选 = 全部平台；勾选后只导出所选平台的记录。</p>

        <p v-if="optionsError" class="field-err" data-testid="options-error">{{ optionsError }}</p>
      </section>

      <p class="hint foot-hint">
        同一时间只能有 1 个进行中的导出任务；文件生成后保留 24 小时，过期需重新导出。
      </p>
    </form>

    <template #footer>
      <AppButton size="sm" :disabled="submitting" @click="close">取消</AppButton>
      <AppButton
        size="sm"
        variant="primary"
        :disabled="!canSubmit"
        data-testid="export-submit"
        @click="submit"
      >
        {{ submitting ? "提交中…" : "开始导出" }}
      </AppButton>
    </template>
  </AppModal>
</template>

<script setup lang="ts">
/**
 * 导出弹窗（W5-11 / EXP）。
 *
 * - 目标：USER=本人（教师禁用）；CLASS/TEAM/TASK=staff 下拉选择（2026-12-09 后端已启用 TEAM/TASK）。
 * - Idempotency-Key 生命周期：首次提交生成；4xx 失败重试复用；表单被修改或创建成功后清空。
 * - 错误映射：409（已有进行中 → 去「我的导出」）、429（限流）、422（字段级）、403（无权限）。
 */
import { computed, ref, watch } from "vue"
import { useRouter } from "vue-router"
import AppButton from "@/shared/ui/AppButton.vue"
import AppModal from "@/shared/ui/AppModal.vue"
import { problemMessage, type Problem } from "@/shared/api/problem"
import { useAuthStore } from "@/shared/stores/auth"
import { classTypeText } from "@/shared/utils/adminLabels"
import { PLATFORM_ORDER_UPPER, platformLabelOf } from "@/shared/utils/platform"
import { toast } from "@/shared/utils/toast"
import {
  createExportJob,
  createIdempotencyKey,
  listExportClasses,
  listExportTasks,
  listExportTeams,
  type ExportClass,
  type ExportDialogDefaults,
  type ExportFormat,
  type ExportJob,
  type ExportJobCreateRequest,
  type ExportJobOptions,
  type ExportTargetType,
  type ExportTask,
  type ExportTeam,
  type Platform,
} from "./api"

const props = defineProps<{
  open: boolean
  defaultTargetType?: ExportTargetType
  defaultTargetId?: string
  defaultTargetName?: string
  /** 打开时的预填选项（调用页从自己的筛选带入；只影响初值，不改契约字段） */
  defaultOptions?: ExportDialogDefaults
}>()

const emit = defineEmits<{ close: []; created: [job: ExportJob] }>()

interface TargetOption {
  value: ExportTargetType
  label: string
  enabled: boolean
  hint: string
}

const router = useRouter()
const auth = useAuthStore()

const canSelf = computed(() => auth.isStudent || auth.isAssistant || auth.isAdmin)
const canGroup = computed(() => auth.isStaff)

const targetOptions = computed<TargetOption[]>(() => [
  {
    value: "USER",
    label: "我的记录",
    enabled: canSelf.value,
    hint: auth.isTeacher ? "教师无 OJ 做题数据" : "仅能导出本人记录",
  },
  {
    value: "CLASS",
    label: "班级",
    enabled: canGroup.value,
    hint: "仅助教 / 管理员 / 教师可导出班级",
  },
  {
    value: "TEAM",
    label: "团队",
    enabled: canGroup.value,
    hint: "仅助教 / 管理员 / 教师可导出团队",
  },
  {
    value: "TASK",
    label: "作业/任务",
    enabled: canGroup.value,
    hint: "仅助教 / 管理员 / 教师可导出任务",
  },
])

const disabledTargets = computed(() => targetOptions.value.filter((option) => !option.enabled))

const targetType = ref<ExportTargetType>("USER")
const targetId = ref("")
const format = ref<ExportFormat>("CSV")
const onlyAc = ref(false)
const fromAt = ref("")
const toAt = ref("")
const platforms = ref<Platform[]>([])

const classes = ref<ExportClass[]>([])
const classesLoading = ref(false)
const classesError = ref("")

const teams = ref<ExportTeam[]>([])
const teamsLoading = ref(false)
const teamsError = ref("")

const tasks = ref<ExportTask[]>([])
const tasksLoading = ref(false)
const tasksError = ref("")

const submitting = ref(false)
const formError = ref("")
const targetError = ref("")
const optionsError = ref("")
const showExportsLink = ref(false)
const idempotencyKey = ref<string | null>(null)

const selfName = computed(() => auth.user?.name || auth.user?.username || "本人")
const canSubmit = computed(() => !submitting.value && targetOptions.value.some((o) => o.enabled))

interface ClassOption {
  id: string
  label: string
}

const classOptions = computed<ClassOption[]>(() => {
  const list: ClassOption[] = classes.value.map((item) => ({
    id: item.id,
    label: item.name + "（" + classTypeText(item.type) + "）",
  }))
  const fallbackId = props.defaultTargetId ?? ""
  if (fallbackId && !list.some((option) => option.id === fallbackId)) {
    list.unshift({
      id: fallbackId,
      label: (props.defaultTargetName || "当前班级") + "（当前班级）",
    })
  }
  return list
})

interface NamedOption {
  id: string
  label: string
}

const teamOptions = computed<NamedOption[]>(() =>
  teams.value.map((item) => ({ id: item.id, label: item.name })),
)
const taskOptions = computed<NamedOption[]>(() =>
  tasks.value.map((item) => ({
    id: item.id,
    label: item.title + "（" + (item.status === "ARCHIVED" ? "已归档" : "进行中") + "）",
  })),
)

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

const loadClasses = async (): Promise<void> => {
  if (classesLoading.value) return
  classesLoading.value = true
  classesError.value = ""
  const result = await listExportClasses(50)
  classesLoading.value = false
  if (result.problem) {
    classes.value = []
    classesError.value = problemMessage(result.problem)
    return
  }
  classes.value = result.data ?? []
}

const loadTeams = async (): Promise<void> => {
  if (teamsLoading.value) return
  teamsLoading.value = true
  teamsError.value = ""
  const result = await listExportTeams(50)
  teamsLoading.value = false
  if (result.problem) {
    teams.value = []
    teamsError.value = problemMessage(result.problem)
    return
  }
  teams.value = result.data ?? []
}

const loadTasks = async (): Promise<void> => {
  if (tasksLoading.value) return
  tasksLoading.value = true
  tasksError.value = ""
  const result = await listExportTasks(50)
  tasksLoading.value = false
  if (result.problem) {
    tasks.value = []
    tasksError.value = problemMessage(result.problem)
    return
  }
  tasks.value = result.data ?? []
}

const onTargetTypeChange = (): void => {
  targetError.value = ""
  optionsError.value = ""
  formError.value = ""
  showExportsLink.value = false
  if (targetType.value === "CLASS" && !classes.value.length && !classesError.value) {
    void loadClasses()
  }
  if (targetType.value === "TEAM" && !teams.value.length && !teamsError.value) {
    void loadTeams()
  }
  if (targetType.value === "TASK" && !tasks.value.length && !tasksError.value) {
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

const toRfc3339 = (value: string): string | null => {
  if (!value) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

const buildBody = (): ExportJobCreateRequest => {
  const options: ExportJobOptions = { only_ac: onlyAc.value }
  const from = toRfc3339(fromAt.value)
  const to = toRfc3339(toAt.value)
  if (from) options.from_at = from
  if (to) options.to_at = to
  if (platforms.value.length > 0 && platforms.value.length < PLATFORM_ORDER_UPPER.length) {
    options.platforms = [...platforms.value]
  }
  return {
    target_type: targetType.value,
    ...(targetType.value === "USER" ? {} : { target_id: targetId.value.trim() }),
    format: format.value,
    options,
  }
}

const validate = (): boolean => {
  if (!targetOptions.value.some((option) => option.enabled)) {
    formError.value = "当前账号没有可用的导出目标。"
    return false
  }
  if (targetType.value === "USER" && !canSelf.value) {
    targetError.value = "教师无 OJ 做题数据，不能导出本人记录。"
    return false
  }
  if (targetType.value === "CLASS" && !targetId.value.trim()) {
    targetError.value = "请选择要导出的班级。"
    return false
  }
  if (targetType.value === "TEAM" && !targetId.value.trim()) {
    targetError.value = "请选择要导出的团队。"
    return false
  }
  if (targetType.value === "TASK" && !targetId.value.trim()) {
    targetError.value = "请选择要导出的任务。"
    return false
  }
  const from = fromAt.value ? new Date(fromAt.value) : null
  const to = toAt.value ? new Date(toAt.value) : null
  if (from && Number.isNaN(from.getTime())) {
    optionsError.value = "开始时间格式不正确。"
    return false
  }
  if (to && Number.isNaN(to.getTime())) {
    optionsError.value = "结束时间格式不正确。"
    return false
  }
  if (from && to && from.getTime() >= to.getTime()) {
    optionsError.value = "结束时间必须晚于开始时间。"
    return false
  }
  return true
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
  const result = await createExportJob(buildBody(), key)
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
</script>

<style scoped>
.form {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.form-err {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  padding: 8px 12px;
  border: 1px solid var(--bad);
  border-radius: var(--r-ctl);
  background: var(--bad-soft);
  color: var(--bad);
  font-size: 12px;
  font-weight: var(--fw-medium);
}

.form-err-text {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}

.section {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-top: 12px;
  border-top: 1px solid var(--line-soft);
}

.section:first-of-type {
  padding-top: 0;
  border-top: 0;
}

.sec-title {
  margin: 0;
  font-size: 13px;
  font-weight: var(--fw-medium);
  color: var(--ink);
}

.sec-sub {
  margin: 4px 0 0;
  font-size: 12px;
  font-weight: var(--fw-medium);
  color: var(--ink-2);
}

.fld {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 12px;
  color: var(--ink-2);
  min-width: 0;
}

.inp {
  height: 34px;
  padding: 0 10px;
  border: 1px solid var(--line);
  border-radius: var(--r-ctl);
  background: var(--card);
  color: var(--ink);
  font-family: var(--font);
  font-size: 13px;
  min-width: 0;
}

.inp:focus-visible {
  outline: none;
  box-shadow: var(--focus-ring);
}

.range {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.check {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: var(--ink-2);
  cursor: pointer;
}

.platforms {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 16px;
}

.hint {
  margin: 0;
  font-size: 12px;
  color: var(--ink-3);
  overflow-wrap: anywhere;
}

.field-err {
  margin: 0;
  font-size: 12px;
  color: var(--bad);
  overflow-wrap: anywhere;
}

.foot-hint {
  padding-top: 4px;
}

@media (max-width: 640px) {
  .range {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
