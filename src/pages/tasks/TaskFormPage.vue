<template>
  <section class="page page-mid">
    <NoPermission
      v-if="forbidden"
      title="没有修改权限"
      description="只有任务创建者或管理员可以修改任务（修改 = 旧任务归档 + 新建）。"
    >
      <AppButton size="sm" @click="goBack">返回作业/任务详情</AppButton>
    </NoPermission>

    <EmptyState
      v-else-if="notEditable"
      title="任务已归档，不能修改"
      description="归档任务只读；如需调整，请新建任务。"
    >
      <AppButton size="sm" @click="goBack">查看归档作业/任务</AppButton>
    </EmptyState>

    <LoadingState v-else-if="loadingTask" title="任务表单" subtitle="" :height="150" />

    <ErrorState
      v-else-if="loadError && isEdit"
      title="任务加载失败"
      :message="loadError"
      @retry="loadTask"
    />

    <template v-else>
      <PageHeader :crumbs="crumbs" />

      <p v-if="saveError" class="note-bad" data-testid="task-form-error">{{ saveError }}</p>

      <div class="card">
        <div class="card-h"><div class="card-t">基本信息</div></div>
        <div class="card-b form-grid">
          <label class="fld full">
            <span>标题（必填，≤200）</span>
            <input
              v-model="title"
              class="inp"
              maxlength="200"
              data-testid="task-title"
              placeholder="例如：第 12 周训练任务"
              :aria-invalid="fieldErrors.title ? 'true' : undefined"
            />
            <span v-if="fieldErrors.title" class="note-bad" data-testid="task-title-error">{{
              fieldErrors.title
            }}</span>
          </label>

          <label class="fld full">
            <span>说明（可选，≤2000）</span>
            <textarea
              v-model="description"
              class="inp textarea"
              maxlength="2000"
              rows="3"
              data-testid="task-description"
              placeholder="任务说明 / 提交要求"
            ></textarea>
            <span v-if="fieldErrors.description" class="note-bad">{{
              fieldErrors.description
            }}</span>
          </label>

          <label class="fld">
            <span>开始时间（Asia/Shanghai）</span>
            <input v-model="startAt" class="inp" type="datetime-local" data-testid="task-start" />
            <span v-if="fieldErrors.startAt" class="note-bad">{{ fieldErrors.startAt }}</span>
          </label>

          <label class="fld">
            <span>截止时间（须晚于开始，跨度 ≤366 天）</span>
            <input v-model="dueAt" class="inp" type="datetime-local" data-testid="task-due" />
            <span v-if="fieldErrors.dueAt" class="note-bad">{{ fieldErrors.dueAt }}</span>
          </label>
        </div>
      </div>

      <div class="card">
        <div class="card-h"><div class="card-t">布置对象（targets）</div></div>
        <div class="card-b">
          <TaskTargetPicker
            v-model="selectedTargets"
            :self-target="selfTarget"
            :classes="classes"
            :teams="teams"
            :loading-classes="loadingClasses"
            :loading-teams="loadingTeams"
            :classes-error="classesError"
            :teams-error="teamsError"
            :can-create-class="canCreateClass"
            :can-create-team="canCreateTeam"
            :team-hint="teamHint"
          />
          <span v-if="fieldErrors.targets" class="note-bad" data-testid="task-targets-error">{{
            fieldErrors.targets
          }}</span>
        </div>
      </div>

      <div class="card">
        <div class="card-h">
          <div class="card-t">题项（items，1..50）</div>
          <div class="r">
            <AppButton size="sm" data-testid="task-add-problem" @click="addItem('PROBLEM')">
              添加指定题
            </AppButton>
            <AppButton size="sm" data-testid="task-add-count" @click="addItem('COUNT')">
              添加计题数
            </AppButton>
            <AppButton size="sm" data-testid="task-add-manual" @click="addItem('MANUAL')">
              添加人工题
            </AppButton>
          </div>
        </div>
        <div class="card-b">
          <TaskItemEditor
            :model-value="items"
            @update:model-value="items = $event"
            @remove="removeItem"
            @move="moveItem"
          />
          <span v-if="fieldErrors.items" class="note-bad">{{ fieldErrors.items }}</span>
          <ul
            v-if="itemErrorList.length"
            class="item-errors note-bad"
            data-testid="task-item-errors"
          >
            <li v-for="entry in itemErrorList" :key="entry.index">{{ entry.message }}</li>
          </ul>
        </div>
      </div>

      <div class="card">
        <div class="card-h">
          <div class="card-t">粘贴解析（题目链接，一次 ≤20 行）</div>
        </div>
        <div class="card-b">
          <TaskPasteResolver @add="onPasteAdd" />
        </div>
      </div>

      <div class="sticky-actions" data-testid="task-actions">
        <AppButton size="sm" data-testid="task-cancel" @click="goBack">取消</AppButton>
        <AppButton
          size="sm"
          variant="primary"
          :disabled="saving"
          data-testid="task-save"
          @click="save"
        >
          {{ saving ? "保存中…" : isEdit ? "保存（归档旧作业/任务）" : "创建作业/任务" }}
        </AppButton>
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
/**
 * 任务表单：/tasks/new 与 /tasks/:id/edit 复用同一组件。
 *
 * - 新建 POST /api/tasks → 201 + id → 跳新任务详情；
 * - 修改 PATCH /api/tasks/{id} → 201 + 新 id（旧任务归档），跳新任务详情；
 * - 前端即时校验标题/时间窗/对象/题项上限与字段互斥；
 * - 粘贴解析失败不阻塞保存（成功行才加入 PROBLEM 题项）。
 */
import { computed, onMounted, ref } from "vue"
import { useRoute, useRouter } from "vue-router"
import { useAuthStore } from "@/shared/stores/auth"
import { problemMessage } from "@/shared/api/problem"
import { toast } from "@/shared/utils/toast"
import AppButton from "@/shared/ui/AppButton.vue"
import LoadingState from "@/shared/ui/states/LoadingState.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import EmptyState from "@/shared/ui/states/EmptyState.vue"
import NoPermission from "@/shared/ui/states/NoPermission.vue"
import {
  TaskItemEditor,
  TaskPasteResolver,
  TaskTargetPicker,
  createTask,
  emitTaskBadgeUpdated,
  getTask,
  mergePastedItems,
  nowDateTimeLocal,
  plusDaysDateTimeLocal,
  toDateTimeLocal,
  updateTask,
  useTaskTargets,
  validateTaskDraft,
  type TaskCreateRequest,
  type TaskDraftItem,
  type TaskItemInput,
  type TaskTarget,
} from "@/features/task"
import PageHeader from "@/shared/ui/PageHeader.vue"

const crumbs = computed(() => [
  { label: "作业/任务", to: "/tasks" },
  { label: isEdit.value ? "修改作业/任务" : "新建作业/任务" },
])

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()

const editingId = computed(() => {
  const id = route.params.id
  return typeof id === "string" && id ? id : ""
})
const isEdit = computed(() => Boolean(editingId.value))

const {
  classes,
  teams,
  loadingClasses,
  loadingTeams,
  classesError,
  teamsError,
  selfTarget,
  canCreateClass,
  canCreateTeam,
  teamHint,
  load: loadTargets,
} = useTaskTargets()

const title = ref("")
const description = ref("")
const startAt = ref(nowDateTimeLocal())
const dueAt = ref(plusDaysDateTimeLocal(7))
const selectedTargets = ref<TaskTarget[]>([])
const items = ref<TaskDraftItem[]>([])

const loadingTask = ref(false)
const loadError = ref("")
const forbidden = ref(false)
const notEditable = ref(false)
const saving = ref(false)
const saveError = ref("")
const fieldErrors = ref<Record<string, string>>({})
const itemErrors = ref<Record<number, string>>({})

const itemErrorList = computed(() =>
  Object.entries(itemErrors.value).map(([index, message]) => ({
    index: Number(index),
    message,
  })),
)

const goBack = (): void => {
  if (editingId.value) void router.push("/tasks/" + editingId.value)
  else void router.push("/tasks")
}

const loadTask = async (): Promise<void> => {
  if (!editingId.value) return
  loadingTask.value = true
  loadError.value = ""
  forbidden.value = false
  notEditable.value = false
  const result = await getTask(editingId.value)
  loadingTask.value = false
  if (result.problem) {
    if (result.problem.status === 403) forbidden.value = true
    else loadError.value = problemMessage(result.problem)
    return
  }
  const task = result.data
  if (!task) return
  if (task.creator_id !== auth.user?.id && !auth.isAdmin) {
    forbidden.value = true
    return
  }
  if (task.status === "ARCHIVED") {
    notEditable.value = true
    return
  }
  title.value = task.title
  description.value = task.description
  startAt.value = toDateTimeLocal(task.start_at)
  dueAt.value = toDateTimeLocal(task.due_at)
  selectedTargets.value = task.targets.map((target) => ({ ...target }))
  items.value = task.items.map((item) => ({
    type: item.type,
    platform: item.platform ?? null,
    problem_key: item.problem_key ?? null,
    problem_name: item.problem_name ?? null,
    problem_url: item.problem_url ?? null,
    target_count: item.target_count ?? null,
    manual_title: item.manual_title ?? null,
    manual_desc: item.manual_desc ?? null,
  }))
}

const addItem = (type: TaskDraftItem["type"]): void => {
  if (items.value.length >= 50) {
    toast.error("题项不能超过 50 个")
    return
  }
  if (type === "PROBLEM") {
    items.value = [
      ...items.value,
      {
        type: "PROBLEM",
        platform: "CODEFORCES",
        problem_key: "",
        problem_name: "",
        problem_url: "",
      },
    ]
    return
  }
  if (type === "COUNT") {
    items.value = [...items.value, { type: "COUNT", target_count: 10 }]
    return
  }
  items.value = [...items.value, { type: "MANUAL", manual_title: "", manual_desc: "" }]
}

const removeItem = (index: number): void => {
  items.value = items.value.filter((_, position) => position !== index)
}

const moveItem = (index: number, delta: number): void => {
  const target = index + delta
  if (target < 0 || target >= items.value.length) return
  const next = [...items.value]
  const current = next[index]
  const swapped = next[target]
  if (!current || !swapped) return
  next[index] = swapped
  next[target] = current
  items.value = next
}

const onPasteAdd = (incoming: TaskItemInput[]): void => {
  if (!incoming.length) return
  const converted: TaskDraftItem[] = incoming.map((item) => ({
    type: "PROBLEM",
    platform: item.platform ?? null,
    problem_key: item.problem_key ?? null,
    problem_name: item.problem_name ?? null,
    problem_url: item.problem_url ?? null,
  }))
  const merged = mergePastedItems(items.value, converted)
  const skipped = merged.skipped
  if (merged.items.length > 50) {
    items.value = merged.items.slice(0, 50)
    toast.error("题项不能超过 50 个，已截断到前 50 个")
  } else {
    items.value = merged.items
  }
  if (skipped > 0) toast.info("已跳过 " + String(skipped) + " 个重复题项")
  else toast.success("已加入 " + String(converted.length) + " 个题项")
}

const save = async (): Promise<void> => {
  if (saving.value) return
  saving.value = true
  saveError.value = ""
  fieldErrors.value = {}
  itemErrors.value = {}
  const validation = validateTaskDraft({
    title: title.value,
    description: description.value,
    startAt: startAt.value,
    dueAt: dueAt.value,
    targets: selectedTargets.value.map((target) => ({
      type: target.type,
      target_id: target.target_id,
    })),
    items: items.value,
  })
  if (!validation.valid || !validation.request) {
    fieldErrors.value = validation.fieldErrors
    itemErrors.value = validation.itemErrors
    saveError.value = "请先修正表单中的校验问题再保存。"
    saving.value = false
    return
  }
  const request: TaskCreateRequest = validation.request
  const result = isEdit.value
    ? await updateTask(editingId.value, request)
    : await createTask(request)
  saving.value = false
  if (result.problem) {
    saveError.value = problemMessage(result.problem)
    toast.error(saveError.value)
    return
  }
  const newId = isEdit.value
    ? (result.data as { task?: { id?: string } } | null)?.task?.id
    : (result.data as { id?: string } | null)?.id
  emitTaskBadgeUpdated()
  toast.success(isEdit.value ? "已保存（旧作业/任务已归档）" : "作业/任务已创建")
  if (newId) void router.push("/tasks/" + newId)
  else void router.push("/tasks")
}

onMounted(async () => {
  if (isEdit.value) {
    await Promise.all([loadTask(), loadTargets()])
    return
  }
  await loadTargets()
  if (auth.isStudent && selfTarget.value) {
    selectedTargets.value = [{ ...selfTarget.value }]
  }
})
</script>

<style scoped>
.form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px 16px;
}
.fld.full {
  grid-column: 1 / -1;
}
.fld .inp {
  max-width: 560px;
}
.fld .textarea {
  height: auto;
  min-height: 96px;
  max-width: 720px;
  padding: 8px 12px;
  resize: vertical;
}
.fld:not(.full) .inp {
  max-width: 320px;
}
.item-errors {
  margin: 8px 0 0;
  padding-left: 18px;
}
@media (max-width: 640px) {
  .form-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
