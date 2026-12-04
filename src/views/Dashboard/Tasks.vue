<template>
  <div class="stack">
    <div class="strip admin-toolbar">
      <div class="admin-title">
        <b>任务管理</b>
        <span class="muted">全站任务 · 状态筛选 · 归档（快照只读，不可恢复）</span>
      </div>
      <div class="admin-actions">
        <AppButton size="sm" :disabled="loading" @click="loadTasks">刷新</AppButton>
        <router-link class="link" to="/dashboard">← 后台首页</router-link>
      </div>
    </div>

    <section class="card">
      <div class="card-h">
        <div class="card-t">全站任务</div>
        <div class="card-s">管理员可归档任意进行中任务</div>
        <div class="r">
          <span class="muted num">共 {{ total }} 个</span>
        </div>
      </div>
      <div class="card-b">
        <div class="filter-row">
          <input
            v-model="keywordInput"
            class="inp filter-inp filter-grow"
            type="search"
            placeholder="搜索任务标题"
            @keydown.enter.prevent="search"
          />
          <div class="seg-tabs" role="tablist" aria-label="任务状态">
            <button
              v-for="tab in STATUS_TABS"
              :key="tab.key"
              type="button"
              class="t"
              :class="{ on: statusFilter === tab.key }"
              @click="switchStatus(tab.key)"
            >
              {{ tab.label }}
            </button>
          </div>
          <AppButton size="sm" variant="primary" :disabled="loading" @click="search"
            >搜索</AppButton
          >
        </div>

        <ErrorState v-if="error" title="任务列表加载失败" :message="error" @retry="loadTasks" />
        <LoadingState
          v-else-if="loading && tasks.length === 0"
          title="任务"
          subtitle="正在加载任务"
        />
        <EmptyState
          v-else-if="!loading && tasks.length === 0"
          icon="inbox"
          title="没有匹配的任务"
          description="换一个关键词或状态筛选试试。"
        >
          <AppButton size="sm" @click="resetSearch">清空搜索</AppButton>
        </EmptyState>
        <div v-else class="admin-table-scroll">
          <div class="tbl th task-row">
            <span>任务</span>
            <span class="hide-1024">创建者</span>
            <span class="hide-1024">对象</span>
            <span class="num">项数</span>
            <span class="hide-860">开始</span>
            <span>截止</span>
            <span>状态</span>
            <span class="task-actions-h">操作</span>
          </div>
          <div v-for="task in tasks" :key="task.id" class="tbl task-row">
            <span class="task-main">
              <router-link class="task-title" :title="task.title" :to="'/tasks/' + task.id">{{
                task.title
              }}</router-link>
              <span class="muted task-sub num"
                >#{{ task.id }} · 创建于 {{ formatAdminDateTime(task.createdAt) }}</span
              >
            </span>
            <span class="hide-1024 task-cell" :title="task.creatorName">{{
              task.creatorName || "—"
            }}</span>
            <span class="hide-1024 task-cell" :title="targetSummary(task)">{{
              targetSummary(task)
            }}</span>
            <span class="num">{{ task.itemCount }}</span>
            <span class="num hide-860">{{ formatAdminDateTime(task.startAt) }}</span>
            <span class="num">{{ formatAdminDateTime(task.dueAt) }}</span>
            <span>
              <span class="st" :class="statusClass(task)">{{ statusText(task) }}</span>
            </span>
            <span class="task-actions">
              <AppButton size="sm" @click="goTask(task)">查看</AppButton>
              <AppButton
                v-if="String(task.status) === 'active'"
                size="sm"
                variant="danger"
                @click="openArchive(task)"
              >
                归档
              </AppButton>
            </span>
          </div>
        </div>
        <div v-if="totalPages > 1" class="pager">
          <AppButton size="sm" :disabled="loading || page <= 1" @click="changePage(page - 1)">
            上一页
          </AppButton>
          <span class="muted num">第 {{ page }} / {{ totalPages }} 页</span>
          <AppButton
            size="sm"
            :disabled="loading || page >= totalPages"
            @click="changePage(page + 1)"
          >
            下一页
          </AppButton>
        </div>
      </div>
    </section>

    <AppModal
      :open="archiveOpen"
      title="归档任务？"
      subtitle="归档后写入只读快照，不再计入任何红点"
      @close="archiveOpen = false"
    >
      <div class="dlg-form">
        <p class="dlg-hint">
          将归档《{{ archiveTarget?.title || "" }}》；成员与完成记录会冻结为只读快照，任务不可恢复。
        </p>
        <p v-if="archiveError" class="admin-error">{{ archiveError }}</p>
      </div>
      <template #footer>
        <AppButton size="sm" :disabled="archiving" @click="archiveOpen = false">取消</AppButton>
        <AppButton size="sm" variant="danger" :disabled="archiving" @click="submitArchive">
          {{ archiving ? "归档中…" : "确认归档" }}
        </AppButton>
      </template>
    </AppModal>
  </div>
</template>

<script setup lang="ts">
/**
 * 后台任务管理（spec §8.8 / §11.2；B3 admin 接口 + task/archive）：
 * 全站任务列表/状态筛选/关键词搜索/分页；管理员可归档任意进行中任务（写快照）。
 */
import { computed, onMounted, ref } from "vue"
import { useRouter } from "vue-router"
import API, { type TaskListItemInfo } from "@/utils/api"
import Toast from "@/utils/toast"
import AppButton from "@/components/ui/AppButton.vue"
import AppModal from "@/components/ui/AppModal.vue"
import EmptyState from "@/components/states/EmptyState.vue"
import ErrorState from "@/components/states/ErrorState.vue"
import LoadingState from "@/components/states/LoadingState.vue"
import { emitAdminTodoUpdated, formatAdminDateTime } from "@/utils/admin"
import {
  emitTaskUpdated,
  formatTaskTargetLabel,
  taskStatusClass,
  taskStatusLabel,
} from "@/utils/task"

defineOptions({ name: "DashboardTasks" })

type StatusFilter = "all" | "active" | "archived"
const STATUS_TABS: Array<{ key: StatusFilter; label: string }> = [
  { key: "all", label: "全部" },
  { key: "active", label: "进行中" },
  { key: "archived", label: "已归档" },
]
const PAGE_SIZE = 20

const router = useRouter()
const tasks = ref<TaskListItemInfo[]>([])
const total = ref(0)
const page = ref(1)
const loading = ref(false)
const error = ref("")
const keywordInput = ref("")
const keyword = ref("")
const statusFilter = ref<StatusFilter>("all")
const totalPages = computed(() => Math.max(1, Math.ceil(total.value / PAGE_SIZE)))

const archiveOpen = ref(false)
const archiveTarget = ref<TaskListItemInfo | null>(null)
const archiving = ref(false)
const archiveError = ref("")

const loadTasks = async () => {
  loading.value = true
  error.value = ""
  try {
    const response = await API.admin.task.list({
      status: statusFilter.value,
      keyword: keyword.value,
      page: page.value,
      pageSize: PAGE_SIZE,
    })
    if (!response.success) {
      error.value = response.message || "获取任务列表失败"
      return
    }
    tasks.value = response.data.list
    total.value = response.data.total
    page.value = response.data.page
  } finally {
    loading.value = false
  }
}

const search = () => {
  keyword.value = keywordInput.value.trim()
  page.value = 1
  void loadTasks()
}

const resetSearch = () => {
  keywordInput.value = ""
  search()
}

const switchStatus = (next: StatusFilter) => {
  if (statusFilter.value === next) return
  statusFilter.value = next
  page.value = 1
  void loadTasks()
}

const changePage = (next: number) => {
  if (loading.value) return
  const target = Math.min(Math.max(1, next), totalPages.value)
  if (target === page.value) return
  page.value = target
  void loadTasks()
}

const isExpired = (task: TaskListItemInfo): boolean =>
  String(task.status) === "active" && task.expired

const statusText = (task: TaskListItemInfo): string => taskStatusLabel(task.status, isExpired(task))

const statusClass = (task: TaskListItemInfo): string =>
  taskStatusClass(task.status, isExpired(task))

const targetSummary = (task: TaskListItemInfo): string => {
  const names = (task.targets || []).map((target) => formatTaskTargetLabel(target))
  if (names.length === 0) return "未设置对象"
  return names.slice(0, 2).join("、") + (names.length > 2 ? " 等 " + names.length + " 个" : "")
}

const goTask = (task: TaskListItemInfo) => {
  void router.push("/tasks/" + task.id)
}

const openArchive = (task: TaskListItemInfo) => {
  archiveTarget.value = task
  archiveError.value = ""
  archiveOpen.value = true
}

const submitArchive = async () => {
  if (!archiveTarget.value || archiving.value) return
  archiving.value = true
  archiveError.value = ""
  try {
    const response = await API.core.task.archive(archiveTarget.value.id)
    if (!response.success) {
      archiveError.value = response.message || "归档任务失败"
      return
    }
    Toast.success("任务已归档")
    archiveOpen.value = false
    archiveTarget.value = null
    emitTaskUpdated()
    emitAdminTodoUpdated()
    await loadTasks()
  } finally {
    archiving.value = false
  }
}

onMounted(() => {
  void loadTasks()
})
</script>

<style scoped>
/* 只写布局；颜色字号走公共类。 */
.admin-toolbar {
  gap: 8px 16px;
  align-items: center;
}

.admin-title {
  display: flex;
  align-items: baseline;
  gap: 8px;
  flex-wrap: wrap;
}

.admin-title b {
  font-size: 15px;
  font-weight: var(--fw-bold);
  color: var(--ink);
}

.admin-actions {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 8px;
}

.filter-row {
  display: flex;
  align-items: center;
  gap: 8px 12px;
  flex-wrap: wrap;
  padding: 4px 0 12px;
}

.filter-grow {
  flex: 1 1 180px;
  min-width: 160px;
  max-width: 320px;
}

.filter-inp {
  height: 32px;
  font-size: 12px;
}

.admin-table-scroll {
  overflow-x: auto;
  min-width: 0;
}

.task-row {
  grid-template-columns: minmax(220px, 1.5fr) 88px minmax(120px, 1fr) 48px 124px 124px 64px 132px;
  height: 56px;
  min-width: 1000px;
  padding: 0 4px;
}

.task-main {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.task-title {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--ink);
  font-weight: var(--fw-medium);
}

.task-sub {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.task-cell {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--ink-3);
  font-size: 12px;
}

.task-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 6px;
  flex-wrap: nowrap;
}

.pager {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 12px;
  padding-top: 12px;
}

.dlg-form {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.dlg-hint {
  margin: 0;
  line-height: 1.7;
}

.admin-error {
  margin: 0;
  color: var(--bad);
  font-size: 12px;
  line-height: 1.6;
}

@media (max-width: 640px) {
  .admin-actions {
    margin-left: 0;
  }
}
</style>
