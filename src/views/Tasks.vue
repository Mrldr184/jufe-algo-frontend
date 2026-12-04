<template>
  <div class="stack">
    <!-- 顶部工具条：我收到的 / 我布置的 + 数据同步时间 + 新建任务 -->
    <div class="strip task-toolbar">
      <div class="seg-tabs" role="tablist" aria-label="任务范围">
        <button
          v-for="scope in visibleScopes"
          :key="scope.key"
          type="button"
          class="t"
          :class="{ on: activeScope === scope.key }"
          @click="switchScope(scope.key)"
        >
          {{ scope.label }}
          <span v-if="scope.key === 'mine' && taskBadge > 0" class="tab-badge num">{{
            taskBadge > 99 ? "99+" : taskBadge
          }}</span>
        </button>
      </div>
      <div class="m sync-info">
        <span>数据同步至</span>
        <b class="num">{{ syncText }}</b>
      </div>
      <div class="toolbar-actions">
        <AppButton
          v-if="activeScope === 'created'"
          size="sm"
          :disabled="listLoading"
          @click="loadCreated"
        >
          刷新
        </AppButton>
        <AppButton size="sm" variant="primary" @click="goCreate">新建任务</AppButton>
      </div>
    </div>

    <LoadingState v-if="initialLoading" title="任务列表" subtitle="正在加载任务与完成进度" />

    <section v-else class="card">
      <div class="card-h">
        <div class="card-t">{{ activeScope === "mine" ? "我收到的任务" : createdTitle }}</div>
        <div class="card-s hide-640">
          {{ activeScope === "mine" ? "别人布置给我 · 红点=未完成数" : createdSubtitle }}
        </div>
        <div class="r hide-640">
          <span class="muted num">{{ summaryText }}</span>
        </div>
      </div>
      <div class="card-b">
        <div class="list-tabs">
          <div
            class="seg-tabs"
            role="tablist"
            :aria-label="activeScope === 'mine' ? '完成状态' : '任务状态'"
          >
            <button
              v-for="tab in subTabs"
              :key="tab.key"
              type="button"
              class="t"
              :class="{ on: subTab === tab.key }"
              @click="switchSubTab(tab.key)"
            >
              {{ tab.label
              }}<span v-if="tab.count !== null" class="tab-count num">{{ tab.count }}</span>
            </button>
          </div>
        </div>

        <ErrorState
          v-if="listError"
          :title="activeScope === 'mine' ? '任务列表加载失败' : createdTitle + '加载失败'"
          :message="listError"
          @retry="retryList"
        />

        <template v-else>
          <EmptyState
            v-if="rows.length === 0"
            :icon="emptyIcon"
            :title="emptyTitle"
            :description="emptyDescription"
          >
            <AppButton
              v-if="activeScope === 'created' && subTab !== 'archived'"
              size="sm"
              variant="primary"
              @click="goCreate"
            >
              新建任务
            </AppButton>
            <AppButton
              v-else-if="activeScope === 'mine' && subTab === 'active'"
              size="sm"
              @click="switchSubTab('done')"
            >
              查看已完成
            </AppButton>
          </EmptyState>

          <div v-else class="rows">
            <router-link
              v-for="task in rows"
              :key="task.id"
              class="row tall task-row"
              :to="'/tasks/' + task.id"
            >
              <span class="grow task-main">
                <span class="r1 task-line">
                  <span class="st" :class="taskStatusClass(task.status, task.expired)">{{
                    taskStatusLabel(task.status, task.expired)
                  }}</span>
                  <span class="task-title" :title="task.title">{{ task.title }}</span>
                </span>
                <span class="r2 task-meta">
                  <span class="task-meta-left">
                    <span v-if="activeScope === 'mine' && task.creatorName" class="meta-item">
                      来自 {{ task.creatorName }}
                    </span>
                    <span v-else-if="activeScope === 'created'" class="meta-item">
                      {{ targetSummary(task) }}
                    </span>
                    <span class="meta-item">{{ task.itemCount }} 项</span>
                    <span class="meta-item hide-640" :title="windowText(task)">
                      {{ windowText(task) }}
                    </span>
                  </span>
                  <span class="task-meta-right num">
                    <template v-if="activeScope === 'mine' && task.myProgress">
                      {{ task.myProgress.doneItems }} / {{ task.myProgress.totalItems }}
                    </template>
                    <template v-else-if="activeScope === 'created'">
                      {{ task.targetCount }} 个对象
                    </template>
                  </span>
                </span>
              </span>
              <span class="task-side">
                <span
                  v-if="activeScope === 'mine' && task.myProgress"
                  class="task-progress"
                  :class="{ done: task.myProgress.done }"
                  :title="'完成 ' + task.myProgress.doneItems + ' / ' + task.myProgress.totalItems"
                >
                  <span class="bar" aria-hidden="true">
                    <i
                      :style="{
                        width:
                          taskProgressPercent(
                            task.myProgress.doneItems,
                            task.myProgress.totalItems,
                          ) + '%',
                      }"
                    ></i>
                  </span>
                  <span class="pct num"
                    >{{
                      taskProgressPercent(task.myProgress.doneItems, task.myProgress.totalItems)
                    }}%</span
                  >
                </span>
                <span class="due num" :title="'截止 ' + formatTaskDateTime(task.dueAt)">
                  {{ dueText(task) }}
                </span>
              </span>
            </router-link>
          </div>

          <div v-if="activeScope === 'created' && totalPages > 1" class="pager">
            <AppButton
              size="sm"
              :disabled="listLoading || createdPage <= 1"
              @click="changeCreatedPage(createdPage - 1)"
            >
              上一页
            </AppButton>
            <span class="muted num">第 {{ createdPage }} / {{ totalPages }} 页</span>
            <AppButton
              size="sm"
              :disabled="listLoading || createdPage >= totalPages"
              @click="changeCreatedPage(createdPage + 1)"
            >
              下一页
            </AppButton>
          </div>
        </template>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
/**
 * 任务列表（spec §8 / §11.2；v11 结构）。
 *
 * - 我收到的（scope=mine）：进行中 / 已完成 两个 Tab；一次取全量后前端切换，
 *   红点数字取 /task/badge（别人布置且未完成），数据同步时间取列表接口 dataSyncedAt；
 * - 我布置的/我创建的（scope=created，全部登录用户）：进行中 / 已归档，服务端分页；
 *   教师/助教/管理员=我布置的，学生/组长=我创建的（后端 mine 不含自建任务，故自建必须有此入口）；
 * - 新建入口对全部登录用户开放（学生建个人任务 / 组长建本队任务，矩阵由后端二次校验）。
 */
import { computed, onMounted, ref } from "vue"
import { useRouter } from "vue-router"
import API, { type TaskListItemInfo } from "@/utils/api"
import { useUserStore } from "@/stores/user"
import AppButton from "@/components/ui/AppButton.vue"
import EmptyState from "@/components/states/EmptyState.vue"
import ErrorState from "@/components/states/ErrorState.vue"
import LoadingState from "@/components/states/LoadingState.vue"
import {
  formatTaskDateTime,
  formatTaskShortDateTime,
  formatTaskSyncTime,
  formatTaskTargetLabel,
  taskProgressPercent,
  taskStatusClass,
  taskStatusLabel,
  TASK_PAGE_SIZE,
  TASK_TARGET_TYPE_LABELS,
} from "@/utils/task"

defineOptions({ name: "Tasks" })

type ScopeKey = "mine" | "created"
type MineTab = "active" | "done"
type CreatedTab = "active" | "archived"
type SubTab = MineTab | CreatedTab

const router = useRouter()
const userStore = useUserStore()
const isStaff = computed(() => userStore.isAdmin || userStore.isCoach || userStore.isTeacher)

const visibleScopes = computed<Array<{ key: ScopeKey; label: string }>>(() => {
  // scope=created 对所有登录用户开放：教师/助教/管理员=我布置的；学生/组长=我创建的
  return [
    { key: "mine", label: "我收到的" },
    { key: "created", label: isStaff.value ? "我布置的" : "我创建的" },
  ]
})

/** 我创建的卡头文案：教师/助教/管理员叫「我布置的任务」，学生/组长叫「我创建的任务」 */
const createdTitle = computed(() => (isStaff.value ? "我布置的任务" : "我创建的任务"))
const createdSubtitle = computed(() =>
  isStaff.value
    ? "含已归档 · 修改任务会归档旧任务并新建"
    : "含已归档 · 个人任务 / 组长本队任务 · 修改会归档旧任务并新建",
)
const createdEmptyTitle = computed(() => (isStaff.value ? "还没有布置过任务" : "还没有创建过任务"))
const createdEmptyDescription = computed(() =>
  isStaff.value
    ? "建一个任务：三类任务项、多对象、时间窗，系统自动判定 + 人工确认。"
    : "可以给自己建个人任务，组长还能给本队建任务；创建后可在详情里查看进度、修改或归档。",
)

const activeScope = ref<ScopeKey>("mine")
const subTab = ref<SubTab>("active")
const initialLoading = ref(true)
const listLoading = ref(false)
const listError = ref("")

/* ---------------- 我收到的：一次取全量后按完成状态分 Tab ---------------- */
const MINE_MAX_PAGES = 5
const mineTasks = ref<TaskListItemInfo[]>([])
const dataSyncedAt = ref(0)
const taskBadge = ref(0)

/* ---------------- 我布置的：服务端分页 + 状态筛选 ---------------- */
const createdTasks = ref<TaskListItemInfo[]>([])
const createdTotal = ref(0)
const createdPage = ref(1)
const createdStatus = ref<CreatedTab>("active")
const totalPages = computed(() => Math.max(1, Math.ceil(createdTotal.value / TASK_PAGE_SIZE)))

const syncText = computed(() => formatTaskSyncTime(dataSyncedAt.value))

const mineActiveTasks = computed(() => mineTasks.value.filter((task) => !task.myProgress?.done))
const mineDoneTasks = computed(() => mineTasks.value.filter((task) => task.myProgress?.done))

const subTabs = computed<Array<{ key: SubTab; label: string; count: number | null }>>(() => {
  if (activeScope.value === "mine") {
    return [
      { key: "active", label: "进行中", count: mineActiveTasks.value.length },
      { key: "done", label: "已完成", count: mineDoneTasks.value.length },
    ]
  }
  // 我布置的：服务端分页只拿到当前状态的 total，避免给出会误解的「已归档 0」
  return [
    { key: "active", label: "进行中", count: null },
    { key: "archived", label: "已归档", count: null },
  ]
})

const rows = computed<TaskListItemInfo[]>(() => {
  if (activeScope.value === "mine") {
    return subTab.value === "done" ? mineDoneTasks.value : mineActiveTasks.value
  }
  return createdTasks.value
})

const summaryText = computed(() => {
  if (activeScope.value === "mine") {
    return mineActiveTasks.value.length + " 项待完成 · " + mineDoneTasks.value.length + " 项已完成"
  }
  return "共 " + createdTotal.value + " 个任务"
})

const emptyIcon = computed(() => (subTab.value === "done" ? "trophy" : "inbox"))
const emptyTitle = computed(() => {
  if (activeScope.value === "mine") {
    return subTab.value === "done" ? "还没有已完成的任务" : "没有进行中的任务"
  }
  return subTab.value === "archived" ? "还没有归档任务" : createdEmptyTitle.value
})
const emptyDescription = computed(() => {
  if (activeScope.value === "mine") {
    return subTab.value === "done"
      ? "完成任务项后会自动进入这里；指定题布置前 AC 也算完成。"
      : taskBadge.value > 0
        ? "任务进度正在计算，请稍后刷新。"
        : "老师/助教/组长布置任务后会出现在这里；也可以自己新建个人任务。"
  }
  return subTab.value === "archived"
    ? "修改或手动归档的任务会以只读快照保留在这里。"
    : createdEmptyDescription.value
})

/** 我收到的任务：循环取页直到最后一页（单任务 ≤50 条/页，最多 5 页防异常） */
const loadMine = async () => {
  const all: TaskListItemInfo[] = []
  let synced = 0
  for (let page = 1; page <= MINE_MAX_PAGES; page += 1) {
    const response = await API.core.task.list({ scope: "mine", page, pageSize: 50 })
    if (!response.success) {
      listError.value = response.message || "获取任务列表失败"
      return
    }
    all.push(...response.data.list)
    synced = response.data.dataSyncedAt
    if (response.data.list.length < 50 || all.length >= response.data.total) break
  }
  mineTasks.value = all
  dataSyncedAt.value = synced
  listError.value = ""
}

/** 我布置的任务：服务端分页 */
const loadCreated = async () => {
  listLoading.value = true
  listError.value = ""
  try {
    const response = await API.core.task.list({
      scope: "created",
      status: createdStatus.value,
      page: createdPage.value,
      pageSize: TASK_PAGE_SIZE,
    })
    if (!response.success) {
      listError.value = response.message || "获取我布置的任务失败"
      return
    }
    createdTasks.value = response.data.list
    createdTotal.value = response.data.total
    createdPage.value = response.data.page
    dataSyncedAt.value = response.data.dataSyncedAt
  } finally {
    listLoading.value = false
  }
}

const loadTaskBadge = async () => {
  const response = await API.core.task.badge()
  if (response.success) taskBadge.value = Math.max(0, Math.floor(Number(response.data.count) || 0))
}

const retryList = () => {
  if (activeScope.value === "mine") void loadMine()
  else void loadCreated()
}

const switchScope = (scope: ScopeKey) => {
  if (activeScope.value === scope) return
  activeScope.value = scope
  subTab.value = "active"
  listError.value = ""
  if (scope === "mine") {
    initialLoading.value = true
    void loadMine().finally(() => {
      initialLoading.value = false
    })
  } else {
    createdStatus.value = "active"
    createdPage.value = 1
    void loadCreated()
  }
}

const switchSubTab = (tab: SubTab) => {
  if (subTab.value === tab) return
  subTab.value = tab
  if (activeScope.value === "created") {
    createdStatus.value = tab as CreatedTab
    createdPage.value = 1
    void loadCreated()
  }
}

const changeCreatedPage = (next: number) => {
  if (listLoading.value) return
  const target = Math.min(Math.max(1, next), totalPages.value)
  if (target === createdPage.value) return
  createdPage.value = target
  void loadCreated()
}

const goCreate = () => {
  void router.push("/tasks/new")
}

const targetSummary = (task: TaskListItemInfo): string => {
  const names = (task.targets || []).map((target) => formatTaskTargetLabel(target))
  if (names.length === 0) return "未设置对象"
  return names.slice(0, 2).join("、") + (names.length > 2 ? " 等 " + names.length + " 个对象" : "")
}

const windowText = (task: TaskListItemInfo): string =>
  formatTaskDateTime(task.startAt) + " — " + formatTaskDateTime(task.dueAt)

const dueText = (task: TaskListItemInfo): string => {
  if (task.status === "archived") return "已归档"
  if (task.expired) return "已过期"
  return "截止 " + formatTaskShortDateTime(task.dueAt)
}

/** 列表行里 target 类型文案（保留给后续扩展：任务类型提示） */
const targetTypeLabels = (task: TaskListItemInfo): string[] => {
  const types = Array.from(new Set((task.targets || []).map((target) => String(target.targetType))))
  return types.map(
    (type) => TASK_TARGET_TYPE_LABELS[type as keyof typeof TASK_TARGET_TYPE_LABELS] || "对象",
  )
}

onMounted(async () => {
  try {
    await Promise.all([loadMine(), loadTaskBadge()])
  } finally {
    initialLoading.value = false
  }
})
</script>

<style scoped>
/* 只补布局：工具条 / 任务行两行结构 / 进度条；颜色字号全部走公共类。 */
.task-toolbar {
  gap: 8px 16px;
}

.task-toolbar .m {
  display: flex;
  align-items: baseline;
  gap: 4px;
}

.sync-info {
  font-size: 12px;
  color: var(--ink-3);
}

.sync-info b {
  color: var(--ink-2);
  font-weight: var(--fw-num);
}

.toolbar-actions {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 8px;
}

.tab-badge {
  margin-left: 4px;
  min-width: 16px;
  height: 16px;
  padding: 0 4px;
  border-radius: var(--r-pill);
  background: var(--bad-soft);
  color: var(--bad);
  font-size: 10px;
  line-height: 16px;
  display: inline-block;
  text-align: center;
}

.list-tabs {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 4px 0 8px;
  flex-wrap: wrap;
}

.tab-count {
  margin-left: 4px;
  color: var(--ink-3);
  font-size: 11px;
  font-weight: var(--fw-num);
}

.seg-tabs .t.on .tab-count {
  color: var(--ink-2);
}

.task-row {
  gap: 12px;
}

.task-main {
  display: block;
  min-width: 0;
  color: inherit;
  text-decoration: none;
}

.task-line {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.task-line .st {
  flex: none;
}

.task-title {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: var(--fw-medium);
  color: var(--ink);
}

.task-row:hover .task-title {
  color: var(--accent);
}

.task-meta {
  justify-content: flex-start;
  gap: 8px;
}

.task-meta-left {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  overflow: hidden;
}

.meta-item {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  flex: none;
}

.meta-item:first-child {
  flex: 0 1 auto;
}

.task-meta-right {
  margin-left: auto;
  flex: none;
  color: var(--ink-3);
}

.task-side {
  flex: none;
  display: flex;
  align-items: center;
  gap: 12px;
  justify-content: flex-end;
}

.task-progress {
  display: flex;
  align-items: center;
  gap: 8px;
}

.task-progress .bar {
  width: 72px;
  height: 6px;
  border-radius: var(--r-pill);
  background: var(--card-3);
  overflow: hidden;
  display: block;
}

.task-progress .bar i {
  display: block;
  height: 100%;
  border-radius: var(--r-pill);
  background: var(--accent);
  transition: width 0.2s ease;
}

.task-progress.done .bar i {
  background: var(--ok);
}

.task-progress .pct {
  width: 36px;
  text-align: right;
  font-size: 11px;
  color: var(--ink-3);
}

.due {
  width: 112px;
  text-align: right;
  font-size: 11px;
  color: var(--ink-3);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.pager {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 12px;
  padding-top: 12px;
}

@media (max-width: 640px) {
  /* 优先级要压过 .task-toolbar .m 的 display:flex */
  .task-toolbar .sync-info {
    display: none;
  }

  .task-row {
    gap: 8px;
  }

  .task-side {
    flex-direction: column;
    align-items: flex-end;
    gap: 2px;
  }

  .task-progress .bar {
    width: 48px;
  }

  .due {
    width: auto;
    max-width: 112px;
  }

  .task-meta-left {
    gap: 4px;
  }
}
</style>
