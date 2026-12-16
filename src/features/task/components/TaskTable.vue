<template>
  <AppTable
    :columns="columns"
    :rows="rows as unknown as Record<string, unknown>[]"
    :loading="loading"
    :error="errorText"
    :row-key="(row) => String(row.id ?? '')"
    :empty-title="emptyTitle"
    :empty-description="emptyDescription"
    @retry="$emit('refresh')"
  >
    <template #cell-title="{ row }">
      <LongText :text="String(row.title ?? '')" block />
      <span class="cell-sub only-640">
        {{ taskStatusText(asTask(row).status) }} · {{ targetsText(asTask(row)) }}
      </span>
    </template>
    <template v-if="admin" #cell-creator="{ row }">
      <LongText :text="creatorText(asTask(row))" block />
    </template>
    <template #cell-targets="{ row }">
      <LongText :text="targetsText(asTask(row))" :title="targetsTitle(asTask(row))" block />
    </template>
    <template #cell-itemCount="{ row }">
      <span class="num-value">{{ row.item_count ?? 0 }}</span>
    </template>
    <template #cell-due="{ row }">
      <span class="due" :class="{ expired: isTaskExpired(asTask(row)) }">
        {{ formatTaskDateTime(row.due_at) }}
        <span v-if="isTaskExpired(asTask(row))" class="st bad">已过期</span>
      </span>
    </template>
    <template #cell-status="{ row }">
      <span class="st" :class="taskStatusTone(asTask(row).status)">
        {{ taskStatusText(asTask(row).status) }}
      </span>
    </template>
    <template #cell-mine="{ row }">
      <span class="st" :class="myCompletionTone(asTask(row))">
        {{ myCompletionText(asTask(row)) }}
      </span>
    </template>
    <template #cell-actions="{ row }">
      <div class="acts">
        <AppButton
          size="sm"
          variant="ghost"
          data-testid="task-view"
          @click="$emit('view', asTask(row))"
        >
          {{ admin ? "详情/统计" : "查看" }}
        </AppButton>
        <AppButton
          v-if="admin && row.status === 'ACTIVE'"
          size="sm"
          variant="ghost"
          data-testid="task-archive"
          @click="$emit('archive', asTask(row))"
        >
          归档
        </AppButton>
      </div>
    </template>
  </AppTable>
</template>

<script setup lang="ts">
/**
 * 任务表格（P17 / A09 共用）。
 * 行高 40（AppTable 默认）；数值列右对齐 tabular-nums；长文本单行省略 + title。
 * 归档按钮只给管理员页（普通列表的归档入口在详情页，带二次确认）。
 */
import { computed } from "vue"
import AppButton from "@/shared/ui/AppButton.vue"
import AppTable, { type TableColumn } from "@/shared/ui/AppTable.vue"
import LongText from "@/shared/ui/states/LongText.vue"
import { useAuthStore } from "@/shared/stores/auth"
import { userRoleLabel } from "@/shared/utils/role"
import type { Task } from "../api"
import {
  isTaskExpired,
  myCompletionText,
  myCompletionTone,
  taskStatusText,
  taskStatusTone,
  taskTargetsText,
  taskTargetsTitle,
} from "../constants"
import { formatTaskDateTime } from "../datetime"

const props = withDefaults(
  defineProps<{
    rows: Task[]
    loading?: boolean
    errorText?: string
    admin?: boolean
    emptyTitle?: string
    emptyDescription?: string
  }>(),
  {
    loading: false,
    errorText: "",
    admin: false,
    emptyTitle: "还没有作业/任务",
    emptyDescription: "新建任务后，这里会显示任务列表",
  },
)

defineEmits<{
  refresh: []
  view: [task: Task]
  archive: [task: Task]
}>()

const auth = useAuthStore()

const columns = computed<TableColumn[]>(() => {
  const list: TableColumn[] = [{ key: "title", title: "标题", primary: true }]
  if (props.admin) list.push({ key: "creator", title: "创建者", width: "140px", hide: "640" })
  list.push(
    // 布置对象列让出 16px 给截止时间列，1024 下标题列保持原有宽度不被挤掉。
    { key: "targets", title: "布置对象", width: "180px", hide: "640" },
    { key: "itemCount", title: "题项", align: "right", width: "64px", hide: "640" },
    // 日期 + 「已过期」徽标同行至少需要约 208px；窄屏收到 160px，徽标改为换行，仍留在本列。
    { key: "due", title: "截止时间", width: "clamp(160px, 15vw, 216px)", hide: "640" },
    { key: "status", title: "状态", width: "88px", hide: "640" },
    { key: "mine", title: "我的完成", width: "92px" },
    { key: "actions", title: "操作", align: "right", width: "72px" },
  )
  return list
})

const asTask = (row: Record<string, unknown>): Task => row as unknown as Task

const targetsText = (task: Task): string => taskTargetsText(task.targets)
const targetsTitle = (task: Task): string => taskTargetsTitle(task.targets)

/** 创建者：自己显示「我」，其他人显示角色 + ID 前缀（契约不返回创建者姓名） */
const creatorText = (task: Task): string => {
  if (task.creator_id === auth.user?.id) return "我"
  const role = userRoleLabel(task.creator_role)
  const shortId = task.creator_id.slice(0, 8)
  return role + " · " + shortId
}
</script>

<style scoped>
.acts {
  display: flex;
  justify-content: flex-end;
  gap: 4px;
}
.num-value {
  font-variant-numeric: tabular-nums;
  font-weight: var(--fw-num);
  color: var(--ink-2);
}
.due {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  row-gap: 0;
  font-variant-numeric: tabular-nums;
  color: var(--ink-2);
}
.due.expired {
  color: var(--warn);
}
:deep(.table) {
  table-layout: fixed;
}
</style>
