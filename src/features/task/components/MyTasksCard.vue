<template>
  <LoadingState v-if="loading && !tasks.length" title="我的未完成作业/任务" :height="90" />
  <div v-else class="card" data-testid="my-tasks-card">
    <div class="card-h">
      <div class="card-t">我的未完成作业/任务</div>
      <div class="r">
        <span class="count num">{{ tasks.length }}</span>
        <RouterLink class="link" to="/tasks">全部</RouterLink>
      </div>
    </div>
    <div class="card-b">
      <ErrorState v-if="errorText" title="未完成任务加载失败" :message="errorText" @retry="load" />
      <EmptyState
        v-else-if="!tasks.length"
        title="没有未完成的作业/任务"
        description="别人布置给你的任务会出现在这里"
        compact
      />
      <ul v-else class="list">
        <li v-for="task in tasks" :key="task.id">
          <RouterLink class="row" :to="'/tasks/' + task.id" :data-testid="'my-task-row'">
            <span class="row-main">
              <LongText :text="task.title" block class="title" />
              <LongText :text="targetsText(task)" block class="targets" />
            </span>
            <span class="due" :class="{ expired: isTaskExpired(task) }">
              {{ formatTaskDateTime(task.due_at) }}
            </span>
          </RouterLink>
        </li>
      </ul>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * 首页右列「我的未完成任务」卡（《任务》）。
 *
 * - 最多 3 条，1440×900 首屏不滚（行高压到 44 以内）；
 * - 口径：别人布置给我且 ACTIVE 未完成；列表接口只提供可见范围，客户端再按
 *   creator_id !== 我 && my_completed === false 过滤；
 * - 红点刷新事件到达时同步重拉（人工确认/归档后）。
 */
import { onBeforeUnmount, onMounted, ref } from "vue"
import { RouterLink } from "vue-router"
import { useAuthStore } from "@/shared/stores/auth"
import { problemMessage } from "@/shared/api/problem"
import LoadingState from "@/shared/ui/states/LoadingState.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import EmptyState from "@/shared/ui/states/EmptyState.vue"
import LongText from "@/shared/ui/states/LongText.vue"
import type { Task } from "../api"
import { isTaskExpired, taskTargetsText } from "../constants"
import { formatTaskDateTime } from "../datetime"
import { fetchMyUnfinishedTasks } from "../useTasks"
import { onTaskBadgeUpdated } from "../badge"

const auth = useAuthStore()
const tasks = ref<Task[]>([])
const loading = ref(false)
const errorText = ref("")
let off: (() => void) | null = null

const targetsText = (task: Task): string => taskTargetsText(task.targets)

const load = async (): Promise<void> => {
  const userId = auth.user?.id
  if (!userId) {
    tasks.value = []
    return
  }
  loading.value = true
  errorText.value = ""
  const result = await fetchMyUnfinishedTasks(userId, 3)
  loading.value = false
  if (result.problem) {
    tasks.value = []
    errorText.value = problemMessage(result.problem)
    return
  }
  tasks.value = result.data ?? []
}

onMounted(() => {
  void load()
  off = onTaskBadgeUpdated(() => {
    void load()
  })
})

onBeforeUnmount(() => {
  off?.()
  off = null
})
</script>

<style scoped>
.card-h .r {
  margin-left: auto;
}
.count {
  font-size: 12px;
  color: var(--ink-3);
  font-variant-numeric: tabular-nums;
}
.list {
  margin: 0;
  padding: 0;
  list-style: none;
}
.row {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 44px;
  padding: 4px 0;
  border-bottom: 1px solid var(--line-soft);
  color: var(--ink-2);
  text-decoration: none;
}
.row:last-child {
  border-bottom: 0;
}
.row:hover .title {
  color: var(--primary);
}
.row-main {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 0;
}
.title {
  font-size: 13px;
  font-weight: var(--fw-medium);
  color: var(--ink);
  line-height: 20px;
}
.targets {
  font-size: var(--fs-xs);
  color: var(--ink-2);
  line-height: 18px;
}
.due {
  flex: none;
  font-size: var(--fs-xs);
  color: var(--ink-2);
  font-variant-numeric: tabular-nums;
}
.due.expired {
  color: var(--warn);
}
</style>
