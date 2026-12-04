<template>
  <div class="stack">
    <div class="strip admin-toolbar">
      <div class="admin-title">
        <b>名单导入</b>
        <span class="muted">教务行政班 / 选班班名单 · 预览差异后确认导入</span>
      </div>
      <div class="admin-actions">
        <AppButton size="sm" :disabled="batchLoading" @click="loadBatches">刷新</AppButton>
        <router-link class="link" to="/dashboard">← 后台首页</router-link>
      </div>
    </div>

    <section class="card">
      <div class="card-h">
        <div class="card-t">上传名单</div>
        <div class="card-s">.xlsx / .csv（UTF-8 或 GBK）· ≤5MB · ≤2000 行</div>
      </div>
      <div class="card-b">
        <div class="form-grid">
          <div class="fld">
            <span>名单类型 <em class="req">*</em></span>
            <div class="seg-tabs roster-kind">
              <button
                type="button"
                class="t"
                :class="{ on: kind === 'admin' }"
                @click="kind = 'admin'"
              >
                行政班
              </button>
              <button
                type="button"
                class="t"
                :class="{ on: kind === 'elective' }"
                @click="kind = 'elective'"
              >
                选班班
              </button>
            </div>
          </div>
          <label class="fld">
            <span>学期 <em class="req">*</em>（如 2026-1）</span>
            <input v-model="term" class="inp" type="text" maxlength="16" placeholder="2026-1" />
          </label>
          <div class="fld form-span">
            <span>名单文件 <em class="req">*</em></span>
            <div class="file-row">
              <input
                ref="fileInput"
                class="file-hidden"
                type="file"
                accept=".xlsx,.csv"
                @change="onFileChange"
              />
              <AppButton size="sm" @click="pickFile">选择文件</AppButton>
              <span class="file-name" :title="fileName">{{ fileName || "未选择文件" }}</span>
              <AppButton
                size="sm"
                variant="primary"
                :disabled="previewing || !file"
                @click="submitPreview"
              >
                {{ previewing ? "上传中…" : "上传并预览" }}
              </AppButton>
            </div>
          </div>
        </div>
        <p class="note">
          模板列：行政班 = 学号、姓名、学院、专业、行政班级、学期；选班班 =
          学号或姓名、选班班名称、学期。 学号重复会整批拒绝，请先修正文件。
        </p>
        <div class="template-row">
          <AppButton
            size="sm"
            variant="ghost"
            :disabled="downloadingTemplate"
            @click="downloadTemplate"
          >
            {{ downloadingTemplate ? "下载中…" : "下载当前类型模板（CSV）" }}
          </AppButton>
        </div>
        <p v-if="uploadError" class="admin-error">{{ uploadError }}</p>
      </div>
    </section>

    <section v-if="preview" class="card">
      <div class="card-h">
        <div class="card-t">差异预览</div>
        <div class="card-s">批次 #{{ preview.batchId }} · {{ preview.fileName }}</div>
        <div class="r">
          <AppButton size="sm" variant="primary" @click="openCommit">确认导入</AppButton>
        </div>
      </div>
      <div class="card-b">
        <div class="preview-metrics">
          <div class="m">
            <span>总行数</span><b class="num">{{ preview.total }}</b>
          </div>
          <div class="m">
            <span>新增</span><b class="num ok">{{ preview.added }}</b>
          </div>
          <div class="m">
            <span>变更</span><b class="num wait">{{ preview.updated }}</b>
          </div>
          <div class="m">
            <span>移除</span><b class="num bad">{{ preview.removed }}</b>
          </div>
          <div class="m">
            <span>学期 / 类型</span><b>{{ preview.term }} · {{ rosterKindLabel(preview.kind) }}</b>
          </div>
        </div>
        <p v-if="preview.duplicates.length > 0" class="admin-error">
          文件内重复学号行：{{ preview.duplicates.join("、") }}（该批次会被整批拒绝，请修正后重传）
        </p>

        <template v-if="preview.addedRows.length > 0">
          <div class="sub-h">新增（{{ preview.addedRows.length }}）</div>
          <div class="diff-table">
            <div class="tbl th diff-row">
              <span>行号</span><span>学号</span><span>姓名</span
              ><span class="diff-class">班级</span>
            </div>
            <div v-for="row in preview.addedRows" :key="'a' + row.rowNo" class="tbl diff-row">
              <span class="num">{{ row.rowNo }}</span>
              <span class="num">{{ row.studentId7 || row.studentId10 }}</span>
              <span class="name" :title="row.name">{{ row.name }}</span>
              <span class="diff-class" :title="row.className">{{ row.className }}</span>
            </div>
          </div>
        </template>

        <template v-if="preview.updatedRows.length > 0">
          <div class="sub-h">变更（{{ preview.updatedRows.length }}）</div>
          <div class="diff-table">
            <div class="tbl th diff-row">
              <span>行号</span><span>学号</span><span>姓名</span
              ><span class="diff-class">班级</span>
            </div>
            <div v-for="row in preview.updatedRows" :key="'u' + row.rowNo" class="tbl diff-row">
              <span class="num">{{ row.rowNo }}</span>
              <span class="num">{{ row.studentId7 || row.studentId10 }}</span>
              <span class="name" :title="row.name">{{ row.name }}</span>
              <span class="diff-class" :title="(row.oldClassName || '—') + ' → ' + row.className">
                {{ row.oldClassName || "—" }} → {{ row.className }}
              </span>
            </div>
          </div>
        </template>

        <template v-if="preview.removedRows.length > 0">
          <div class="sub-h">移除（{{ preview.removedRows.length }}）</div>
          <div class="diff-table">
            <div class="tbl th diff-row">
              <span>行号</span><span>学号</span><span>姓名</span
              ><span class="diff-class">原班级</span>
            </div>
            <div v-for="row in preview.removedRows" :key="'r' + row.rowNo" class="tbl diff-row">
              <span class="num">{{ row.rowNo }}</span>
              <span class="num">{{ row.studentId7 || row.studentId10 }}</span>
              <span class="name" :title="row.name">{{ row.name }}</span>
              <span class="diff-class" :title="row.className">{{ row.className || "—" }}</span>
            </div>
          </div>
        </template>
      </div>
    </section>

    <section class="card">
      <div class="card-h">
        <div class="card-t">导入记录</div>
        <div class="card-s">按状态筛选 · 失败批次计入后台待办</div>
        <div class="r">
          <span class="muted num">共 {{ total }} 批</span>
        </div>
      </div>
      <div class="card-b">
        <div class="batch-tabs">
          <div class="seg-tabs" role="tablist" aria-label="导入批次状态">
            <button
              v-for="tab in STATUS_TABS"
              :key="tab.key"
              type="button"
              class="t"
              :class="{ on: batchStatus === tab.key }"
              @click="switchBatchStatus(tab.key)"
            >
              {{ tab.label }}
            </button>
          </div>
          <span v-if="batchLoading" class="spin" aria-hidden="true"></span>
        </div>
        <ErrorState
          v-if="batchError"
          title="导入记录加载失败"
          :message="batchError"
          @retry="loadBatches"
        />
        <EmptyState
          v-else-if="!batchLoading && batches.length === 0"
          icon="inbox"
          title="还没有导入记录"
          description="上传名单并确认导入后，批次会记录在这里。"
        />
        <div v-else class="rows">
          <div v-for="batch in batches" :key="batch.id" class="row tall batch-row">
            <span class="grow batch-main">
              <span class="r1 batch-line">
                <span class="st" :class="rosterBatchStatusClass(batch.status)">{{
                  rosterBatchStatusLabel(batch.status)
                }}</span>
                <span class="batch-file" :title="batch.fileName">{{
                  batch.fileName || "未命名文件"
                }}</span>
                <span class="badge other">{{ rosterKindLabel(batch.kind) }}</span>
              </span>
              <span class="r2">
                <span class="num">{{ batch.term }}</span>
                <span class="num"
                  >总 {{ batch.totalRows }} · 新增 {{ batch.addedRows }} · 变更
                  {{ batch.updatedRows }} · 移除 {{ batch.removedRows }}</span
                >
                <span class="num">{{ formatAdminDateTime(batch.createdAt) }}</span>
              </span>
            </span>
            <span class="batch-actions">
              <AppButton
                v-if="batch.status === 'previewed'"
                size="sm"
                variant="primary"
                @click="openCommitBatch(batch)"
              >
                确认导入
              </AppButton>
              <span v-else-if="batch.status === 'committed'" class="muted num">已导入</span>
              <span v-else class="st bad">失败</span>
            </span>
          </div>
        </div>
        <div v-if="totalPages > 1" class="pager">
          <AppButton size="sm" :disabled="batchLoading || page <= 1" @click="changePage(page - 1)">
            上一页
          </AppButton>
          <span class="muted num">第 {{ page }} / {{ totalPages }} 页</span>
          <AppButton
            size="sm"
            :disabled="batchLoading || page >= totalPages"
            @click="changePage(page + 1)"
          >
            下一页
          </AppButton>
        </div>
      </div>
    </section>

    <!-- 确认导入 -->
    <AppModal
      :open="commitOpen"
      title="确认导入名单？"
      :subtitle="commitBatchId > 0 ? '批次 #' + commitBatchId : ''"
      @close="commitOpen = false"
    >
      <div class="dlg-form">
        <p class="dlg-hint">
          导入会在事务内：创建缺失班级、按名单类型更新对应用户的行政班 / 选班班外键、写入导入记录。
        </p>
        <label class="pin-row">
          <input v-model="markLeft" type="checkbox" :disabled="committing" />
          <span>把名单中消失且已认领的学生标记为「离校」</span>
        </label>
        <p class="note">
          不勾选时只把名单条目置 absent，不改用户账号状态；选班班批次消失只会清空选班班外键。
        </p>
        <p v-if="commitError" class="admin-error">{{ commitError }}</p>
      </div>
      <template #footer>
        <AppButton size="sm" :disabled="committing" @click="commitOpen = false">取消</AppButton>
        <AppButton size="sm" variant="primary" :disabled="committing" @click="submitCommit">
          {{ committing ? "导入中…" : "确认导入" }}
        </AppButton>
      </template>
    </AppModal>
  </div>
</template>

<script setup lang="ts">
/**
 * 名单导入（spec §5 / §11.2）：教务行政班 / 选班班名单上传 → 差异预览 → 确认导入（markLeft）
 * → 导入记录（状态筛选/分页）。仅管理员（路由 adminGuard + 后端 403）。
 */
import { computed, onMounted, ref } from "vue"
import API, {
  type RosterBatchItem,
  type RosterBatchStatus,
  type RosterKind,
  type RosterPreviewData,
} from "@/utils/api"
import Toast from "@/utils/toast"
import AppButton from "@/components/ui/AppButton.vue"
import AppModal from "@/components/ui/AppModal.vue"
import EmptyState from "@/components/states/EmptyState.vue"
import ErrorState from "@/components/states/ErrorState.vue"
import {
  emitAdminTodoUpdated,
  formatAdminDateTime,
  isValidTerm,
  rosterBatchStatusClass,
  rosterBatchStatusLabel,
  rosterKindLabel,
} from "@/utils/admin"

defineOptions({ name: "DashboardRoster" })

type BatchFilter = RosterBatchStatus | ""
const PAGE_SIZE = 10
const STATUS_TABS: Array<{ key: BatchFilter; label: string }> = [
  { key: "", label: "全部" },
  { key: "previewed", label: "待确认" },
  { key: "committed", label: "已导入" },
  { key: "failed", label: "失败" },
]

const fileInput = ref<HTMLInputElement | null>(null)
const file = ref<File | null>(null)
const fileName = computed(() => file.value?.name || "")
const kind = ref<RosterKind>("admin")
const term = ref("")
const previewing = ref(false)
const uploading = ref(false)
const uploadError = ref("")
const downloadingTemplate = ref(false)
const preview = ref<RosterPreviewData | null>(null)

const batches = ref<RosterBatchItem[]>([])
const total = ref(0)
const page = ref(1)
const batchStatus = ref<BatchFilter>("")
const batchLoading = ref(false)
const batchError = ref("")
const totalPages = computed(() => Math.max(1, Math.ceil(total.value / PAGE_SIZE)))

const commitOpen = ref(false)
const commitBatchId = ref(0)
const markLeft = ref(false)
const committing = ref(false)
const commitError = ref("")

const loadTerm = async () => {
  const response = await API.user.classes.list()
  if (response.success && response.data.term) term.value = response.data.term
}

const pickFile = () => {
  uploadError.value = ""
  fileInput.value?.click()
}

const onFileChange = (event: Event) => {
  const input = event.target as HTMLInputElement
  const selected = input.files?.[0] || null
  input.value = ""
  if (!selected) return
  const lower = selected.name.toLowerCase()
  if (!lower.endsWith(".xlsx") && !lower.endsWith(".csv")) {
    uploadError.value = "仅支持 .xlsx 或 .csv 文件"
    return
  }
  if (selected.size > 5 * 1024 * 1024) {
    uploadError.value = "文件不能超过 5MB"
    return
  }
  file.value = selected
  uploadError.value = ""
}

const submitPreview = async () => {
  if (!file.value || previewing.value) return
  uploadError.value = ""
  if (!isValidTerm(term.value)) {
    uploadError.value = "学期格式应为 2026-1"
    return
  }
  previewing.value = true
  try {
    const response = await API.admin.roster.preview(file.value, kind.value, term.value.trim())
    if (!response.success) {
      uploadError.value = response.message || "上传名单失败"
      return
    }
    preview.value = response.data
    Toast.success("名单已上传，请先核对差异再确认导入")
    await loadBatches()
  } finally {
    previewing.value = false
  }
}

const downloadTemplate = async () => {
  if (downloadingTemplate.value) return
  downloadingTemplate.value = true
  try {
    const response = await API.admin.roster.template(kind.value)
    Toast.stdResponse(response)
  } finally {
    downloadingTemplate.value = false
  }
}

const loadBatches = async () => {
  batchLoading.value = true
  batchError.value = ""
  try {
    const response = await API.admin.roster.batches({
      status: batchStatus.value,
      page: page.value,
      pageSize: PAGE_SIZE,
    })
    if (!response.success) {
      batchError.value = response.message || "获取导入记录失败"
      return
    }
    batches.value = response.data.list
    total.value = response.data.total
    page.value = response.data.page
  } finally {
    batchLoading.value = false
  }
}

const switchBatchStatus = (next: BatchFilter) => {
  if (batchStatus.value === next) return
  batchStatus.value = next
  page.value = 1
  void loadBatches()
}

const changePage = (next: number) => {
  if (batchLoading.value) return
  const target = Math.min(Math.max(1, next), totalPages.value)
  if (target === page.value) return
  page.value = target
  void loadBatches()
}

const openCommit = () => {
  if (!preview.value) return
  commitBatchId.value = preview.value.batchId
  markLeft.value = false
  commitError.value = ""
  commitOpen.value = true
}

const openCommitBatch = (batch: RosterBatchItem) => {
  commitBatchId.value = batch.id
  markLeft.value = false
  commitError.value = ""
  commitOpen.value = true
}

const submitCommit = async () => {
  if (!commitBatchId.value || committing.value) return
  committing.value = true
  commitError.value = ""
  try {
    const response = await API.admin.roster.commit({
      batchId: commitBatchId.value,
      markLeft: markLeft.value,
    })
    if (!response.success) {
      commitError.value = response.message || "确认导入失败"
      return
    }
    Toast.success(
      "导入成功：新增 " +
        response.data.added +
        " · 变更 " +
        response.data.updated +
        " · 移除 " +
        response.data.removed,
    )
    commitOpen.value = false
    preview.value = null
    file.value = null
    emitAdminTodoUpdated()
    await Promise.all([loadBatches(), loadTerm()])
  } finally {
    committing.value = false
  }
}

onMounted(async () => {
  await Promise.all([loadTerm(), loadBatches()])
})
</script>

<style scoped>
/* 只写布局；颜色字号走公共类与主题变量。 */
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

.form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.form-span {
  grid-column: 1 / -1;
}

.roster-kind {
  width: fit-content;
}

.file-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.file-hidden {
  display: none;
}

.file-name {
  min-width: 0;
  flex: 1 1 180px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12px;
  color: var(--ink-3);
}

.template-row {
  padding-top: 8px;
}

.admin-error {
  margin: 8px 0 0;
  color: var(--bad);
  font-size: 12px;
  line-height: 1.6;
}

.preview-metrics {
  display: flex;
  align-items: baseline;
  gap: 8px 24px;
  flex-wrap: wrap;
  padding: 4px 0 8px;
}

.preview-metrics .m {
  display: flex;
  align-items: baseline;
  gap: 4px;
  font-size: 12px;
  color: var(--ink-3);
}

.preview-metrics b {
  font-size: 16px;
  color: var(--ink);
}

.preview-metrics .ok {
  color: var(--ok);
}

.preview-metrics .wait {
  color: var(--warn);
}

.preview-metrics .bad {
  color: var(--bad);
}

.sub-h {
  font-size: 12px;
  font-weight: var(--fw-medium);
  color: var(--ink-2);
  padding: 12px 0 4px;
}

.diff-table {
  border: 1px solid var(--line-soft);
  border-radius: var(--r-ctl);
  overflow: hidden;
}

.diff-row {
  grid-template-columns: 56px 132px minmax(0, 1fr) minmax(0, 1.2fr);
  height: 36px;
  padding: 0 8px;
}

.diff-class {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.batch-tabs {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 0 8px;
}

.batch-row {
  gap: 12px;
}

.batch-main {
  display: block;
  min-width: 0;
}

.batch-line {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.batch-file {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: var(--fw-medium);
  color: var(--ink);
}

.batch-actions {
  flex: none;
  display: flex;
  align-items: center;
  gap: 8px;
}

.pager {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 12px;
  padding-top: 12px;
}

.req {
  color: var(--bad);
  font-style: normal;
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

.pin-row {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: var(--ink-2);
  cursor: pointer;
}

.pin-row input {
  width: 16px;
  height: 16px;
  accent-color: var(--accent);
}

@media (max-width: 1024px) {
  .grid2 {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 640px) {
  .form-grid {
    grid-template-columns: minmax(0, 1fr);
  }

  .admin-actions {
    margin-left: 0;
  }

  .diff-row {
    grid-template-columns: 44px 108px minmax(0, 1fr) minmax(0, 1fr);
  }
}
</style>
