<template>
  <section class="page">
    <NoPermission
      v-if="forbidden && !loading"
      title="没有导出权限"
      :description="errorText || '当前账号无权查看导出任务。'"
    >
      <AppButton size="sm" variant="primary" @click="goHome">返回首页</AppButton>
      <AppButton size="sm" @click="retryLoad">重新加载</AppButton>
    </NoPermission>

    <template v-else>
      <PageHeader :crumbs="crumbs">
        <AppButton size="sm" :disabled="loading" data-testid="exports-refresh" @click="retryLoad">
          刷新
        </AppButton>
        <AppButton size="sm" variant="primary" data-testid="exports-new" @click="dialogOpen = true">
          新建导出
        </AppButton>
      </PageHeader>

      <div v-if="pollHint" class="card" data-testid="poll-hint">
        <div class="card-b hint-row">
          <span
            class="pulse"
            :class="{ paused: pausedByHidden || pollTimedOut }"
            aria-hidden="true"
          ></span>
          <span class="meta-text">{{ pollHint }}</span>
        </div>
      </div>

      <ErrorState
        v-if="errorText && rows.length"
        title="导出任务刷新失败"
        :message="errorText"
        @retry="retryLoad"
      />

      <div class="card">
        <div class="card-h">
          <div class="card-t">导出任务</div>
          <div class="card-s">
            异步生成：同一时间只允许 1 个进行中任务；文件生成后保留 24 小时，过期需重新导出
          </div>
        </div>
        <div class="card-b">
          <LoadingState
            v-if="!initialized || (loading && !rows.length)"
            title="正在读取导出任务"
            :height="120"
          />
          <ErrorState
            v-else-if="errorText && !rows.length"
            title="导出任务加载失败"
            :message="errorText"
            @retry="retryLoad"
          />
          <EmptyState
            v-else-if="!rows.length"
            title="还没有导出任务"
            description="在班级详情或排行榜点「导出」，也可以在这里新建一次导出"
            icon="inbox"
          >
            <AppButton size="sm" data-testid="empty-new" @click="dialogOpen = true">
              新建导出
            </AppButton>
          </EmptyState>

          <template v-else>
            <AppTable
              :columns="columns"
              :rows="rows as unknown as Record<string, unknown>[]"
              :row-key="(row) => String(row.id ?? '')"
              :loading="false"
            >
              <template #cell-target="{ row }">
                <div class="target">
                  <span class="target-type cell-main">{{
                    exportTargetTypeText(row.target_type)
                  }}</span>
                  <LongText
                    class="target-name cell-sub mono"
                    :text="exportTargetDetail(row.target_type, row.target_id)"
                    :title="String(row.target_id ?? '')"
                  />
                  <span
                    class="cell-sub only-640"
                    :class="
                      noticeOf(row)
                        ? noticeOf(row)?.tone === 'bad'
                          ? 'text-danger'
                          : 'tone-warn'
                        : ''
                    "
                  >
                    {{ statusInfo(row).text
                    }}<template v-if="noticeOf(row)"> · {{ noticeOf(row)?.text }}</template>
                  </span>
                </div>
              </template>

              <template #cell-format="{ row }">
                {{ exportFormatText(row.format) }}
              </template>

              <template #cell-status="{ row }">
                <div class="status-cell">
                  <span
                    class="st"
                    :class="statusInfo(row).tone"
                    data-testid="export-status"
                    :data-status="jobOf(row).status"
                    >{{ statusInfo(row).text }}</span
                  >
                  <p
                    v-if="noticeOf(row)"
                    class="row-note meta-text"
                    :class="noticeOf(row)?.tone === 'bad' ? 'text-danger' : 'tone-warn'"
                    data-testid="row-notice"
                  >
                    {{ noticeOf(row)?.text }}
                  </p>
                </div>
              </template>

              <template #cell-rows="{ row }">
                <span class="num">{{ exportMetricText(jobOf(row), row.rows) }}</span>
              </template>

              <template #cell-students="{ row }">
                <span class="num">{{ exportMetricText(jobOf(row), row.students) }}</span>
              </template>

              <template #cell-bytes="{ row }">
                <span class="num">{{ exportBytesText(jobOf(row), row.bytes) }}</span>
              </template>

              <template #cell-created="{ row }">
                <span class="muted">{{ formatExportTime(row.created_at) }}</span>
              </template>

              <template #cell-finished="{ row }">
                <span class="muted">{{ formatExportTime(row.finished_at) }}</span>
              </template>

              <template #cell-expires="{ row }">
                <span class="muted">{{ formatExportTime(row.expires_at) }}</span>
              </template>

              <template #cell-actions="{ row }">
                <div class="row-acts">
                  <AppButton
                    v-if="canDownload(jobOf(row))"
                    size="sm"
                    variant="primary"
                    :disabled="Boolean(downloading[String(row.id)])"
                    data-testid="download"
                    @click="runDownload(jobOf(row))"
                  >
                    {{ downloading[String(row.id)] ? "下载中…" : "下载" }}
                  </AppButton>
                  <AppButton
                    v-else-if="expiredOf(jobOf(row))"
                    size="sm"
                    disabled
                    data-testid="download-expired"
                  >
                    已过期
                  </AppButton>
                  <AppButton v-else-if="blockedOf(jobOf(row))" size="sm" disabled>
                    不可下载
                  </AppButton>
                  <span v-else-if="isActiveExportJob(jobOf(row))" class="muted">生成中…</span>
                  <span
                    v-else-if="jobOf(row).status === 'FAILED'"
                    class="muted"
                    :title="jobOf(row).error_code ?? ''"
                  >
                    生成失败
                  </span>
                  <span v-else class="muted">不可下载</span>
                </div>
              </template>
            </AppTable>

            <div v-if="hasMore" class="more">
              <AppButton
                size="sm"
                :disabled="loadingMore"
                data-testid="exports-more"
                @click="loadMore"
              >
                {{ loadingMore ? "加载中…" : "加载更多" }}
              </AppButton>
            </div>
          </template>
        </div>
      </div>
    </template>

    <ExportDialog :open="dialogOpen" @close="dialogOpen = false" @created="onCreated" />
  </section>
</template>

<script setup lang="ts">
/**
 * 我的导出页（路由 /me/exports）。
 *
 * - 列表：我的导出任务（游标「加载更多」），目标/格式/状态/行数/学生数/字节/时间
 * - 轮询：QUEUED/RUNNING 自动刷新（3s，页面隐藏暂停，2 分钟超时提示）
 * - 下载：仅 downloadable；409=尚未完成继续轮询、410=已过期禁用、404=行级错误
 */
import { computed, onMounted, ref } from "vue"
import { useRouter } from "vue-router"
import {
  ExportDialog,
  exportBytesText,
  exportFormatText,
  exportMetricText,
  exportStatusDisplay,
  exportTargetDetail,
  exportTargetTypeText,
  formatExportTime,
  isActiveExportJob,
  useExportJobs,
  type ExportJob,
  type ExportNotice,
} from "@/features/exports"
import AppButton from "@/shared/ui/AppButton.vue"
import AppTable, { type TableColumn } from "@/shared/ui/AppTable.vue"
import LongText from "@/shared/ui/states/LongText.vue"
import EmptyState from "@/shared/ui/states/EmptyState.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import LoadingState from "@/shared/ui/states/LoadingState.vue"
import NoPermission from "@/shared/ui/states/NoPermission.vue"
import { toast } from "@/shared/utils/toast"
import PageHeader from "@/shared/ui/PageHeader.vue"

const crumbs = [{ label: "我的导出" }]

const router = useRouter()

const {
  rows,
  loading,
  loadingMore,
  errorText,
  forbidden,
  notices,
  polling,
  pausedByHidden,
  pollTimedOut,
  pollError,
  activeCount,
  hasMore,
  refresh,
  loadMore,
  download,
  expiredOf,
  blockedOf,
  canDownload,
} = useExportJobs()

const initialized = ref(false)
const dialogOpen = ref(false)
const downloading = ref<Record<string, true>>({})

const columns: TableColumn[] = [
  { key: "target", title: "目标", primary: true },
  { key: "format", title: "格式", hide: "640" },
  { key: "status", title: "状态", width: "88px", hide: "640" },
  { key: "rows", title: "行数", align: "right", width: "72px", hide: "640" },
  { key: "students", title: "学生数", align: "right", width: "80px", hide: "640" },
  { key: "bytes", title: "字节", align: "right", width: "88px", hide: "640" },
  { key: "created", title: "创建时间", width: "132px", hide: "640" },
  { key: "finished", title: "完成时间", width: "132px", hide: "640" },
  { key: "expires", title: "过期时间", width: "132px", hide: "640" },
  { key: "actions", title: "操作", align: "right", width: "72px" },
]

const jobOf = (row: Record<string, unknown>): ExportJob => row as unknown as ExportJob

const statusInfo = (row: Record<string, unknown>) =>
  exportStatusDisplay(jobOf(row), expiredOf(jobOf(row)))

const noticeOf = (row: Record<string, unknown>): ExportNotice | null =>
  notices.value[jobOf(row).id] ?? null

const pollHint = computed(() => {
  if (pollError.value) return pollError.value
  if (!polling.value && activeCount.value === 0) return ""
  if (pausedByHidden.value) {
    return "页面隐藏，自动刷新已暂停（" + activeCount.value + " 个任务进行中）"
  }
  if (activeCount.value > 0) {
    return "每 3 秒自动刷新（" + activeCount.value + " 个任务进行中）"
  }
  return ""
})

const retryLoad = async (): Promise<void> => {
  await refresh()
  initialized.value = true
}

const onCreated = (): void => {
  dialogOpen.value = false
  void retryLoad()
}

const runDownload = async (job: ExportJob): Promise<void> => {
  if (downloading.value[job.id]) return
  downloading.value = { ...downloading.value, [job.id]: true }
  const started = await download(job)
  const next = { ...downloading.value }
  delete next[job.id]
  downloading.value = next
  if (started) toast.success("已开始下载")
}

const goHome = (): void => {
  void router.push("/")
}

onMounted(() => {
  void retryLoad()
})
</script>

<style scoped>
.hint-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding-top: 12px;
}
.target {
  display: flex;
  align-items: center;
  gap: 8px;
  max-width: 260px;
  min-width: 0;
}
.target-type {
  flex: none;
}
.status-cell {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  padding: 4px 0;
}
.row-note {
  margin: 0;
  white-space: normal;
}
.row-acts {
  display: flex;
  justify-content: flex-end;
  gap: 4px;
}
.more {
  display: flex;
  justify-content: center;
  padding-top: 12px;
}
@media (max-width: 640px) {
  .target {
    flex-wrap: wrap;
  }
  .target .cell-sub.only-640 {
    flex-basis: 100%;
  }
}
</style>
