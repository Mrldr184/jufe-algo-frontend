<template>
  <LoadingState v-if="loading" title="我的未完成任务" :height="56" />
  <section v-else class="card my-task-card">
    <div class="card-h">
      <div class="card-t">我的未完成任务</div>
      <div class="r">
        <span v-if="unfinishedCount > 0" class="badge wa">{{ unfinishedCount }}</span>
        <router-link class="link" to="/tasks">查看全部 →</router-link>
      </div>
    </div>
    <div class="card-b">
      <ErrorState v-if="error" title="任务加载失败" :message="error" @retry="loadTasks" />
      <EmptyState
        v-else-if="rows.length === 0"
        icon="trophy"
        title="暂无未完成任务"
        description="老师/助教布置的任务会显示在这里。"
        compact
      />
      <div v-else class="rows">
        <router-link
          v-for="task in rows"
          :key="task.id"
          class="row s task-brief"
          :to="'/tasks/' + task.id"
        >
          <span class="grow task-brief-main">
            <span class="task-brief-title" :title="task.title">{{ task.title }}</span>
          </span>
          <span class="task-brief-progress num"
            >{{ task.myProgress?.doneItems ?? 0 }}/{{ task.myProgress?.totalItems ?? 0 }}</span
          >
          <span class="st" :class="taskStatusClass(task.status, task.expired)">{{
            task.expired ? "已过期" : "进行中"
          }}</span>
        </router-link>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
/**
 * 首页右列「我的未完成任务」卡（spec §8.5 / R10-A 方案 A：≤3 条 + 查看全部）。
 *
 * 数据：/task/list?scope=mine（单页 50 条够用；卡片数字取未完成条数）。
 * 五态：加载 / 错误 / 空态复用 states 组件；任务写操作后由 TASK_UPDATED_EVENT 触发刷新。
 */
import { computed, onActivated, onBeforeUnmount, onMounted, ref } from "vue"
import API, { type TaskListItemInfo } from "@/utils/api"
import EmptyState from "@/components/states/EmptyState.vue"
import ErrorState from "@/components/states/ErrorState.vue"
import LoadingState from "@/components/states/LoadingState.vue"
import { onTaskUpdated, taskStatusClass } from "@/utils/task"

const MAX_ROWS = 3

const loading = ref(true)
const error = ref("")
const tasks = ref<TaskListItemInfo[]>([])
const unfinished = computed(() => tasks.value.filter((task) => !task.myProgress?.done))
const unfinishedCount = computed(() => unfinished.value.length)
const rows = computed(() => unfinished.value.slice(0, MAX_ROWS))

const loadTasks = async () => {
  loading.value = true
  error.value = ""
  try {
    const response = await API.core.task.list({ scope: "mine", page: 1, pageSize: 50 })
    if (!response.success) {
      error.value = response.message || "获取任务列表失败"
      return
    }
    tasks.value = response.data.list
  } finally {
    loading.value = false
  }
}

let stopTaskUpdatedListener: (() => void) | null = null
let activatedOnce = false

onMounted(() => {
  void loadTasks()
  stopTaskUpdatedListener = onTaskUpdated(() => {
    void loadTasks()
  })
})

onActivated(() => {
  // KeepAlive 恢复时刷新（首次激活由 onMounted 负责，避免重复请求）
  if (!activatedOnce) {
    activatedOnce = true
    return
  }
  void loadTasks()
})

onBeforeUnmount(() => {
  stopTaskUpdatedListener?.()
  stopTaskUpdatedListener = null
})
</script>

<style scoped>
/* 只补布局：任务标题省略 + 进度/状态靠右；颜色字号走公共类。 */
.my-task-card .card-b {
  padding-bottom: 8px;
}

/* F3 首屏压缩：右列高度受限，任务行 40 → 26（仅首页卡，不影响 /tasks 列表） */
.rows .task-brief {
  height: 26px;
  gap: 8px;
}

.task-brief-main {
  min-width: 0;
  display: block;
}

.task-brief-title {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12px;
  line-height: 18px;
  color: var(--ink);
}

.task-brief:hover .task-brief-title {
  color: var(--accent);
}

.task-brief-progress {
  flex: none;
  font-size: 11px;
  color: var(--ink-3);
}

.task-brief .st {
  flex: none;
}
</style>
