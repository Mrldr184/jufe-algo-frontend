<template>
  <div class="stack">
    <div class="strip admin-toolbar">
      <div class="admin-title">
        <b>名单预览</b>
        <span class="muted">
          批次 #{{ batchId }} · {{ rosterKindLabel(detail?.batch.kind) }}
          <template v-if="detail?.batch.fileName"> · {{ detail.batch.fileName }}</template>
        </span>
      </div>
      <div class="admin-actions">
        <router-link class="link" to="/dashboard/roster">← 返回导入记录</router-link>
      </div>
    </div>

    <LoadingState v-if="loading && !detail" title="名单预览" subtitle="正在读取批次差异明细" />
    <div v-else-if="error" class="card">
      <ErrorState title="批次详情加载失败" :message="error" @retry="load" />
    </div>
    <template v-else-if="detail">
      <section class="card">
        <div class="card-h">
          <div class="card-t">差异汇总</div>
          <div class="card-s">未变只给计数 · 不会自动删除未出现的学生</div>
        </div>
        <div class="card-b">
          <div class="preview-metrics">
            <div class="m">
              <span>总行数</span><b class="num">{{ batch.total }}</b>
            </div>
            <div class="m">
              <span>新增</span><b class="num ok">{{ batch.added }}</b>
            </div>
            <div class="m">
              <span>变更</span><b class="num wait">{{ batch.updated }}</b>
            </div>
            <div class="m">
              <span>未变</span><b class="num">{{ batch.unchanged }}</b>
            </div>
            <div class="m">
              <span>状态</span>
              <b>
                <span class="st" :class="rosterBatchStatusClass(batch.status)">{{
                  rosterBatchStatusLabel(batch.status)
                }}</span>
              </b>
            </div>
            <div class="m">
              <span>名单类型</span><b>{{ rosterKindLabel(batch.kind) }}</b>
            </div>
            <div class="m">
              <span>上传时间</span><b class="num">{{ formatAdminDateTime(batch.createdAt) }}</b>
            </div>
            <div v-if="batch.committedAt > 0" class="m">
              <span>导入时间</span><b class="num">{{ formatAdminDateTime(batch.committedAt) }}</b>
            </div>
          </div>

          <template v-if="diff === null">
            <EmptyState
              icon="search"
              title="该批次未保存预览明细"
              description="解析失败或早期预览批次没有差异快照，请重新上传名单并预览。"
            >
              <router-link class="link" to="/dashboard/roster">← 返回导入记录</router-link>
            </EmptyState>
          </template>
          <template v-else>
            <template v-if="diff.addedRows.length > 0">
              <div class="sub-h">新增（{{ diff.addedRows.length }}）</div>
              <div class="diff-table">
                <div class="tbl th diff-row">
                  <span>行号</span><span>学号</span><span>姓名</span
                  ><span class="diff-class">班级</span>
                </div>
                <div
                  v-for="row in visibleRows(diff.addedRows, showAllAdded)"
                  :key="'a' + row.rowNo"
                  class="tbl diff-row"
                >
                  <span class="num">{{ row.rowNo }}</span>
                  <span class="num">{{ row.studentId10 || row.studentId7 || "—" }}</span>
                  <span class="name" :title="row.name">{{ row.name }}</span>
                  <span class="diff-class" :title="row.className">{{ row.className || "—" }}</span>
                </div>
              </div>
              <AppButton
                v-if="diff.addedRows.length > PREVIEW_PAGE_SIZE"
                size="sm"
                variant="ghost"
                class="more-btn"
                @click="showAllAdded = !showAllAdded"
              >
                {{ showAllAdded ? "收起" : "展开全部（" + diff.addedRows.length + " 条）" }}
              </AppButton>
            </template>

            <template v-if="diff.updatedRows.length > 0">
              <div class="sub-h">变更（{{ diff.updatedRows.length }}）</div>
              <div class="diff-table">
                <div class="tbl th diff-row">
                  <span>行号</span><span>学号</span><span>姓名</span
                  ><span class="diff-class">班级</span>
                </div>
                <div
                  v-for="row in visibleRows(diff.updatedRows, showAllUpdated)"
                  :key="'u' + row.rowNo"
                  class="tbl diff-row"
                >
                  <span class="num">{{ row.rowNo }}</span>
                  <span class="num">{{ row.studentId10 || row.studentId7 || "—" }}</span>
                  <span class="name" :title="row.name">{{ row.name }}</span>
                  <span
                    class="diff-class"
                    :title="(row.oldClassName || '—') + ' → ' + (row.className || '—')"
                  >
                    {{ row.oldClassName || "—" }} → {{ row.className || "—" }}
                  </span>
                </div>
              </div>
              <AppButton
                v-if="diff.updatedRows.length > PREVIEW_PAGE_SIZE"
                size="sm"
                variant="ghost"
                class="more-btn"
                @click="showAllUpdated = !showAllUpdated"
              >
                {{ showAllUpdated ? "收起" : "展开全部（" + diff.updatedRows.length + " 条）" }}
              </AppButton>
            </template>

            <p v-if="diff.addedRows.length === 0 && diff.updatedRows.length === 0" class="note">
              名单里的学生与该学生最近一条已导入记录完全一致（未变 {{ batch.unchanged }} 人），
              确认导入不会改动任何人的班级。
            </p>
          </template>
        </div>
      </section>

      <p v-if="commitError" class="admin-error">{{ commitError }}</p>

      <!-- 底部固定操作区：仅 previewed 可确认；committed/失败态只读 -->
      <div v-if="batch.status === 'previewed' && diff !== null" class="preview-actions">
        <span class="muted">
          导入会创建缺失班级、更新对应学生的{{
            rosterKindLabel(batch.kind).replace("名单", "")
          }}班级，并写入导入记录。
        </span>
        <span class="preview-actions-btns">
          <AppButton size="sm" :disabled="committing" @click="cancel">取消</AppButton>
          <AppButton
            size="sm"
            variant="primary"
            :disabled="committing || diff === null"
            @click="submitCommit"
          >
            {{ committing ? "导入中…" : "确认导入" }}
          </AppButton>
        </span>
      </div>
      <div v-else class="preview-actions preview-actions-readonly">
        <span class="muted">
          <template v-if="diff === null">
            该批次没有保存预览明细，请重新上传名单后再确认导入。
          </template>
          <template v-else-if="batch.status === 'committed'">
            该批次已于 {{ formatAdminDateTime(batch.committedAt) }} 导入，页面只读。
          </template>
          <template v-else
            >该批次状态为「{{ rosterBatchStatusLabel(batch.status) }}」，不可再次导入。</template
          >
        </span>
        <router-link class="link" to="/dashboard/roster">← 返回导入记录</router-link>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
/**
 * 名单导入 · 预览/确认页（11 F-5 / 5.4）：
 * - URL 里的 batchId 是唯一真相：刷新 / 直接粘贴 / 前进后退都靠 GET /user/admin/roster/batch 重建；
 * - 差异只有新增/变更（默认各 20 条 + 展开全部），未变只显示计数；系统不自动移除学生；
 * - 已 committed 只读；previewed 才显示确认/取消；未确认离开时 confirm 拦截；
 * - diff=null（无 diff_json）提示重新上传，只保留返回；
 * - 确认成功 → 回列表页 ?highlight=<batchId>（列表高亮 3 秒），并刷新后台待办红点。
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue"
import { onBeforeRouteLeave, useRoute, useRouter } from "vue-router"
import API, { type RosterBatchDetailData, type RosterPreviewRow } from "@/utils/api"
import Toast from "@/utils/toast"
import AppButton from "@/components/ui/AppButton.vue"
import EmptyState from "@/components/states/EmptyState.vue"
import ErrorState from "@/components/states/ErrorState.vue"
import LoadingState from "@/components/states/LoadingState.vue"
import {
  emitAdminTodoUpdated,
  formatAdminDateTime,
  rosterBatchStatusClass,
  rosterBatchStatusLabel,
  rosterKindLabel,
} from "@/utils/admin"

defineOptions({ name: "DashboardRosterPreview" })

const PREVIEW_PAGE_SIZE = 20

const route = useRoute()
const router = useRouter()

const batchId = computed(() => Math.max(0, Math.floor(Number(route.params.batchId) || 0)))
const detail = ref<RosterBatchDetailData | null>(null)
const loading = ref(false)
const error = ref("")
const committing = ref(false)
const commitError = ref("")
const committed = ref(false)
const showAllAdded = ref(false)
const showAllUpdated = ref(false)
let requestToken = 0

const batch = computed(
  () =>
    detail.value?.batch ?? {
      id: batchId.value,
      kind: "",
      fileName: "",
      fileSha256: "",
      templateVersion: "",
      parserVersion: "",
      status: "previewed",
      total: 0,
      added: 0,
      updated: 0,
      unchanged: 0,
      createdAt: 0,
      committedAt: 0,
    },
)
const diff = computed(() => detail.value?.diff ?? null)

const visibleRows = (rows: RosterPreviewRow[], showAll: boolean): RosterPreviewRow[] =>
  showAll ? rows : rows.slice(0, PREVIEW_PAGE_SIZE)

const load = async (): Promise<void> => {
  const id = batchId.value
  if (id <= 0) {
    error.value = "批次号无效"
    return
  }
  const token = ++requestToken
  loading.value = true
  error.value = ""
  try {
    const response = await API.admin.roster.batch(id)
    if (token !== requestToken) return
    if (!response.success) {
      detail.value = null
      error.value = response.message || "获取批次详情失败"
      return
    }
    detail.value = response.data
    showAllAdded.value = false
    showAllUpdated.value = false
    commitError.value = ""
    committed.value = false
  } finally {
    if (token === requestToken) loading.value = false
  }
}

const submitCommit = async (): Promise<void> => {
  if (committing.value || diff.value === null || batch.value.status !== "previewed") return
  committing.value = true
  commitError.value = ""
  try {
    const response = await API.admin.roster.commit({ batchId: batchId.value })
    if (!response.success) {
      commitError.value = response.message || "确认导入失败"
      return
    }
    committed.value = true
    emitAdminTodoUpdated()
    Toast.success(
      "导入成功：新增 " +
        response.data.added +
        " · 变更 " +
        response.data.updated +
        " · 未变 " +
        response.data.unchanged,
    )
    await router.replace({
      name: "DashboardRoster",
      query: { highlight: String(batchId.value) },
    })
  } finally {
    committing.value = false
  }
}

const cancel = (): void => {
  void router.push({ name: "DashboardRoster" })
}

// 刷新 / 前进后退 / 直接粘贴 URL：batchId 变了就重新拉详情
watch(batchId, () => {
  void load()
})

// 未确认（previewed 且未提交成功）离开时拦截
onBeforeRouteLeave(() => {
  if (committed.value) return true
  if (batch.value.status !== "previewed") return true
  if (committing.value) return false
  return window.confirm("批次还未确认导入，确定离开？")
})

onMounted(() => {
  void load()
})

onBeforeUnmount(() => {
  requestToken += 1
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

.admin-error {
  margin: 0;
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

.more-btn {
  margin-top: 8px;
}

.preview-actions {
  position: sticky;
  bottom: 16px;
  z-index: 10;
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  padding: 12px 16px;
  background: var(--card);
  border: 1px solid var(--line);
  border-radius: var(--r-card);
  box-shadow: var(--shadow);
}

.preview-actions .muted {
  flex: 1 1 260px;
  line-height: 1.6;
  font-size: 12px;
}

.preview-actions-btns {
  margin-left: auto;
  flex: none;
  display: flex;
  align-items: center;
  gap: 8px;
}

.preview-actions-readonly {
  justify-content: space-between;
}

@media (max-width: 640px) {
  .admin-actions {
    margin-left: 0;
  }

  .diff-row {
    grid-template-columns: 44px 108px minmax(0, 1fr) minmax(0, 1fr);
  }

  .preview-actions {
    position: static;
  }

  .preview-actions-btns {
    margin-left: 0;
  }
}
</style>
