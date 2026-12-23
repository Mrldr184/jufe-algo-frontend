<template>
  <section class="page">
    <NoPermission
      v-if="forbidden && !loading"
      :description="errorText || '当前账号不是管理员，无法查看同步作业。'"
    />

    <template v-else>
      <PageHeader :crumbs="crumbs">
        <AppButton size="sm" :disabled="loading" data-testid="jobs-refresh" @click="refresh"
          >刷新</AppButton
        >
        <AppButton
          size="sm"
          variant="primary"
          :disabled="triggering"
          data-testid="jobs-trigger"
          @click="triggerJob"
        >
          {{ triggering ? "提交中…" : "手动触发同步" }}
        </AppButton>
      </PageHeader>

      <p v-if="triggerError" class="bad" data-testid="trigger-error">{{ triggerError }}</p>

      <div class="card">
        <div class="card-b">
          <form class="filters" data-testid="jobs-filters" @submit.prevent="applyUserFilter">
            <label class="fld">
              <span>状态</span>
              <select :value="query.status ?? ''" data-testid="jobs-status" @change="onStatus">
                <option value="">全部状态</option>
                <option value="QUEUED">排队中</option>
                <option value="RUNNING">执行中</option>
                <option value="SUCCEEDED">成功</option>
                <option value="FAILED">失败</option>
                <option value="EXPIRED">已过期</option>
              </select>
            </label>
            <label class="fld fld--user">
              <span>姓名或用户名</span>
              <input
                v-model="userDraft"
                type="text"
                placeholder="输入姓名或用户名，如 张三 / zhangsan"
                data-testid="jobs-user-id"
                spellcheck="false"
                autocomplete="off"
              />
            </label>
            <div class="acts">
              <AppButton
                size="sm"
                variant="primary"
                type="submit"
                :disabled="loading"
                data-testid="jobs-filter-apply"
              >
                筛选
              </AppButton>
              <AppButton
                size="sm"
                variant="ghost"
                type="button"
                :disabled="loading"
                data-testid="jobs-filter-reset"
                @click="resetFilters"
              >
                重置
              </AppButton>
            </div>
          </form>
          <p v-if="userFilterError" class="bad filter-error" data-testid="jobs-user-error">
            {{ userFilterError }}
          </p>
        </div>
      </div>

      <div class="card">
        <div class="card-b">
          <SyncJobsTable
            :rows="rows as unknown as Record<string, unknown>[]"
            :loading="loading"
            :error-text="errorText"
            @refresh="refresh"
            @detail="openDetail"
            @retry="retryJob"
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

    <SyncJobDetailPanel
      :open="detailOpen"
      :job="current"
      :polling="polling"
      :paused-by-hidden="pausedByHidden"
      :poll-error="pollError"
      @close="closeDetail"
      @refresh="refreshCurrent"
      @stop="stopPolling"
    />
  </section>
</template>

<script setup lang="ts">
/**
 * 后台爬虫/同步作业页（W3e-06）。
 *
 * 权限：仅管理员；403 走「无权限」五态（入口隐藏不等于权限）。
 * 触发是 POST → 202 + Retry-After；轮询按 Retry-After 走，终态自动停、页面隐藏暂停、可手动停。
 */
import { onMounted, ref } from "vue"
import { SyncJobDetailPanel, SyncJobsTable, useSyncJobs, type SyncJob } from "@/features/oj"
import AppButton from "@/shared/ui/AppButton.vue"
import NoPermission from "@/shared/ui/states/NoPermission.vue"
import CursorPager from "@/shared/ui/CursorPager.vue"
import { toast } from "@/shared/utils/toast"
import PageHeader from "@/shared/ui/PageHeader.vue"

const crumbs = [{ label: "后台", to: "/dashboard" }, { label: "同步作业" }]

const {
  query,
  rows,
  loading,
  errorText,
  forbidden,
  current,
  polling,
  pausedByHidden,
  pollError,
  hasNext,
  hasPrev,
  depth,
  load,
  refresh,
  applyQuery,
  goNext,
  goPrev,
  trigger,
  watchJob,
  stopPolling,
} = useSyncJobs()

const triggering = ref(false)
const triggerError = ref("")
const detailOpen = ref(false)

const userDraft = ref("")
const userFilterError = ref("")

const MAX_USER_FILTER_CHARS = 64
const hasControlChar = (value: string): boolean =>
  Array.from(value).some((char) => {
    const code = char.codePointAt(0) ?? 0
    return code <= 0x1f || code === 0x7f
  })

const onStatus = (event: Event): void => {
  const value = (event.target as HTMLSelectElement).value
  void applyQuery({ status: (value || undefined) as never })
}

/** 按姓名或用户名筛选；真正的匹配与权限由后端判定，这里只拦明显无效的长输入/控制字符。 */
const applyUserFilter = async (): Promise<void> => {
  const value = userDraft.value.trim()
  if ([...value].length > MAX_USER_FILTER_CHARS || hasControlChar(value)) {
    userFilterError.value = "姓名或用户名最多 64 个字符，且不能包含控制字符。"
    return
  }
  userFilterError.value = ""
  userDraft.value = value
  await applyQuery({ user: value || undefined, user_id: undefined })
}

const resetFilters = async (): Promise<void> => {
  userDraft.value = ""
  userFilterError.value = ""
  await applyQuery({ status: undefined, user: undefined, user_id: undefined })
}

const triggerJob = async (): Promise<void> => {
  if (triggering.value) return
  triggering.value = true
  triggerError.value = ""
  const message = await trigger("MANUAL")
  triggering.value = false
  if (message) {
    triggerError.value = message
    toast.error(message)
    return
  }
  toast.success("已开始同步")
}

const openDetail = async (job: SyncJob): Promise<void> => {
  detailOpen.value = true
  await watchJob(job)
}

const retryJob = async (job: SyncJob): Promise<void> => {
  triggering.value = true
  const message = await trigger("REBUILD", job.platform ?? null)
  triggering.value = false
  if (message) {
    toast.error(message)
    return
  }
  toast.success("已重新提交")
}

const refreshCurrent = async (): Promise<void> => {
  if (current.value) await watchJob(current.value)
  else await refresh()
}

const closeDetail = (): void => {
  stopPolling()
  detailOpen.value = false
}

onMounted(() => {
  void load()
})
</script>

<style scoped>
.filters {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 12px;
}
.fld {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 12px;
  color: var(--ink-2);
  min-width: 150px;
}
.fld--user {
  flex: 1 1 280px;
  max-width: 420px;
}
select,
input {
  height: 34px;
  padding: 0 10px;
  border: 1px solid var(--line);
  border-radius: var(--r-ctl);
  background: var(--card);
  color: var(--ink);
  font-family: var(--font);
  font-size: 13px;
}
input {
  font-family: var(--font);
  min-width: 0;
}
select:focus-visible,
input:focus-visible {
  outline: none;
  box-shadow: var(--focus-ring);
}
.acts {
  display: flex;
  gap: 8px;
}
.bad {
  margin: 0;
  color: var(--bad);
  font-size: 12px;
}
.filter-error {
  margin-top: 12px;
}
</style>
