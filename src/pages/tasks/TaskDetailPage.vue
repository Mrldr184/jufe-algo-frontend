<template>
  <section class="page">
    <LoadingState v-if="loading && !task" title="作业/任务详情" subtitle="" :height="150" />

    <NoPermission
      v-else-if="forbidden"
      title="没有访问权限"
      description="只有创建者、staff 或该任务的成员可以查看任务详情。"
    >
      <AppButton size="sm" @click="goList">返回作业/任务列表</AppButton>
    </NoPermission>

    <EmptyState
      v-else-if="notFound"
      title="任务不存在"
      description="任务可能已被删除，或链接中的 ID 不正确。"
    >
      <AppButton size="sm" @click="goList">返回作业/任务列表</AppButton>
    </EmptyState>

    <ErrorState
      v-else-if="errorText && !task"
      title="任务加载失败"
      :message="errorText"
      @retry="load"
    />

    <template v-else-if="task">
      <PageHeader :crumbs="crumbs">
        <AppButton size="sm" data-testid="task-back" @click="goList">返回列表</AppButton>
        <AppButton v-if="canEdit" size="sm" data-testid="task-edit" @click="goEdit">
          编辑（归档后新建）
        </AppButton>
        <AppButton
          v-if="canArchive"
          size="sm"
          data-testid="task-archive"
          @click="archiveOpen = true"
        >
          归档（只读留存）
        </AppButton>
        <AppButton
          v-if="canDelete"
          size="sm"
          variant="danger"
          data-testid="task-delete"
          @click="deleteOpen = true"
        >
          永久删除
        </AppButton>
      </PageHeader>
      <div class="title-row">
        <span class="st" :class="taskStatusTone(task.status)">{{
          taskStatusText(task.status)
        }}</span>
        <span v-if="isTaskExpired(task)" class="st bad">已过期（可补操作）</span>
      </div>

      <p v-if="isArchived" class="archived-note" data-testid="task-archived-note">
        任务已归档：以下数据来自归档快照（只读），不可再修改、人工确认或撤销。
      </p>
      <p v-else-if="isTaskExpired(task)" class="expired-note" data-testid="task-expired-note">
        已过期但可补操作：指定题仍按是否已解决判定；计题数窗口固定为 [开始时间, 截止时间)， 过期后新
        AC 不再计入；人工题仍可由 staff 补确认。
      </p>

      <div class="card">
        <div class="card-h">
          <div class="card-t">布置对象</div>
          <div class="r">
            <span class="muted">题项 {{ task.item_count }} 个</span>
          </div>
        </div>
        <div class="card-b">
          <div class="chips">
            <span
              v-for="target in task.targets"
              :key="target.type + ':' + target.target_id"
              class="chip"
            >
              {{ TASK_TARGET_TYPE_TEXT[target.type] }}·{{ targetLabel(target) }}
            </span>
          </div>
          <p v-if="task.description" class="desc">{{ task.description }}</p>
        </div>
      </div>

      <div class="card">
        <div class="card-h">
          <div class="card-t">题项与我的完成状态</div>
          <div class="r">
            <span v-if="isArchived" class="muted">归档快照（只读）</span>
          </div>
        </div>
        <div class="card-b">
          <ul class="item-list">
            <li
              v-for="(view, index) in itemViews"
              :key="view.item.id"
              class="item-row"
              data-testid="task-item"
            >
              <span class="item-index" aria-hidden="true">{{ index + 1 }}</span>
              <span class="item-type">{{ TASK_ITEM_TYPE_TEXT[view.item.type] }}</span>
              <span class="item-label">
                <LongText :text="view.label" block />
              </span>
              <span class="st" :class="sourceTone(view.source)" data-testid="task-item-source">
                {{ TASK_SOURCE_TEXT[view.source] }}
              </span>
            </li>
          </ul>
        </div>
      </div>

      <TaskStatisticsCard
        v-if="canViewStats"
        :statistics="statistics"
        :loading="statsLoading"
        :error-text="statsError"
        :from-snapshot="fromSnapshot || isArchived"
        @retry="loadStatistics"
      />

      <TaskProgressTable
        v-if="canViewProgress"
        :task="task"
        :progress="progress"
        :loading="progressLoading"
        :error-text="progressError"
        :can-manual-check="canManualCheck"
        :from-snapshot="fromSnapshot || isArchived"
        @retry="loadProgress"
        @check="onCheck"
      />
    </template>

    <ConfirmDialog
      :open="archiveOpen"
      title="归档作业/任务"
      message="归档只是把任务变只读：题项、对象都在，统计与进度停在归档那一刻，随时可以查看。以后想彻底清掉，请用「永久删除」。确定归档吗？"
      confirm-text="确认归档"
      :busy="archiveBusy"
      @confirm="confirmArchive"
      @cancel="archiveOpen = false"
    />

    <TaskDeleteDialog
      :open="deleteOpen"
      :task="task"
      :progress="progress"
      :submit-handler="remove"
      @close="deleteOpen = false"
      @deleted="onDeleted"
    />
  </section>
</template>

<script setup lang="ts">
/**
 * 任务详情（P18 / 08 §2.11-2/4/9、R-W4-4）。
 *
 * - 创建者/staff 看统计与成员进度；成员至少能看题项与我的完成状态；
 * - ARCHIVED 全量读归档快照（from_snapshot=true），不显示实时/重新判定来源；
 * - 过期只标「已过期（可补操作）」：指定题仍按是否已解决判定，COUNT 窗口已关闭，MANUAL 仍可补勾；
 * - 人工确认/撤销只对 MANUAL + ACTIVE + staff；归档为二次确认；
 * - 永久删除只放详情页（V1）：需要展示标题原文、对象与完成数字，列表页拿不到这些；
 *   确认框要求输入标题（与后端 confirm_title 同口径），归档与删除的入口/文案明确区分。
 */
import { computed, onMounted, ref } from "vue"
import { useRoute, useRouter } from "vue-router"
import AppButton from "@/shared/ui/AppButton.vue"
import LongText from "@/shared/ui/states/LongText.vue"
import LoadingState from "@/shared/ui/states/LoadingState.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import EmptyState from "@/shared/ui/states/EmptyState.vue"
import NoPermission from "@/shared/ui/states/NoPermission.vue"
import ConfirmDialog from "@/shared/ui/ConfirmDialog.vue"
import { toast } from "@/shared/utils/toast"
import { userRoleLabel } from "@/shared/utils/role"
import {
  TASK_ITEM_TYPE_TEXT,
  TASK_SOURCE_TEXT,
  TASK_TARGET_TYPE_TEXT,
  TaskDeleteDialog,
  TaskProgressTable,
  TaskStatisticsCard,
  formatTaskDateTime,
  isTaskExpired,
  myCompletionText,
  myCompletionTone,
  taskStatusText,
  taskStatusTone,
  useTaskDetail,
  type TaskItemSource,
  type TaskTarget,
} from "@/features/task"
import PageHeader from "@/shared/ui/PageHeader.vue"

const crumbs = computed(() => [
  { label: "作业/任务", to: "/tasks" },
  { label: task.value?.title || "作业/任务详情" },
])

const route = useRoute()
const router = useRouter()
const taskId = computed(() => String(route.params.id ?? ""))

const {
  auth,
  task,
  loading,
  errorText,
  forbidden,
  notFound,
  statistics,
  statsLoading,
  statsError,
  progress,
  progressLoading,
  progressError,
  canViewStats,
  canViewProgress,
  isArchived,
  canArchive,
  canEdit,
  canDelete,
  canManualCheck,
  fromSnapshot,
  itemViews,
  load,
  loadStatistics,
  loadProgress,
  archive,
  remove,
  check,
} = useTaskDetail(taskId)

const archiveOpen = ref(false)
const archiveBusy = ref(false)
const deleteOpen = ref(false)

const creatorText = computed(() => {
  const current = task.value
  if (!current) return "—"
  if (current.creator_id === auth.user?.id) return "我"
  return userRoleLabel(current.creator_role) + " · " + current.creator_id.slice(0, 8)
})

const targetLabel = (target: TaskTarget): string => target.name || target.target_id

const sourceTone = (source: TaskItemSource): "ok" | "wait" | "none" => {
  if (source === "auto") return "ok"
  if (source === "manual") return "ok"
  if (source === "none") return "wait"
  return "none"
}

const goList = (): void => {
  void router.push("/tasks")
}

const goEdit = (): void => {
  if (!task.value) return
  void router.push("/tasks/" + task.value.id + "/edit")
}

const confirmArchive = async (): Promise<void> => {
  if (archiveBusy.value) return
  archiveBusy.value = true
  const message = await archive()
  archiveBusy.value = false
  if (message) {
    toast.error(message)
    return
  }
  archiveOpen.value = false
  toast.success("已归档，统计/进度改为归档快照")
}

/** 删除成功（或 404 视为已删）：回列表并提示；红点刷新由 useTaskDetail.remove 广播 */
const onDeleted = (alreadyDeleted: boolean): void => {
  deleteOpen.value = false
  if (alreadyDeleted) toast.info("任务已被删除（可能已在其它页面删过）")
  else toast.success("作业/任务已永久删除")
  void router.push("/tasks")
}

const onCheck = async (itemId: string, userId: string, checked: boolean): Promise<void> => {
  const message = await check(itemId, userId, checked)
  if (message) {
    toast.error(message)
    return
  }
  toast.success(checked ? "已确认完成" : "已撤销确认，回自动判定")
}

onMounted(() => {
  void load()
})
</script>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.title-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.card {
  border: 1px solid var(--line);
  border-radius: var(--r-card);
  background: var(--card);
}
.card-b {
  padding: 16px;
}
.archived-note,
.expired-note {
  margin: 0;
  padding: 10px 12px;
  border: 1px solid var(--line);
  border-radius: var(--r-ctl);
  background: var(--card-2);
  color: var(--ink-3);
  font-size: 12px;
}
.expired-note {
  border-color: color-mix(in srgb, var(--warn) 35%, var(--line));
  color: var(--warn);
}
.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.chip {
  display: inline-flex;
  align-items: center;
  height: 24px;
  padding: 0 8px;
  border-radius: var(--r-pill);
  background: var(--card-2);
  color: var(--ink-2);
  font-size: 12px;
}
.desc {
  margin: 12px 0 0;
  color: var(--ink-2);
  font-size: 13px;
  line-height: 1.7;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.item-list {
  margin: 0;
  padding: 0;
  list-style: none;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  column-gap: 24px;
}
/* 宽屏两列：24 题一屏可见，序号保留题目顺序；窄屏单列 */
@media (min-width: 1025px) {
  .item-list {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
.item-row {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  min-height: 40px;
  border-bottom: 1px solid var(--line-soft);
  font-size: 13px;
  color: var(--ink-2);
}
.item-row:last-child {
  border-bottom: 0;
}
.item-index {
  flex: none;
  min-width: 18px;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  text-align: right;
  color: var(--ink-3);
}
.item-type {
  flex: none;
  min-width: 48px;
  font-size: 12px;
  color: var(--ink-3);
}
.item-label {
  flex: 1 1 auto;
  min-width: 0;
}
.muted {
  color: var(--ink-3);
  font-size: 12px;
}
</style>
