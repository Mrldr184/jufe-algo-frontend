<template>
  <div class="stack">
    <section class="card">
      <div class="card-h">
        <div class="card-t">我的导出</div>
        <div class="card-s hide-640">只显示 24 小时内的任务 · 仅本人可见</div>
        <div class="r">
          <span v-if="pollingActive" class="spin" aria-hidden="true"></span>
          <span class="muted num">共 {{ jobs.length }} 条</span>
          <AppButton size="sm" :disabled="loading" @click="loadJobs(false)">刷新</AppButton>
        </div>
      </div>
      <div class="card-b">
        <div v-if="actionError" class="exp-action-warn" role="alert">{{ actionError }}</div>

        <ErrorState
          v-if="error"
          title="导出记录加载失败"
          :message="error"
          @retry="loadJobs(false)"
        />
        <LoadingState
          v-else-if="loading && jobs.length === 0"
          title="导出记录"
          subtitle="正在加载任务列表"
        />
        <EmptyState
          v-else-if="!loading && jobs.length === 0"
          icon="inbox"
          title="还没有导出记录"
          description="在个人主页、班级或团队详情里发起导出后，任务会出现在这里；生成完成后 24 小时内可重复下载。"
        >
          <AppButton size="sm" variant="primary" @click="loadJobs(false)">刷新看看</AppButton>
        </EmptyState>

        <template v-else>
          <!-- 桌面表格（宽内容在卡内横向滚动） -->
          <div class="exp-scroll">
            <div class="tbl th exp-row">
              <span>目标</span>
              <span>格式</span>
              <span>状态</span>
              <span class="num">规模</span>
              <span class="num">大小</span>
              <span class="num">创建时间</span>
              <span>过期</span>
              <span class="exp-actions-h">操作</span>
            </div>
            <div v-for="job in jobs" :key="job.jobId" class="tbl exp-row">
              <span class="exp-target">
                <span class="exp-name" :title="targetTitle(job)">{{ targetName(job) }}</span>
                <span class="badge other exp-scope">{{ scopeLabel(job.scope) }}</span>
              </span>
              <span>{{ formatLabel(job.format) }}</span>
              <span>
                <span class="st" :class="statusOf(job).tone">{{ statusOf(job).label }}</span>
              </span>
              <span class="num">{{ sizeText(job) }}</span>
              <span class="num">{{ formatBytes(job.bytes) }}</span>
              <span class="num">{{ formatTaskDateTime(job.createdAt) }}</span>
              <span class="exp-expire">{{ expireText(job) }}</span>
              <span class="exp-actions">
                <AppButton
                  v-if="canDownload(job)"
                  size="sm"
                  variant="primary"
                  :disabled="downloadingId === job.jobId"
                  @click="download(job)"
                >
                  {{ downloadingId === job.jobId ? "下载中…" : "下载" }}
                </AppButton>
                <AppButton v-else-if="canRetry(job)" size="sm" @click="openRetry(job)">
                  重新导出
                </AppButton>
                <span v-else class="muted">{{ pendingText(job) }}</span>
              </span>
            </div>
          </div>

          <!-- ≤640 卡片列表 -->
          <div class="exp-cards">
            <div v-for="job in jobs" :key="'c-' + job.jobId" class="exp-card">
              <div class="exp-card-top">
                <span class="exp-card-name" :title="targetTitle(job)">{{ targetName(job) }}</span>
                <span class="st" :class="statusOf(job).tone">{{ statusOf(job).label }}</span>
              </div>
              <div class="exp-card-meta">
                <span>{{ scopeLabel(job.scope) }} · {{ formatLabel(job.format) }}</span>
                <span class="num">{{ formatTaskDateTime(job.createdAt) }}</span>
              </div>
              <div v-if="job.status === 'success'" class="exp-card-meta">
                <span class="num">{{ sizeText(job) }}</span>
                <span class="num">{{ formatBytes(job.bytes) }}</span>
              </div>
              <p v-if="job.status === 'failed'" class="exp-card-err" :title="job.errorMessage">
                {{ job.errorMessage || "生成失败，请重新导出" }}
              </p>
              <div class="exp-card-foot">
                <span class="muted">{{ expireText(job) }}</span>
                <AppButton
                  v-if="canDownload(job)"
                  size="sm"
                  variant="primary"
                  :disabled="downloadingId === job.jobId"
                  @click="download(job)"
                >
                  {{ downloadingId === job.jobId ? "下载中…" : "下载" }}
                </AppButton>
                <AppButton v-else-if="canRetry(job)" size="sm" @click="openRetry(job)">
                  重新导出
                </AppButton>
                <span v-else class="muted">{{ pendingText(job) }}</span>
              </div>
            </div>
          </div>
        </template>
      </div>
    </section>

    <ExportDialog
      :open="dialog.open"
      :scope="dialog.scope"
      :target-id="dialog.targetId"
      :target-name="dialog.targetName"
      @close="dialog.open = false"
      @submitted="loadJobs(false)"
    />
  </div>
</template>

<script setup lang="ts">
/**
 * 我的导出（下载中心，03 §9.4 / 05 §4.3）。
 *
 * - 数据：GET /core/export/jobs（24h 内、仅发起人，最多 20~50 条）；
 * - 存在 queued/running 时 3~5 秒轮询（这里 4s），页面隐藏暂停、终态停止；
 * - 下载：GET /core/export/job/file 取 Blob 后触发浏览器下载；404 置「已过期」；
 * - 五态：空态 EmptyState / 加载 LoadingState / 错误 ErrorState（卡内重试）；
 * - 错误不弹 Toast：加载错误走 ErrorState，下载错误走卡内警示条；成功才 Toast。
 */
import { computed, onBeforeUnmount, onMounted, ref } from "vue"
import API, { type ExportJobInfo, type ExportScope } from "@/utils/api"
import AppButton from "@/components/ui/AppButton.vue"
import EmptyState from "@/components/states/EmptyState.vue"
import ErrorState from "@/components/states/ErrorState.vue"
import LoadingState from "@/components/states/LoadingState.vue"
import ExportDialog from "@/components/export/ExportDialog.vue"
import Toast from "@/utils/toast"
import {
  EXPORT_SCOPE_LABELS,
  fallbackFilename,
  formatBytes,
  formatExportStatus,
} from "@/utils/exportQuery"
import { formatTaskDateTime } from "@/utils/task"

/** 轮询间隔：设计稿要求 3~5 秒（03 §16 第 1 轮） */
const POLL_INTERVAL_MS = 4000
/** 倒计时刷新间隔：只影响「剩余 xx 小时」文案，1 分钟足够 */
const CLOCK_INTERVAL_MS = 60000

const jobs = ref<ExportJobInfo[]>([])
const loading = ref(true)
const error = ref("")
const actionError = ref("")
const expiredIds = ref<Set<string>>(new Set())
const downloadingId = ref("")
const pollingActive = ref(false)
const nowSeconds = ref(Math.floor(Date.now() / 1000))

const dialog = ref<{
  open: boolean
  scope: ExportScope
  targetId: number
  targetName: string
}>({ open: false, scope: "class", targetId: 0, targetName: "" })

let pollTimer: ReturnType<typeof setInterval> | null = null
let clockTimer: ReturnType<typeof setInterval> | null = null
let inflight = false

const hasActive = computed(() =>
  jobs.value.some((job) => job.status === "queued" || job.status === "running"),
)

const isExpired = (job: ExportJobInfo): boolean =>
  expiredIds.value.has(job.jobId) || (job.expiresAt > 0 && job.expiresAt <= nowSeconds.value)

const statusOf = (job: ExportJobInfo) => formatExportStatus(job.status, isExpired(job))

const scopeLabel = (scope: unknown): string =>
  EXPORT_SCOPE_LABELS[String(scope || "") as ExportScope] || "导出"

const formatLabel = (format: unknown): string => (String(format) === "txt" ? "TXT" : "CSV")

const targetName = (job: ExportJobInfo): string =>
  String(job.targetName || "").trim() || scopeLabel(job.scope)

const targetTitle = (job: ExportJobInfo): string =>
  targetName(job) + " · " + scopeLabel(job.scope) + " · " + formatLabel(job.format)

const sizeText = (job: ExportJobInfo): string =>
  job.status === "success" ? job.rows + " 行 · " + job.students + " 人" : "—"

const pendingText = (job: ExportJobInfo): string =>
  job.status === "queued" ? "排队中…" : job.status === "running" ? "生成中…" : "—"

const canDownload = (job: ExportJobInfo): boolean => job.status === "success" && !isExpired(job)

const canRetry = (job: ExportJobInfo): boolean =>
  job.status === "failed" || (job.status === "success" && isExpired(job))

const expireText = (job: ExportJobInfo): string => {
  if (isExpired(job)) return "已过期"
  if (job.status !== "success" || job.expiresAt <= 0) return "—"
  const left = Math.max(0, job.expiresAt - nowSeconds.value)
  const hours = Math.floor(left / 3600)
  const minutes = Math.floor((left % 3600) / 60)
  if (hours > 0) return "剩余 " + hours + " 小时 " + minutes + " 分"
  return "剩余 " + Math.max(1, minutes) + " 分"
}

const stopPolling = () => {
  if (pollTimer) {
    clearInterval(pollTimer)
    pollTimer = null
  }
  pollingActive.value = false
}

const startPolling = () => {
  if (pollTimer) return
  pollTimer = setInterval(() => {
    if (typeof document !== "undefined" && document.hidden) return
    void loadJobs(true)
  }, POLL_INTERVAL_MS)
  pollingActive.value = true
}

/** 有 queued/running 才轮询；页面隐藏时暂停（03 §9.4） */
const syncPolling = () => {
  const hidden = typeof document !== "undefined" && document.hidden
  if (hasActive.value && !hidden) startPolling()
  else stopPolling()
}

const loadJobs = async (silent = false) => {
  if (inflight) return
  inflight = true
  loading.value = true
  if (!silent) {
    error.value = ""
    actionError.value = ""
  }
  try {
    const response = await API.core.exportRecords.jobs(20)
    if (response.success) {
      jobs.value = response.data.list
      error.value = ""
    } else if (!silent) {
      error.value = response.message || "加载导出记录失败"
    }
  } finally {
    inflight = false
    loading.value = false
    syncPolling()
  }
}

const download = async (job: ExportJobInfo) => {
  if (downloadingId.value) return
  downloadingId.value = job.jobId
  actionError.value = ""
  try {
    const scope: ExportScope = job.scope === "team" ? "team" : "class"
    const fallback = fallbackFilename(scope, job.format, new Date())
    const response = await API.core.exportRecords.downloadJob(job.jobId, fallback)
    if (response.success) {
      Toast.success("已开始下载 " + response.data.filename)
      return
    }
    if (response.data.httpStatus === 404) {
      const next = new Set(expiredIds.value)
      next.add(job.jobId)
      expiredIds.value = next
      actionError.value = "导出文件不存在或已过期"
      return
    }
    if (response.data.httpStatus === 409) {
      actionError.value = response.message || "文件还没生成好，请稍后刷新"
      void loadJobs(true)
      return
    }
    actionError.value = response.message || "下载导出文件失败"
  } finally {
    downloadingId.value = ""
  }
}

const openRetry = (job: ExportJobInfo) => {
  const scope: ExportScope = job.scope === "team" || job.targetType === "team" ? "team" : "class"
  dialog.value = {
    open: true,
    scope,
    targetId: job.targetId,
    targetName: job.targetName,
  }
}

const onVisibilityChange = () => {
  if (document.hidden) {
    stopPolling()
    return
  }
  nowSeconds.value = Math.floor(Date.now() / 1000)
  void loadJobs(true)
}

onMounted(() => {
  void loadJobs(false)
  clockTimer = setInterval(() => {
    nowSeconds.value = Math.floor(Date.now() / 1000)
  }, CLOCK_INTERVAL_MS)
  document.addEventListener("visibilitychange", onVisibilityChange)
})

onBeforeUnmount(() => {
  stopPolling()
  if (clockTimer) {
    clearInterval(clockTimer)
    clockTimer = null
  }
  document.removeEventListener("visibilitychange", onVisibilityChange)
})
</script>

<style scoped>
/* 只补布局：桌面表格列宽 / ≤640 卡片；视觉走公共类与主题变量。 */
.exp-action-warn {
  margin: 0 0 12px;
  padding: 8px 12px;
  border: 1px solid var(--bad);
  border-radius: var(--r-ctl);
  background: var(--bad-soft);
  color: var(--bad);
  font-size: 12px;
  overflow-wrap: anywhere;
}

.exp-scroll {
  overflow-x: auto;
  -webkit-overflow-scrolling: touch;
}

.exp-row {
  grid-template-columns: minmax(200px, 1.4fr) 64px 80px 120px 84px 132px 96px 112px;
  min-width: 1020px;
  height: 48px;
  padding: 0 4px;
}

.exp-row.th {
  height: 34px;
}

.exp-target {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.exp-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.exp-scope {
  flex: none;
}

.exp-expire {
  color: var(--ink-3);
  font-size: 12px;
  white-space: nowrap;
}

.exp-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
}

.exp-actions-h {
  text-align: right;
}

.exp-cards {
  display: none;
}

@media (max-width: 640px) {
  .exp-scroll {
    display: none;
  }

  .exp-cards {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .exp-card {
    display: flex;
    flex-direction: column;
    gap: 8px;
    min-width: 0;
    padding: 12px;
    border: 1px solid var(--line-soft);
    border-radius: var(--r-ctl);
  }

  .exp-card-top {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
  }

  .exp-card-name {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 13px;
    font-weight: var(--fw-medium);
    color: var(--ink);
  }

  .exp-card-meta {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    font-size: 12px;
    color: var(--ink-3);
    overflow-wrap: anywhere;
  }

  .exp-card-err {
    margin: 0;
    font-size: 12px;
    line-height: 18px;
    color: var(--bad);
    overflow-wrap: anywhere;
  }

  .exp-card-foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    min-height: 32px;
  }
}
</style>
