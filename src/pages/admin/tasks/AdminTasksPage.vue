<template>
  <section class="page">
    <NoPermission
      v-if="forbidden"
      title="没有访问权限"
      description="只有管理员可以进入任务管理页。"
    />

    <template v-else>
      <PageHeader :crumbs="crumbs">
        <AppButton size="sm" :disabled="loading" data-testid="admin-task-refresh" @click="refresh">
          刷新
        </AppButton>
      </PageHeader>

      <div class="card">
        <div class="card-b toolbar">
          <div class="seg-tabs" role="group" aria-label="任务状态筛选">
            <button
              class="t"
              :class="{ on: status === 'ALL' }"
              type="button"
              data-testid="admin-tab-all"
              @click="setStatus('ALL')"
            >
              全部
            </button>
            <button
              class="t"
              :class="{ on: status === 'ACTIVE' }"
              type="button"
              data-testid="admin-tab-active"
              @click="setStatus('ACTIVE')"
            >
              进行中
            </button>
            <button
              class="t"
              :class="{ on: status === 'ARCHIVED' }"
              type="button"
              data-testid="admin-tab-archived"
              @click="setStatus('ARCHIVED')"
            >
              已归档
            </button>
          </div>

          <label class="fld">
            <span>创建者 ID（可留空）</span>
            <input
              v-model="creatorDraft"
              maxlength="64"
              placeholder="按创建者过滤"
              data-testid="admin-task-creator"
              @keyup.enter="applyCreator"
            />
          </label>
          <AppButton size="sm" data-testid="admin-task-filter" @click="applyCreator">
            筛选
          </AppButton>

          <span class="sync" data-testid="admin-task-sync-at">
            数据同步至
            {{ dataSyncedAt ? formatTaskDateTime(dataSyncedAt) : "——（暂无成功同步）" }}
          </span>
        </div>
      </div>

      <div class="card">
        <div class="card-b">
          <TaskTable
            admin
            :rows="rows"
            :loading="loading"
            :error-text="errorText"
            empty-title="没有匹配的作业/任务"
            empty-description="调整状态/创建者筛选，或等待任务创建"
            @refresh="refresh"
            @view="goDetail"
            @archive="openArchive"
          />
          <CursorPager
            :has-prev="hasPrev"
            :has-next="hasNext"
            :depth="depth"
            :disabled="loading"
            @prev="goPrev"
            @next="goNext"
          />
        </div>
      </div>
    </template>

    <ConfirmDialog
      :open="archiveOpen"
      title="归档作业/任务"
      :message="'确定归档「' + (archiveTarget?.title ?? '') + '」吗？归档后不可再修改。'"
      confirm-text="确认归档"
      danger
      :busy="archiveBusy"
      @confirm="confirmArchive"
      @cancel="closeArchive"
    />
  </section>
</template>

<script setup lang="ts">
/**
 * 后台任务管理（A09 / 08 §2.11-4）。
 *
 * 全部任务列表（status=ALL 含归档）、创建者过滤、对象列；管理员可归档 ACTIVE 任务。
 * 查看统计走详情页（同页统计卡）；403 走 NoPermission 五态。
 */
import { onMounted, ref } from "vue"
import { useRouter } from "vue-router"
import AppButton from "@/shared/ui/AppButton.vue"
import CursorPager from "@/shared/ui/CursorPager.vue"
import ConfirmDialog from "@/shared/ui/ConfirmDialog.vue"
import NoPermission from "@/shared/ui/states/NoPermission.vue"
import { toast } from "@/shared/utils/toast"
import {
  TaskTable,
  archiveTask,
  emitTaskBadgeUpdated,
  formatTaskDateTime,
  useTasks,
  type Task,
  type TaskStatusFilter,
} from "@/features/task"
import PageHeader from "@/shared/ui/PageHeader.vue"

const crumbs = [{ label: "后台", to: "/dashboard" }, { label: "作业/任务管理" }]

const router = useRouter()
const {
  status,
  rows,
  dataSyncedAt,
  loading,
  errorText,
  forbidden,
  hasNext,
  hasPrev,
  depth,
  load,
  refresh,
  applyStatus,
  applyCreatorId,
  goNext,
  goPrev,
} = useTasks({ initialStatus: "ALL", initialScope: "all", adminMode: true })

const creatorDraft = ref("")
const archiveOpen = ref(false)
const archiveTarget = ref<Task | null>(null)
const archiveBusy = ref(false)

const setStatus = (next: string): void => {
  void applyStatus(next as TaskStatusFilter)
}

const applyCreator = (): void => {
  void applyCreatorId(creatorDraft.value.trim())
}

const goDetail = (task: Task): void => {
  void router.push("/tasks/" + task.id)
}

const openArchive = (task: Task): void => {
  archiveTarget.value = task
  archiveOpen.value = true
}

const closeArchive = (): void => {
  if (archiveBusy.value) return
  archiveOpen.value = false
  archiveTarget.value = null
}

const confirmArchive = async (): Promise<void> => {
  const target = archiveTarget.value
  if (!target || archiveBusy.value) return
  archiveBusy.value = true
  const result = await archiveTask(target.id)
  archiveBusy.value = false
  if (result.problem) {
    toast.error(
      result.problem.code === "FAILED_PRECONDITION"
        ? "任务已归档或状态不允许归档"
        : "归档失败，请稍后重试",
    )
    return
  }
  archiveOpen.value = false
  archiveTarget.value = null
  emitTaskBadgeUpdated()
  toast.success("已归档")
  await refresh()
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
.sync {
  margin-left: 8px;
  font-variant-numeric: tabular-nums;
}
.card {
  border: 1px solid var(--line);
  border-radius: var(--r-card);
  background: var(--card);
}
.card-b {
  padding: 16px;
}
.toolbar {
  display: flex;
  align-items: flex-end;
  gap: 16px;
  flex-wrap: wrap;
}
.fld {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 12px;
  color: var(--ink-2);
  min-width: 220px;
}
input {
  height: 34px;
  padding: 0 10px;
  border: 1px solid var(--line);
  border-radius: var(--r-ctl);
  background: var(--card);
  color: var(--ink);
  font-family: var(--mono);
  font-size: 12px;
}
</style>
