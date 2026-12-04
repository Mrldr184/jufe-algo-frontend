<template>
  <div class="stack">
    <div class="cd-top">
      <router-link class="link" to="/tasks">← 任务列表</router-link>
    </div>

    <LoadingState
      v-if="loading"
      :title="isEdit ? '编辑任务' : '新建任务'"
      subtitle="正在加载表单"
    />

    <div v-else-if="loadError" class="card">
      <div class="card-b">
        <ErrorState
          :title="isEdit ? '任务加载失败' : '页面异常'"
          :message="loadError"
          @retry="isEdit ? loadTask : reloadPage"
        />
      </div>
    </div>

    <template v-else>
      <div class="cd-head form-head">
        <div class="cd-info">
          <div class="cd-title">
            <span class="cd-name">{{ isEdit ? "编辑任务" : "新建任务" }}</span>
            <span v-if="isEdit" class="ro">保存 = 归档旧任务 + 新建</span>
          </div>
          <div class="cd-meta">
            <span v-if="isEdit">当前编辑任务 #{{ taskId }}；保存后完成情况会按新任务重新判定</span>
            <span v-else>三类任务项、多布置对象、自动判定 + 人工确认</span>
          </div>
        </div>
      </div>

      <div v-if="isEdit" class="arch-bar">
        <span>
          修改采用「归档旧任务 + 新建任务」：保存时旧任务冻结为只读快照，新任务重新计算完成情况，
          新任务创建者记为本次操作者。
        </span>
      </div>

      <div v-if="formError" class="form-error" role="alert">
        <font-awesome-icon icon="fa-solid fa-circle-exclamation" aria-hidden="true" />
        <span>{{ formError }}</span>
      </div>

      <section class="card">
        <div class="card-h">
          <div class="card-t">基本信息</div>
          <div class="card-s">标题 / 说明 / 时间窗</div>
        </div>
        <div class="card-b">
          <div class="form-grid">
            <label class="fld form-span">
              <span>任务标题 <em class="req">*</em></span>
              <input
                v-model="title"
                class="inp"
                type="text"
                maxlength="200"
                placeholder="1-200 字，例如：第 12 周题单"
                :disabled="submitting"
              />
              <span class="fld-count muted num">{{ title.trim().length }} / 200</span>
            </label>
            <label class="fld form-span">
              <span>任务说明（可选）</span>
              <textarea
                v-model="description"
                class="inp form-textarea"
                rows="4"
                maxlength="5000"
                placeholder="补充要求、验收方式等，≤5000 字"
                :disabled="submitting"
              ></textarea>
              <span class="fld-count muted num">{{ description.trim().length }} / 5000</span>
            </label>
            <label class="fld">
              <span>开始时间 <em class="req">*</em>（北京时间）</span>
              <input
                v-model="startInput"
                class="inp"
                type="datetime-local"
                step="60"
                :disabled="submitting"
                @change="onStartChange"
              />
            </label>
            <label class="fld">
              <span>截止时间 <em class="req">*</em>（北京时间，≤366 天）</span>
              <input
                v-model="dueInput"
                class="inp"
                type="datetime-local"
                step="60"
                :disabled="submitting"
              />
            </label>
          </div>
          <p class="note">
            刷题量只统计 [开始, 截止) 区间内的 AC；指定题按生涯 AC
            判定；过期后手动项仍可由管理角色补确认。
          </p>
        </div>
      </section>

      <section class="card">
        <div class="card-h">
          <div class="card-t">布置对象</div>
          <div class="card-s">多对象混选 · 成员按当前班级/团队实时解析</div>
          <div class="r">
            <span class="muted num">已选 {{ targets.length }} 个</span>
          </div>
        </div>
        <div class="card-b">
          <p class="muted role-hint">{{ roleHint }}</p>
          <TaskTargetPicker v-model="targets" :disabled="submitting" />
        </div>
      </section>

      <section class="card">
        <div class="card-h">
          <div class="card-t">任务项</div>
          <div class="card-s">指定题 / 刷题量 / 手动项</div>
          <div class="r">
            <span class="muted num">{{ items.length }} / 50 项</span>
          </div>
        </div>
        <div class="card-b">
          <p class="muted role-hint">
            指定题只支持 CodeForces / AtCoder / 牛客 / 洛谷 /
            QOJ（力扣没有完整流水，只能做刷题量或手动项）；
            {{
              allowManual ? "手动项由教师/助教/管理员勾选。" : "手动项只能由教师/助教/管理员创建。"
            }}
          </p>
          <TaskItemEditor v-model="items" :allow-manual="allowManual" :disabled="submitting" />
        </div>
      </section>

      <div class="form-actions">
        <AppButton size="md" :disabled="submitting" @click="cancel">取消</AppButton>
        <AppButton size="md" variant="primary" :disabled="submitting" @click="submit">
          {{ submitting ? "提交中…" : isEdit ? "保存修改（归档旧任务 + 新建）" : "创建任务" }}
        </AppButton>
      </div>
    </template>

    <!-- 编辑二次确认：旧任务归档 + 新任务 -->
    <AppModal
      :open="confirmOpen"
      title="确认保存修改？"
      subtitle="旧任务将归档为只读快照，并新建一个任务"
      @close="confirmOpen = false"
    >
      <p class="dlg-hint">
        保存后当前任务立即归档（完成记录冻结、不再计入红点），并新建一个修改后的任务；
        新任务的创建者记为本次操作者，完成情况按新时间窗重新判定。
      </p>
      <template #footer>
        <AppButton size="sm" :disabled="submitting" @click="confirmOpen = false">取消</AppButton>
        <AppButton size="sm" variant="primary" :disabled="submitting" @click="doSubmit">
          {{ submitting ? "提交中…" : "确认保存" }}
        </AppButton>
      </template>
    </AppModal>
  </div>
</template>

<script setup lang="ts">
/**
 * 新建 / 编辑任务（spec §8.3 / §8.4）。
 *
 * - 基本信息：标题 / 说明 / 开始与截止时间（北京时间，unix 秒提交）；
 * - 多 targets：按角色矩阵限制可选项（学生=本人/本队；助教=本人选班班；教师/管理员=全部）；
 * - 三类 items：指定题（仅 5 平台）/ 刷题量 / 手动项（仅管理角色）；
 * - 编辑 = 旧任务归档 + 新建任务，提交前二次确认。
 */
import { computed, onMounted, ref } from "vue"
import { useRoute, useRouter } from "vue-router"
import API, { type TaskCreateRequest } from "@/utils/api"
import { useUserStore } from "@/stores/user"
import Toast from "@/utils/toast"
import AppButton from "@/components/ui/AppButton.vue"
import AppModal from "@/components/ui/AppModal.vue"
import ErrorState from "@/components/states/ErrorState.vue"
import LoadingState from "@/components/states/LoadingState.vue"
import TaskItemEditor from "@/components/task/TaskItemEditor.vue"
import TaskTargetPicker from "@/components/task/TaskTargetPicker.vue"
import {
  canUseManualTaskItems,
  defaultTaskDueInput,
  defaultTaskStartInput,
  emitTaskUpdated,
  secondsToShanghaiInput,
  shanghaiInputToSeconds,
} from "@/utils/task"
import {
  createTaskItemDraft,
  taskItemDraftToInput,
  taskItemsToDrafts,
  taskTargetDraftToInput,
  validateTaskBasic,
  validateTaskItemDrafts,
  validateTaskTargetDrafts,
  type TaskItemDraft,
  type TaskTargetDraft,
} from "@/utils/taskDraft"

defineOptions({ name: "TaskForm" })

const route = useRoute()
const router = useRouter()
const userStore = useUserStore()

const taskId = computed(() => Number(route.params.id) || 0)
const isEdit = computed(() => taskId.value > 0)
const allowManual = computed(() => canUseManualTaskItems(userStore.roleId))

const loading = ref(false)
const loadError = ref("")
const title = ref("")
const description = ref("")
const startInput = ref(defaultTaskStartInput())
const dueInput = ref(defaultTaskDueInput(startInput.value))
const targets = ref<TaskTargetDraft[]>([])
const items = ref<TaskItemDraft[]>([createTaskItemDraft("problem")])
const formError = ref("")
const submitting = ref(false)
const confirmOpen = ref(false)

const roleHint = computed(() => {
  if (userStore.isAdmin || userStore.isTeacher) {
    return "管理员/教师可给班级、团队、个人布置任务。"
  }
  if (userStore.isCoach) {
    return "助教只能给本人选班班、本人选班班的学生或自己布置任务；不能布置团队任务。"
  }
  return "学生只能给自己布置任务；组长可在「团队」里给本队布置任务。"
})

const onStartChange = () => {
  // 开始时间变化时，若截止时间早于开始，自动顺延 7 天
  const start = shanghaiInputToSeconds(startInput.value)
  const due = shanghaiInputToSeconds(dueInput.value)
  if (start > 0 && due <= start) dueInput.value = defaultTaskDueInput(startInput.value)
}

const reloadPage = () => {
  void loadTask()
}

/** 编辑模式回填表单（仅进行中任务可修改；归档任务走详情页快照） */
const loadTask = async () => {
  if (!isEdit.value) return
  loading.value = true
  loadError.value = ""
  try {
    const response = await API.core.task.detail(taskId.value)
    if (!response.success) {
      loadError.value = response.message || "获取任务详情失败"
      return
    }
    const data = response.data
    if (String(data.task.status) !== "active") {
      loadError.value = "已归档任务不能修改，请返回详情查看归档快照"
      return
    }
    title.value = String(data.task.title || "")
    description.value = String(data.task.description || "")
    startInput.value = secondsToShanghaiInput(data.task.startAt)
    dueInput.value = secondsToShanghaiInput(data.task.dueAt)
    targets.value = data.targets.map((target) => ({
      targetType: String(target.targetType),
      targetId: Number(target.targetId) || 0,
      targetName: String(target.targetName || ""),
      members: Number(target.members) || 0,
    }))
    items.value = taskItemsToDrafts(data.items)
    if (items.value.length === 0) items.value = [createTaskItemDraft("problem")]
  } finally {
    loading.value = false
  }
}

const buildPayload = (): TaskCreateRequest => ({
  title: title.value,
  description: description.value,
  startAt: shanghaiInputToSeconds(startInput.value),
  dueAt: shanghaiInputToSeconds(dueInput.value),
  targets: targets.value.map(taskTargetDraftToInput),
  items: items.value.map(taskItemDraftToInput),
})

const validate = (): boolean => {
  formError.value = ""
  const basicError = validateTaskBasic({
    title: title.value,
    description: description.value,
    startAt: shanghaiInputToSeconds(startInput.value),
    dueAt: shanghaiInputToSeconds(dueInput.value),
  })
  if (basicError) {
    formError.value = basicError
    return false
  }
  const targetError = validateTaskTargetDrafts(targets.value)
  if (targetError) {
    formError.value = targetError
    return false
  }
  const itemError = validateTaskItemDrafts(items.value, allowManual.value)
  if (itemError) {
    formError.value = itemError
    return false
  }
  if (isEdit.value && taskId.value <= 0) {
    formError.value = "任务 ID 无效"
    return false
  }
  return true
}

const submit = () => {
  if (submitting.value) return
  if (!validate()) return
  if (isEdit.value) {
    confirmOpen.value = true
    return
  }
  void doSubmit()
}

const doSubmit = async () => {
  if (submitting.value || !validate()) return
  submitting.value = true
  try {
    const payload = buildPayload()
    if (isEdit.value) {
      const response = await API.core.task.update({ taskId: taskId.value, ...payload })
      if (!response.success) {
        formError.value = response.message || "修改任务失败"
        confirmOpen.value = false
        return
      }
      confirmOpen.value = false
      Toast.success("任务已修改：旧任务已归档，新任务已创建")
      emitTaskUpdated()
      await router.replace("/tasks/" + response.data.taskId)
    } else {
      const response = await API.core.task.create(payload)
      if (!response.success) {
        formError.value = response.message || "创建任务失败"
        return
      }
      Toast.success("任务创建成功")
      emitTaskUpdated()
      await router.replace("/tasks/" + response.data.taskId)
    }
  } finally {
    submitting.value = false
  }
}

const cancel = () => {
  if (isEdit.value) {
    void router.push("/tasks/" + taskId.value)
  } else {
    void router.push("/tasks")
  }
}

onMounted(() => {
  void loadTask()
})
</script>

<style scoped>
/* 只补布局：表单栅格 / 提示条 / 操作栏；颜色字号走公共类。 */
.form-head {
  flex-wrap: wrap;
}

.arch-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 16px;
  border: 1px solid var(--line);
  border-radius: var(--r-card);
  background: var(--card-2);
  color: var(--ink-2);
  font-size: 12px;
  line-height: 1.7;
}

.form-error {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 16px;
  border: 1px solid var(--line);
  border-left: 2px solid var(--bad);
  border-radius: var(--r-ctl);
  background: var(--bad-soft);
  color: var(--bad);
  font-size: 12px;
  line-height: 1.6;
}

.form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px 16px;
}

.form-span {
  grid-column: 1 / -1;
}

.form-grid .inp {
  height: 36px;
  font-size: 13px;
}

.form-textarea {
  height: auto;
  min-height: 88px;
  padding: 8px 12px;
  resize: vertical;
  line-height: 1.7;
}

.fld-count {
  align-self: flex-end;
  font-size: 11px;
}

.role-hint {
  margin: 0 0 8px;
  line-height: 1.7;
}

.req {
  color: var(--bad);
  font-style: normal;
}

.form-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 12px;
  padding: 4px 0 8px;
}

.dlg-hint {
  margin: 0;
  line-height: 1.7;
}

@media (max-width: 640px) {
  .form-grid {
    grid-template-columns: minmax(0, 1fr);
  }

  .form-actions {
    justify-content: stretch;
  }

  .form-actions .app-button {
    flex: 1;
  }
}
</style>
