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
        <AppButton size="sm" variant="ghost" data-testid="task-back" @click="goList">
          返回列表
        </AppButton>
        <AppButton
          v-if="canEdit"
          size="sm"
          variant="primary"
          data-testid="task-edit"
          @click="goEdit"
        >
          编辑（归档后新建）
        </AppButton>
        <AppButton
          v-if="canArchive"
          size="sm"
          variant="ghost"
          data-testid="task-archive"
          @click="archiveOpen = true"
        >
          归档（只读留存）
        </AppButton>
        <AppButton
          v-if="canDelete"
          size="sm"
          variant="ghost"
          class="text-danger"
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

      <div class="card" data-testid="task-summary">
        <div class="card-b">
          <div class="summary">
            <div class="summary-metric">
              <span class="stat-label">我的完成</span>
              <span class="stat-value num" data-testid="task-my-completion">
                {{ myDoneCount }} / {{ task.item_count }}
              </span>
            </div>
            <div class="summary-metric">
              <span class="stat-label">布置对象</span>
              <span class="stat-value num">{{ task.targets.length }} 个</span>
            </div>
            <div class="summary-metric">
              <span class="stat-label">截止时间</span>
              <span class="cell-sub num">{{ formatTaskDateTime(task.due_at) }}</span>
            </div>
          </div>
          <span
            class="progress summary-progress"
            role="progressbar"
            aria-label="我的完成进度"
            :aria-valuenow="myDoneCount"
            aria-valuemin="0"
            :aria-valuemax="task.items.length"
          >
            <span class="progress-bar" :style="{ width: myDonePercent + '%' }"></span>
          </span>
          <p class="creator-line">
            创建者：<span data-testid="task-creator">{{ creatorText }}</span>
          </p>
        </div>
      </div>

      <p v-if="isArchived" class="demo-note" data-testid="task-archived-note">
        任务已归档：以下数据来自归档快照（只读），不可再修改、人工确认或撤销。
      </p>
      <p v-else-if="isTaskExpired(task)" class="note" data-testid="task-expired-note">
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
              class="me-tag"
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
          <div v-for="group in groupedItemViews" :key="group.type" class="item-group">
            <h3 class="item-group-title card-t">{{ group.label }}</h3>
            <ul class="item-list">
              <li
                v-for="entry in group.rows"
                :key="entry.view.item.id"
                class="item-row list-divider-soft"
                data-testid="task-item"
              >
                <span class="item-index muted num" aria-hidden="true">{{ entry.index + 1 }}</span>
                <span class="item-label">
                  <LongText :text="entry.view.label" block />
                </span>
                <span
                  class="st"
                  :class="sourceTone(entry.view.source)"
                  data-testid="task-item-source"
                  :data-source="entry.view.source"
                >
                  {{ TASK_SOURCE_TEXT[entry.view.source] }}
                </span>
              </li>
            </ul>
          </div>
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
 * 任务详情。
 *
 * - 创建者/staff 看统计与成员进度；成员至少能看题项与我的完成状态；
 * - ARCHIVED 全量读归档快照（from_snapshot=true），不显示实时/重新判定来源；
 * - 过期只标「已过期（可补操作）」：指定题仍按是否已解决判定，COUNT 窗口已关闭，MANUAL 仍可补勾；
 * - 人工确认/撤销只对 MANUAL + ACTIVE + staff；归档为二次确认；
 * - 永久删除只放详情页：需要展示标题原文、对象与完成数字，列表页拿不到这些；
 *   确认框要求输入标题（与后端 confirm_title 同口径），归档与删除的入口/文案明确区分。
 */
import { computed, ref, watch } from "vue"
import { useRoute, useRouter } from "vue-router"
import AppButton from "@/shared/ui/AppButton.vue"
import LongText from "@/shared/ui/states/LongText.vue"
import LoadingState from "@/shared/ui/states/LoadingState.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import EmptyState from "@/shared/ui/states/EmptyState.vue"
import NoPermission from "@/shared/ui/states/NoPermission.vue"
import ConfirmDialog from "@/shared/ui/ConfirmDialog.vue"
import { toast } from "@/shared/utils/toast"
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
  taskCreatorLabel,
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

/** 首屏概要：我已完成题项数 / 进度条（只用既有 itemViews，不新增请求） */
const myDoneCount = computed(() => itemViews.value.filter((view) => view.done).length)
const myDonePercent = computed(() =>
  itemViews.value.length === 0 ? 0 : Math.round((myDoneCount.value / itemViews.value.length) * 100),
)

/** 题项按类型分组：指定题 / 计题数 / 人工题；组内保持原顺序，序号仍按全局顺序 */
const groupedItemViews = computed(() => {
  const indexed = itemViews.value.map((view, index) => ({ view, index }))
  return (["PROBLEM", "COUNT", "MANUAL"] as const)
    .map((type) => ({
      type,
      label: TASK_ITEM_TYPE_TEXT[type],
      rows: indexed.filter((entry) => entry.view.item.type === type),
    }))
    .filter((group) => group.rows.length > 0)
})

const creatorText = computed(() => {
  const current = task.value
  if (!current) return "—"
  return taskCreatorLabel(current, auth.user?.id)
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

// 同路由参数切换（/tasks/A → /tasks/B）复用组件实例：关闭旧实体的对话框并重新取数
watch(
  taskId,
  () => {
    archiveOpen.value = false
    archiveBusy.value = false
    deleteOpen.value = false
    void load()
  },
  { immediate: true },
)
</script>

<style scoped>
.title-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.summary {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px 16px;
}
.summary-metric {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}
.summary-progress {
  margin-top: 12px;
}
.creator-line {
  grid-column: 1 / -1;
  margin: 0;
  color: var(--ink-2);
  font-size: 12px;
  overflow-wrap: anywhere;
}
.summary-metric:last-child .cell-sub {
  overflow: visible;
  text-overflow: clip;
}
@media (max-width: 640px) {
  .summary {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .summary-metric:last-child {
    grid-column: 1 / -1;
  }
}
.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.desc {
  margin: 12px 0 0;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.item-group + .item-group {
  margin-top: 16px;
}
.item-group-title {
  margin: 0 0 4px;
}
.item-list {
  margin: 0;
  padding: 0;
  list-style: none;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  column-gap: 24px;
}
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
  min-height: 44px;
}
.item-index {
  flex: none;
  min-width: 18px;
  text-align: right;
}
.item-label {
  flex: 1 1 auto;
  min-width: 0;
}
</style>
