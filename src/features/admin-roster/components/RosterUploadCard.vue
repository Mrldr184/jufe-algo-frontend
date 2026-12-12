<template>
  <section class="card">
    <div class="card-h">
      <div class="card-t">导入名单</div>
      <div class="card-s">
        支持 xlsx / csv，单文件不超过 5 MiB、2000 行；上传后立即导入，无需再确认
      </div>
    </div>
    <div class="card-b">
      <!-- 整份级失败（扩展名/大小/网络/模板）：一条可读错误 + 重试 -->
      <ErrorState
        v-if="uploadError && !rowFailure"
        :title="uploadErrorTitle"
        :message="uploadError"
        :data-error-code="uploadErrorCode"
        @retry="submit"
      />
      <!-- 行级失败（422）：按行列出，可复制，不再把整段塞进一句话 -->
      <div
        v-if="rowFailure"
        class="issues"
        data-testid="roster-import-errors"
        :data-error-code="uploadErrorCode"
        role="alert"
      >
        <p class="issues-title">{{ uploadErrorTitle }}（{{ rowFailure.count }} 处问题）</p>
        <ul class="issues-list">
          <li v-for="(issue, index) in rowFailure.issues" :key="index">
            <span v-if="issue.row !== null" class="issues-row">第 {{ issue.row }} 行</span>
            <span class="issues-msg">{{ issue.message }}</span>
          </li>
        </ul>
        <div class="acts">
          <AppButton
            size="sm"
            variant="ghost"
            data-testid="roster-import-copy"
            @click="copyFailure"
          >
            {{ copied ? "已复制" : "复制错误" }}
          </AppButton>
          <AppButton size="sm" data-testid="roster-import-retry" @click="submit">重试</AppButton>
        </div>
        <p v-if="copyHint" class="tips" data-testid="roster-import-copy-hint">{{ copyHint }}</p>
      </div>
      <ErrorState
        v-if="templateError"
        title="模板下载失败"
        :message="templateError"
        :data-error-code="templateErrorCode"
        @retry="download"
      />

      <div class="form-row">
        <label class="fld">
          <span>名单类型</span>
          <select v-model="kind" data-testid="roster-kind" :disabled="busy">
            <option value="ADMIN">行政班名单</option>
            <option value="ELECTIVE">选课班名单</option>
          </select>
        </label>

        <label class="fld">
          <span>名单来源</span>
          <select v-model="source" data-testid="roster-source" :disabled="busy">
            <option value="TEMPLATE">平台模板</option>
            <option value="JWC">教务处名单</option>
          </select>
        </label>

        <label class="fld grow">
          <span>名单文件</span>
          <span class="file-ctl">
            <input
              ref="fileInput"
              type="file"
              :accept="ROSTER_ACCEPT"
              data-testid="roster-file"
              :disabled="busy"
              @change="onPick"
            />
          </span>
        </label>

        <div class="acts">
          <AppButton size="sm" :disabled="busy" data-testid="download-template" @click="download">
            下载模板
          </AppButton>
          <AppButton
            size="sm"
            variant="primary"
            :disabled="busy || !file"
            data-testid="upload-roster"
            @click="submit"
          >
            {{ busy ? "导入中…" : "导入名单" }}
          </AppButton>
        </div>
      </div>

      <!-- 提示行放在字段行之外：选中文件 / 报错不再改变字段行高度，三列标签不会跳动 -->
      <p v-if="fileError" class="err" data-testid="roster-file-error">{{ fileError }}</p>
      <p v-else-if="fileHint" class="tips" data-testid="roster-file-hint">{{ fileHint }}</p>

      <div
        v-if="busy"
        class="progress"
        data-testid="roster-upload-progress"
        role="status"
        aria-live="polite"
      >
        <span class="progress-bar" aria-hidden="true"><span class="progress-in" /></span>
        <span class="progress-text">正在导入，已用时 {{ elapsedText }}</span>
        <AppButton size="sm" data-testid="roster-upload-cancel" @click="cancel">取消</AppButton>
      </div>
      <p v-if="busy && slow" class="tips" data-testid="roster-upload-slow">
        服务端还没返回：同一时刻只能跑一个导入 /
        清空，可能前面还有一个在排队。可以继续等，或取消后重试。
      </p>
      <p v-if="cancelledText" class="tips" data-testid="roster-upload-cancelled">
        {{ cancelledText }}
      </p>
      <p v-if="lastDurationText" class="tips" data-testid="roster-upload-duration">
        {{ lastDurationText }}
      </p>

      <p class="tips">{{ sourceHint }}</p>
      <p class="tips">同一份文件重复导入不会重复写学生；名单里没有出现的同学不会被移除。</p>

      <p class="hint-create">
        <span>只加一两个学生？</span>
        <AppButton
          size="sm"
          variant="ghost"
          data-testid="roster-create-hint"
          @click="$emit('create')"
        >
          直接新增
        </AppButton>
        <span class="tips-inline">单条新增不留导入日志，也不会自动建班。</span>
      </p>
    </div>
  </section>
</template>

<script setup lang="ts">
/**
 * 名单导入卡（上传即导入）。
 *
 * 前端只做大小与扩展名早校验；行数/表头/重复学号由后端整份校验（422 含文件名+行号）。
 * source=JWC 走教务处「班级名册」解析器（已实现）；解析不了时后端 422，按行展示原因。
 *
 * 上传体验：可取消（AbortController）＋已用时 ＋ 等待过久的排队提示 ＋ 失败明细按行渲染。
 * 取消不等于没写库：服务端可能已经提交，页面会刷新导入日志让管理员确认。
 */
import { computed, onBeforeUnmount, ref } from "vue"
import AppButton from "@/shared/ui/AppButton.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import {
  downloadRosterTemplate,
  uploadRoster,
  type RosterImport,
  type RosterKind,
  type RosterSource,
} from "../api"
import { parseRosterFailure } from "../rosterErrors"
import { checkRosterFile, formatFileSize, ROSTER_ACCEPT } from "@/shared/utils/rosterFile"
import { problemMessage, type Problem } from "@/shared/api/problem"

const emit = defineEmits<{
  imported: [item: RosterImport]
  failed: []
  forbidden: []
  templateDownloaded: []
  /** 取消/超时放弃后触发：页面刷新日志（服务端可能已经写完） */
  cancelled: []
  /** 引导到「新增学生」弹窗（只加一两个学生） */
  create: []
}>()

/** 等超过这个时间就提示「可能排在别人的导入后面」（后端导入锁无超时） */
const SLOW_HINT_MS = 15_000
/** 用时刷新间隔：100ms 足够读，也不至于刷爆渲染 */
const TICK_MS = 100

const kind = ref<RosterKind>("ADMIN")
const source = ref<RosterSource>("TEMPLATE")
const file = ref<File | null>(null)
const fileInput = ref<HTMLInputElement | null>(null)
const fileError = ref("")
const fileHint = ref("")
const busy = ref(false)
const slow = ref(false)
const elapsedMs = ref(0)
const lastDurationText = ref("")
const cancelledText = ref("")
const copied = ref(false)
const copyHint = ref("")
const uploadError = ref("")
const uploadErrorCode = ref("")
const uploadErrorTitle = ref("导入失败")
const templateError = ref("")
const templateErrorCode = ref("")

let controller: AbortController | null = null
let startedAt = 0
let ticker: ReturnType<typeof setInterval> | null = null

/** 行级失败明细（能定位到行号才按行渲染，否则退回整段 ErrorState） */
const rowFailure = computed(() => {
  const parsed = parseRosterFailure(uploadError.value)
  return parsed.hasRows ? parsed : null
})

const sourceHint = computed(() =>
  source.value === "JWC"
    ? "教务处「班级名册」导出（.xlsx）：按表头名识别学号 / 姓名 / 班级；表头对不上时按行给原因。"
    : "平台模板：学号、姓名、学院、专业、班级；学号列建议设为文本格式。",
)

const elapsedText = computed(() => {
  const seconds = elapsedMs.value / 1000
  return seconds < 10 ? seconds.toFixed(1) + " 秒" : Math.round(seconds) + " 秒"
})

const errorTitle = (problem: Problem): string => {
  if (problem.code === "CSRF_FAILED") return "安全校验失败"
  switch (problem.status) {
    case 400:
      return "文件无法解析"
    case 403:
      return "没有权限"
    case 413:
      return "文件超过 5 MiB"
    case 415:
      return "文件格式不支持"
    case 422:
      return "名单内容有误"
    default:
      return "导入失败"
  }
}

const stopTicker = (): void => {
  if (ticker !== null) {
    clearInterval(ticker)
    ticker = null
  }
}

const startTicker = (): void => {
  stopTicker()
  startedAt = Date.now()
  elapsedMs.value = 0
  slow.value = false
  ticker = setInterval(() => {
    elapsedMs.value = Date.now() - startedAt
    if (elapsedMs.value >= SLOW_HINT_MS) slow.value = true
  }, TICK_MS)
}

onBeforeUnmount(() => {
  stopTicker()
  controller?.abort()
})

const onPick = (event: Event): void => {
  const picked = (event.target as HTMLInputElement).files?.[0] ?? null
  fileError.value = ""
  fileHint.value = ""
  file.value = null
  if (!picked) return
  const check = checkRosterFile(picked)
  if (!check.ok) {
    fileError.value = check.error
    return
  }
  file.value = picked
  fileHint.value = picked.name + " · " + formatFileSize(picked.size)
}

const resetOutcome = (): void => {
  uploadError.value = ""
  uploadErrorCode.value = ""
  copied.value = false
  copyHint.value = ""
  cancelledText.value = ""
  lastDurationText.value = ""
}

const submit = async (): Promise<void> => {
  if (busy.value || !file.value) return
  resetOutcome()
  const target = file.value
  const abort = new AbortController()
  controller = abort
  busy.value = true
  startTicker()
  const result = await uploadRoster(kind.value, source.value, target, abort.signal)
  stopTicker()
  controller = null
  busy.value = false
  slow.value = false
  if (result.aborted) {
    cancelledText.value = "已取消本次导入。服务端可能已经把它执行完，请刷新下方导入日志确认。"
    emit("cancelled")
    return
  }
  lastDurationText.value = "本次请求耗时 " + elapsedText.value + "。"
  if (result.problem) {
    if (result.problem.status === 403 && result.problem.code !== "CSRF_FAILED") {
      emit("forbidden")
      return
    }
    uploadErrorTitle.value = errorTitle(result.problem)
    uploadErrorCode.value = result.problem.code
    uploadError.value = problemMessage(result.problem)
    emit("failed")
    return
  }
  if (result.data) {
    emit("imported", result.data)
    // 清空选择，避免重复点导入同一个文件
    file.value = null
    fileHint.value = ""
    if (fileInput.value) fileInput.value.value = ""
  }
}

const cancel = (): void => {
  controller?.abort()
}

const copyFailure = async (): Promise<void> => {
  const text = rowFailure.value?.raw ?? uploadError.value
  if (!text) return
  copyHint.value = ""
  try {
    // 非安全上下文 / 无权限时 clipboard 不存在或写入被拒：不谎报已复制
    if (!navigator.clipboard?.writeText) throw new Error("clipboard unavailable")
    await navigator.clipboard.writeText(text)
    copied.value = true
  } catch {
    copied.value = false
    copyHint.value = "当前浏览器不允许自动复制，可直接选中上面的错误文本复制。"
  }
}

const download = async (): Promise<void> => {
  templateError.value = ""
  templateErrorCode.value = ""
  const result = await downloadRosterTemplate(kind.value)
  if (result.problem) {
    templateErrorCode.value = result.problem.code
    templateError.value = problemMessage(result.problem)
    return
  }
  emit("templateDownloaded")
}
</script>

<style scoped>
.card-b {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
}
/* 表单行：与全局列表行 .row（44px + 分隔线）区分开，避免撞名导致控件被压线 */
.form-row {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 12px;
  min-width: 0;
}
.fld {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 12px;
  color: var(--ink-2);
  min-width: 160px;
}
.fld.grow {
  flex: 1;
  min-width: 240px;
}
/* 三种控件统一 34px 高：标签顶边、控件底边才会齐 */
select,
.file-ctl {
  box-sizing: border-box;
  height: 34px;
  padding: 0 10px;
  border: 1px solid var(--line);
  border-radius: var(--r-ctl);
  background: var(--card);
  color: var(--ink);
  font-family: var(--font);
  font-size: 13px;
}
select {
  min-width: 0;
}
.file-ctl {
  display: flex;
  align-items: center;
  min-width: 0;
  overflow: hidden;
}
input[type="file"] {
  min-width: 0;
  width: 100%;
  padding: 0;
  border: 0;
  background: transparent;
  font-family: var(--font);
  font-size: 12px;
  color: var(--ink-2);
}
.acts {
  display: flex;
  gap: 8px;
}
.err {
  margin: 0;
  color: var(--bad);
  font-size: 12px;
  font-style: normal;
}
.tips {
  margin: 0;
  font-size: 12px;
  color: var(--ink-3);
}
.tips-inline {
  font-size: 12px;
  color: var(--ink-3);
}
.hint-create {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
  margin: 0;
  font-size: 12px;
  color: var(--ink-3);
}
.issues {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 12px;
  border: 1px solid var(--bad);
  border-radius: var(--r-ctl);
  background: var(--card-2);
}
.issues-title {
  margin: 0;
  font-size: 13px;
  font-weight: var(--fw-medium);
  color: var(--bad);
}
.issues-list {
  margin: 0;
  padding-left: 18px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 12px;
  color: var(--ink-2);
  overflow-wrap: anywhere;
}
.issues-row {
  margin-right: 6px;
  color: var(--bad);
  font-variant-numeric: tabular-nums;
}
.progress {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: var(--ink-2);
}
.progress-bar {
  position: relative;
  flex: 1;
  min-width: 96px;
  height: 6px;
  border-radius: 999px;
  background: var(--card-2);
  overflow: hidden;
}
.progress-in {
  position: absolute;
  top: 0;
  bottom: 0;
  left: -40%;
  width: 40%;
  border-radius: inherit;
  background: var(--accent);
  animation: roster-progress 1.2s ease-in-out infinite;
}
.progress-text {
  font-variant-numeric: tabular-nums;
}
@keyframes roster-progress {
  0% {
    left: -40%;
  }
  100% {
    left: 100%;
  }
}
@media (max-width: 640px) {
  .fld,
  .fld.grow {
    min-width: 100%;
  }
}
</style>
