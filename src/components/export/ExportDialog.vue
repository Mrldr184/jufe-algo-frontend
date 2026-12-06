<template>
  <AppModal
    :open="open"
    title="导出做题记录"
    :subtitle="scopeSubtitle"
    :width="560"
    @close="handleClose"
  >
    <div class="exp-body">
      <!-- 范围（只读一行，目标名只用于展示，请求只发 id） -->
      <div class="exp-row">
        <div class="exp-lb">范围</div>
        <div class="exp-val" :title="scopeLabel">{{ scopeLabel }}</div>
      </div>

      <!-- 格式：CSV（默认）/ TXT（Tab 分隔） -->
      <div v-if="allowFormat" class="exp-row">
        <div class="exp-lb">格式</div>
        <div class="seg-tabs" role="group" aria-label="导出格式">
          <button
            v-for="item in FORMAT_OPTIONS"
            :key="item.value"
            type="button"
            class="t"
            :class="{ on: format === item.value }"
            :aria-pressed="format === item.value"
            :disabled="requesting"
            @click="format = item.value"
          >
            {{ item.label }}
          </button>
        </div>
      </div>

      <!-- 平台：6 平台多选 chip，默认全选；力扣标注数据边界 -->
      <div class="exp-row">
        <div class="exp-lb">平台</div>
        <div class="exp-chips">
          <button
            v-for="platform in EXPORT_PLATFORMS"
            :key="platform"
            type="button"
            class="exp-chip"
            :class="{ on: selectedPlatforms.includes(platform) }"
            :aria-pressed="selectedPlatforms.includes(platform)"
            :disabled="requesting"
            @click="togglePlatform(platform)"
          >
            <span class="pdot" :data-platform="platform" aria-hidden="true"></span>
            <span>{{ getPlatformLabel(platform) }}</span>
            <span v-if="platform === 'LeetCode'" class="exp-chip-note">仅最近记录</span>
          </button>
        </div>
      </div>

      <!-- 时间范围：全部历史（默认）/ 近 30·90 天 / 近一年 / 自定义 -->
      <div class="exp-row">
        <div class="exp-lb">时间</div>
        <div class="exp-chips">
          <button
            v-for="item in EXPORT_TIME_RANGES"
            :key="item.value"
            type="button"
            class="exp-chip"
            :class="{ on: timeRange === item.value }"
            :aria-pressed="timeRange === item.value"
            :disabled="requesting"
            @click="selectTimeRange(item.value)"
          >
            {{ item.label }}
          </button>
        </div>
      </div>
      <div v-if="timeRange === 'custom'" class="exp-custom">
        <label class="fld exp-fld">
          <span>开始时间（北京时间）</span>
          <input
            v-model="customFromInput"
            class="inp"
            type="datetime-local"
            :disabled="requesting"
          />
        </label>
        <span class="exp-custom-sep">至</span>
        <label class="fld exp-fld">
          <span>结束时间（北京时间）</span>
          <input v-model="customToInput" class="inp" type="datetime-local" :disabled="requesting" />
        </label>
      </div>

      <!-- 仅 AC（默认导出全部状态） -->
      <label v-if="allowOnlyAc" class="exp-check">
        <input v-model="onlyAc" type="checkbox" :disabled="requesting" />
        <span>仅导出 AC 提交</span>
        <span class="muted">默认导出全部状态</span>
      </label>

      <!-- 完整性提示（04 第 7 轮：只放弹窗一行小字，不在文件里造假行） -->
      <p class="note">
        只包含本站已抓取到的真实记录；力扣仅最近 30 条（降级 15 条
        AC）；解绑/换绑、删除账号会清空历史。
      </p>
      <p v-if="isAsync" class="note">
        班级/队伍包为异步生成，提交后到「我的导出」下载（24
        小时内可重复下载）；大包建议在电脑上操作。
      </p>

      <!-- 错误警示条（413 / 409 / 429 / 403 / 断网等；不弹 Toast） -->
      <div v-if="warning" class="exp-warn" role="alert">
        <font-awesome-icon
          icon="fa-solid fa-circle-exclamation"
          class="exp-warn-ico"
          aria-hidden="true"
        />
        <span class="exp-warn-txt">{{ warning.message }}</span>
        <AppButton
          v-if="warning.kind === 'job-active'"
          size="sm"
          variant="ghost"
          @click="goMyExports"
        >
          去我的导出
        </AppButton>
        <span v-else-if="warning.kind === 'rate-limited'" class="exp-warn-wait num">
          {{ retryWaitLeftLabel }}
        </span>
      </div>
    </div>

    <template #footer>
      <AppButton :disabled="requesting" @click="handleClose">取消</AppButton>
      <AppButton variant="primary" :disabled="requesting || retryLeft > 0" @click="submit">
        {{ submitLabel }}
      </AppButton>
    </template>
  </AppModal>
</template>

<script setup lang="ts">
/**
 * 历史做题记录导出弹窗（03 §9.3 / 05 §4.3）。
 *
 * - 范围只读；格式 CSV/TXT；平台 6 多选（默认全选）；时间快捷（全部历史默认，
 *   自定义复用 task.ts 的北京时间互转）；仅 AC 默认关；完整性提示一行小字；
 * - 同步（self/user）：拿 Blob → triggerBrowserDownload → 成功 Toast → 关闭；
 * - 异步（class/team）：创建任务 → 成功 Toast（带去我的导出）→ 关闭；
 * - 错误用弹窗内警示条（413 超限 / 409 已有任务 / 429 限流倒计时 / 403 / 断网），
 *   只有成功才弹 Toast；请求中禁用按钮防重复点击；
 * - 不记住上次选项：每次打开都重置为 全部历史 / 全平台 / CSV / 全状态。
 */
import { computed, onBeforeUnmount, ref, watch } from "vue"
import { useRouter } from "vue-router"
import API from "@/utils/api"
import AppButton from "@/components/ui/AppButton.vue"
import AppModal from "@/components/ui/AppModal.vue"
import Toast from "@/utils/toast"
import { getPlatformLabel } from "@/utils/platform"
import {
  EXPORT_PLATFORMS,
  EXPORT_TIME_RANGES,
  exportTimeRangeSeconds,
  validateExportQuery,
  type ExportFormat,
  type ExportQuery,
  type ExportScope,
  type ExportTimeRange,
} from "@/utils/exportQuery"
import { shanghaiInputToSeconds } from "@/utils/task"

const props = withDefaults(
  defineProps<{
    open: boolean
    scope: ExportScope
    targetId?: number
    /** 仅展示：班级/队伍/学生名称（请求只发 id） */
    targetName?: string
    /** 是否允许「仅 AC」开关（默认 true） */
    allowOnlyAc?: boolean
    /** 是否允许格式选择（默认 true） */
    allowFormat?: boolean
  }>(),
  {
    targetId: 0,
    targetName: "",
    allowOnlyAc: true,
    allowFormat: true,
  },
)

const emit = defineEmits<{
  close: []
  submitted: [{ mode: "sync" | "async"; filename?: string; jobId?: string }]
}>()

type WarningKind = "too-large" | "job-active" | "rate-limited" | "failed"

interface DialogWarning {
  kind: WarningKind
  message: string
}

const FORMAT_OPTIONS: Array<{ value: ExportFormat; label: string }> = [
  { value: "csv", label: "CSV" },
  { value: "txt", label: "TXT（Tab 分隔）" },
]

/** 后端错误码 → 中文兜底文案（后端有 message 时优先用后端的，03 §6.5） */
const STATUS_FALLBACK: Record<number, string> = {
  400: "导出参数不合法，请检查筛选条件",
  403: "没有导出该范围数据的权限",
  404: "导出对象不存在或已失效",
  409: "已有导出任务正在生成，请稍后在「我的导出」查看",
  413: "本次导出超过单次上限（20 万行 / 300 人），请缩小时间范围或分平台导出",
  429: "导出过于频繁，请稍后再试",
  500: "导出失败，请稍后重试",
  // 与后端 exportUnavailable() 文案对齐（503 + 业务码 50000）
  503: "导出功能暂不可用，请稍后再试",
}

const router = useRouter()

const format = ref<ExportFormat>("csv")
const selectedPlatforms = ref<string[]>([...EXPORT_PLATFORMS])
const timeRange = ref<ExportTimeRange>("all")
const customFromInput = ref("")
const customToInput = ref("")
const onlyAc = ref(false)
const requesting = ref(false)
const warning = ref<DialogWarning | null>(null)
const retryLeft = ref(0)

let countdownTimer: ReturnType<typeof setInterval> | null = null

const isAsync = computed(() => props.scope === "class" || props.scope === "team")

const scopeSubtitle = computed(() =>
  isAsync.value ? "生成 ZIP，每人一个文件，24 小时内可下载" : "直接下载单个 CSV / TXT 文件",
)

const scopeLabel = computed(() => {
  const name = String(props.targetName || "").trim()
  if (props.scope === "self") return "我的记录"
  if (props.scope === "user") return name || "指定学生"
  if (props.scope === "class") return name || "当前班级"
  return name || "当前队伍"
})

const submitLabel = computed(() => (requesting.value ? "导出中…" : "开始导出"))

/** 429 等待时长文案：≥2 分钟按分钟取整，避免异步限流（Retry-After=3600）显示成「3600 秒」 */
const formatRetryWait = (seconds: number): string => {
  const value = Math.max(1, Math.floor(Number(seconds) || 0))
  if (value >= 120) return Math.ceil(value / 60) + " 分钟"
  return value + " 秒"
}

/** 警示条上的剩余等待时间（随倒计时刷新） */
const retryWaitLeftLabel = computed(() => formatRetryWait(retryLeft.value))

const stopCountdown = () => {
  if (countdownTimer) {
    clearInterval(countdownTimer)
    countdownTimer = null
  }
}

const startCountdown = (seconds: number) => {
  stopCountdown()
  retryLeft.value = Math.max(1, Math.floor(seconds))
  countdownTimer = setInterval(() => {
    retryLeft.value -= 1
    if (retryLeft.value <= 0) {
      retryLeft.value = 0
      stopCountdown()
    }
  }, 1000)
}

/** 每次打开重置（04 第 6 轮：不记住上次选项） */
const resetForm = () => {
  format.value = "csv"
  selectedPlatforms.value = [...EXPORT_PLATFORMS]
  timeRange.value = "all"
  customFromInput.value = ""
  customToInput.value = ""
  onlyAc.value = false
  warning.value = null
  requesting.value = false
  retryLeft.value = 0
  stopCountdown()
}

watch(
  () => props.open,
  (open) => {
    if (open) resetForm()
  },
  { immediate: true },
)

watch([() => props.scope, () => props.targetId], () => {
  if (props.open) resetForm()
})

const togglePlatform = (platform: string) => {
  if (requesting.value) return
  const picked = new Set(selectedPlatforms.value)
  if (picked.has(platform)) picked.delete(platform)
  else picked.add(platform)
  selectedPlatforms.value = EXPORT_PLATFORMS.filter((item) => picked.has(item))
}

const selectTimeRange = (value: ExportTimeRange) => {
  if (requesting.value) return
  timeRange.value = value
  warning.value = null
}

const buildQuery = (): ExportQuery => {
  const isCustom = timeRange.value === "custom"
  const range = isCustom
    ? { from: 0, to: 0 }
    : exportTimeRangeSeconds(timeRange.value, Math.floor(Date.now() / 1000))
  return {
    scope: props.scope,
    userId: props.scope === "user" ? Math.floor(Number(props.targetId) || 0) : undefined,
    targetId: isAsync.value ? Math.floor(Number(props.targetId) || 0) : undefined,
    from: isCustom ? shanghaiInputToSeconds(customFromInput.value) : range.from,
    to: isCustom ? shanghaiInputToSeconds(customToInput.value) : range.to,
    platforms: [...selectedPlatforms.value],
    onlyAc: onlyAc.value,
    format: format.value,
  }
}

/** 本地同构校验：自定义时间两个输入框都必填，其余交给 validateExportQuery */
const validateLocal = (query: ExportQuery): string => {
  if (timeRange.value === "custom") {
    if (Number(query.from) <= 0) return "请选择开始时间（北京时间）"
    if (Number(query.to) <= 0) return "请选择结束时间（北京时间）"
  }
  const result = validateExportQuery(query)
  return result.ok ? "" : result.message
}

const showFailure = (status: number, message: string, retryAfterSec = 0) => {
  const fallback = STATUS_FALLBACK[status] || "导出失败，请稍后重试"
  if (status === 429) {
    const seconds = retryAfterSec > 0 ? retryAfterSec : 60
    startCountdown(seconds)
    warning.value = {
      kind: "rate-limited",
      message: (message || fallback) + "（" + formatRetryWait(seconds) + "后可重试）",
    }
    return
  }
  if (status === 409) {
    warning.value = { kind: "job-active", message: message || fallback }
    return
  }
  if (status === 413) {
    warning.value = { kind: "too-large", message: message || fallback }
    return
  }
  warning.value = { kind: "failed", message: message || fallback }
}

const goMyExports = () => {
  emit("close")
  void router.push("/my-exports")
}

const handleClose = () => {
  if (requesting.value) return
  emit("close")
}

const submit = async () => {
  if (requesting.value) return
  if (retryLeft.value > 0) {
    warning.value = {
      kind: "rate-limited",
      message: "导出过于频繁，请 " + retryWaitLeftLabel.value + "后再试",
    }
    return
  }
  warning.value = null
  const query = buildQuery()
  const localError = validateLocal(query)
  if (localError) {
    warning.value = { kind: "failed", message: localError }
    return
  }

  requesting.value = true
  try {
    if (isAsync.value) {
      const response = await API.core.exportRecords.createJob(query)
      if (response.success) {
        Toast.success("已提交生成，请到「我的导出」查看（24 小时内可下载）")
        emit("submitted", { mode: "async", jobId: response.data.jobId })
        emit("close")
        // P2-7：Toast 没有 action，关闭后直接跳「我的导出」作为可执行动作（已在目标页则不重复跳）
        if (router.currentRoute.value.name !== "MyExports") {
          void router.push("/my-exports").catch(() => {})
        }
        return
      }
      showFailure(response.data.httpStatus, response.message, response.data.retryAfterSec)
      return
    }

    const response = await API.core.exportRecords.records(query)
    if (response.success) {
      const filename = response.data.filename || "导出文件"
      Toast.success(
        response.data.rows > 0
          ? "已开始下载 " + filename + "（" + response.data.rows + " 行）"
          : "已开始下载 " + filename,
      )
      emit("submitted", { mode: "sync", filename })
      emit("close")
      return
    }
    showFailure(response.data.httpStatus, response.message, response.data.retryAfterSec)
  } finally {
    requesting.value = false
  }
}

onBeforeUnmount(stopCountdown)
</script>

<style scoped>
/* 只补布局与新控件形状：颜色/字号走 theme.css token，公共类不重写视觉。 */
.exp-body {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.exp-row {
  display: flex;
  align-items: flex-start;
  gap: 12px;
}

.exp-lb {
  flex: 0 0 64px;
  font-size: 12px;
  line-height: 32px;
  color: var(--ink-3);
}

.exp-val {
  flex: 1;
  min-width: 0;
  font-size: 13px;
  line-height: 32px;
  color: var(--ink);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.exp-chips {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.exp-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 32px;
  padding: 0 12px;
  border: 1px solid var(--line);
  border-radius: var(--r-pill);
  background: var(--card);
  color: var(--ink-2);
  font-family: var(--font);
  font-size: 12px;
  cursor: pointer;
}

.exp-chip:hover:not(:disabled) {
  border-color: var(--accent);
  color: var(--ink);
}

.exp-chip.on {
  border-color: var(--accent);
  background: var(--accent-soft);
  color: var(--accent);
  font-weight: var(--fw-medium);
}

.exp-chip:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.exp-chip-note {
  color: var(--ink-3);
  font-size: 10px;
}

.exp-custom {
  display: flex;
  align-items: flex-end;
  gap: 8px;
  padding-left: 76px;
}

.exp-fld {
  flex: 1;
  min-width: 0;
}

.exp-custom-sep {
  flex: none;
  font-size: 12px;
  line-height: 40px;
  color: var(--ink-3);
}

.exp-check {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: var(--ink-2);
}

.exp-check input {
  margin: 0;
}

.exp-warn {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  border: 1px solid var(--bad);
  border-radius: var(--r-ctl);
  background: var(--bad-soft);
  color: var(--bad);
  font-size: 12px;
}

.exp-warn-ico {
  flex: none;
}

.exp-warn-txt {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}

.exp-warn-wait {
  flex: none;
  font-weight: var(--fw-medium);
}

@media (max-width: 640px) {
  .exp-lb {
    flex: 0 0 56px;
    line-height: 24px;
    padding-top: 4px;
  }

  .exp-val {
    line-height: 32px;
  }

  .exp-custom {
    flex-direction: column;
    align-items: stretch;
    gap: 8px;
    padding-left: 0;
  }

  .exp-custom-sep {
    display: none;
  }
}
</style>
