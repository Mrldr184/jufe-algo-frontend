<template>
  <div class="stack">
    <div class="strip admin-toolbar">
      <div class="admin-title">
        <b>名单导入</b>
        <span class="muted">上传行政班 / 选班班名单 → 进入预览页核对差异 → 确认导入</span>
      </div>
      <div class="admin-actions">
        <AppButton size="sm" :disabled="batchLoading" @click="loadBatches">刷新</AppButton>
      </div>
    </div>

    <section class="card">
      <div class="card-h">
        <div class="card-t">上传名单</div>
        <div class="card-s">.xlsx / .csv · ≤5MB · ≤2000 行</div>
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
          模板列：行政班 = 学号、姓名、学院、专业、行政班级；选班班 =
          学号、姓名、选班班名称（学号可为空时按行政班名单姓名唯一匹配）。学号重复会整批拒绝。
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

    <section class="card">
      <div class="card-h">
        <div class="card-t">导入记录</div>
        <div class="card-s">按状态 / 类型筛选 · 失败批次计入待办</div>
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
          <span class="batch-kind-lb">类型</span>
          <div class="seg-tabs" role="tablist" aria-label="名单类型">
            <button
              v-for="tab in KIND_TABS"
              :key="tab.key"
              type="button"
              class="t"
              :class="{ on: batchKind === tab.key }"
              @click="switchBatchKind(tab.key)"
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
          <div
            v-for="batch in batches"
            :id="'roster-batch-' + batch.id"
            :key="batch.id"
            class="row tall batch-row"
            :class="{ highlight: highlightRowId === batch.id }"
          >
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
                <span class="num"
                  >总 {{ batch.totalRows }} · 新增 {{ batch.addedRows }} · 变更
                  {{ batch.updatedRows }}</span
                >
                <span class="num">{{ formatAdminDateTime(batch.createdAt) }}</span>
              </span>
            </span>
            <span class="batch-actions">
              <AppButton
                v-if="batch.status === 'previewed'"
                size="sm"
                variant="primary"
                @click="openPreview(batch)"
              >
                确认导入
              </AppButton>
              <AppButton
                v-else-if="batch.status === 'committed'"
                size="sm"
                @click="openPreview(batch)"
              >
                查看
              </AppButton>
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
  </div>
</template>

<script setup lang="ts">
/**
 * 名单导入 · 列表页（11 F-5 / 5.4）：
 * - 上传卡（kind + 文件 + 模板下载，v1 无学期）→ 成功后直接进入 /dashboard/roster/:batchId 预览页；
 * - 导入记录列表：状态页签 + 分页；previewed 可进预览页确认，committed 可进预览页只读回看；
 * - ?highlight=<batchId>：确认导入返回后重置「全部 / 第 1 页」并滚动高亮 3 秒，随后清掉 query。
 * 预览/确认/离开拦截都在 RosterPreview.vue，本页不再持有预览状态。
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue"
import { useRoute, useRouter } from "vue-router"
import API, { type RosterBatchItem, type RosterBatchStatus, type RosterKind } from "@/utils/api"
import Toast from "@/utils/toast"
import AppButton from "@/components/ui/AppButton.vue"
import EmptyState from "@/components/states/EmptyState.vue"
import ErrorState from "@/components/states/ErrorState.vue"
import {
  formatAdminDateTime,
  rosterBatchStatusClass,
  rosterBatchStatusLabel,
  rosterKindLabel,
} from "@/utils/admin"

defineOptions({ name: "DashboardRoster" })

type BatchFilter = RosterBatchStatus | ""
type BatchKindFilter = RosterKind | ""
const PAGE_SIZE = 10
const STATUS_TABS: Array<{ key: BatchFilter; label: string }> = [
  { key: "", label: "全部" },
  { key: "previewed", label: "待确认" },
  { key: "committed", label: "已导入" },
  { key: "failed", label: "失败" },
]
const KIND_TABS: Array<{ key: BatchKindFilter; label: string }> = [
  { key: "", label: "全部" },
  { key: "admin", label: "行政班" },
  { key: "elective", label: "选班班" },
]

const route = useRoute()
const router = useRouter()

const fileInput = ref<HTMLInputElement | null>(null)
const file = ref<File | null>(null)
const fileName = computed(() => file.value?.name || "")
const kind = ref<RosterKind>("admin")
const previewing = ref(false)
const uploadError = ref("")
const downloadingTemplate = ref(false)

const batches = ref<RosterBatchItem[]>([])
const total = ref(0)
const page = ref(1)
const batchStatus = ref<BatchFilter>("")
const batchKind = ref<BatchKindFilter>("")
const batchLoading = ref(false)
const batchError = ref("")
const totalPages = computed(() => Math.max(1, Math.ceil(total.value / PAGE_SIZE)))

const highlightRowId = ref(0)
let highlightTimer = 0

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
  previewing.value = true
  try {
    const response = await API.admin.roster.preview(file.value, kind.value)
    if (!response.success) {
      uploadError.value = response.message || "上传名单失败"
      return
    }
    const batchId = Number(response.data.batchId) || 0
    if (batchId <= 0) {
      uploadError.value = "上传成功但未拿到批次号，请刷新导入记录后从列表进入预览"
      await loadBatches()
      return
    }
    file.value = null
    Toast.success("名单已上传，正在打开差异预览")
    await router.push({
      name: "DashboardRosterPreview",
      params: { batchId: String(batchId) },
    })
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
      kind: batchKind.value,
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

/** 类型筛选：与状态页签、分页组合；切换时回到第 1 页并重算 total */
const switchBatchKind = (next: BatchKindFilter) => {
  if (batchKind.value === next) return
  batchKind.value = next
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

const openPreview = (batch: RosterBatchItem) => {
  void router.push({
    name: "DashboardRosterPreview",
    params: { batchId: String(batch.id) },
  })
}

/** 确认导入返回后的高亮：重置筛选到「全部 / 第 1 页」后按 batchId 找行 */
const highlightId = computed(() => Math.max(0, Math.floor(Number(route.query.highlight) || 0)))

const clearHighlightQuery = (): void => {
  if (!route.query.highlight) return
  const nextQuery = { ...route.query }
  delete nextQuery.highlight
  void router.replace({ query: nextQuery })
}

const applyHighlight = async (): Promise<void> => {
  const id = highlightId.value
  if (!id) return
  await nextTick()
  const element = document.getElementById("roster-batch-" + id)
  if (!element) {
    Toast.info("未在导入记录第 1 页找到该批次，请查看对应状态页签")
    clearHighlightQuery()
    return
  }
  element.scrollIntoView({ behavior: "smooth", block: "center" })
  highlightRowId.value = id
  window.clearTimeout(highlightTimer)
  highlightTimer = window.setTimeout(() => {
    highlightRowId.value = 0
    clearHighlightQuery()
  }, 3000)
}

watch(highlightId, (id) => {
  if (!id) return
  batchStatus.value = ""
  batchKind.value = ""
  page.value = 1
  void (async () => {
    await loadBatches()
    await applyHighlight()
  })()
})

onMounted(async () => {
  if (highlightId.value) {
    batchStatus.value = ""
    batchKind.value = ""
    page.value = 1
  }
  await loadBatches()
  if (highlightId.value) await applyHighlight()
})

onBeforeUnmount(() => {
  window.clearTimeout(highlightTimer)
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

.batch-tabs {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  padding: 4px 0 8px;
}

.batch-kind-lb {
  color: var(--ink-3);
  font-size: 12px;
}

.batch-row {
  gap: 12px;
}

.batch-row.highlight {
  background: var(--accent-soft);
  border-radius: var(--r-ctl);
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
}
</style>
