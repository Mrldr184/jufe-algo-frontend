<template>
  <section class="page">
    <NoPermission v-if="forbidden" description="当前账号不是管理员，无法管理名单。" />

    <template v-else>
      <PageHeader :crumbs="crumbs" />

      <div class="card">
        <div class="card-b tabs-bar">
          <div class="seg-tabs" role="tablist" aria-label="名单管理视图">
            <button
              type="button"
              class="t"
              :class="{ on: tab === 'import' }"
              role="tab"
              :aria-selected="tab === 'import'"
              data-testid="roster-tab-import"
              @click="switchTab('import')"
            >
              导入名单
            </button>
            <button
              type="button"
              class="t"
              :class="{ on: tab === 'students' }"
              role="tab"
              :aria-selected="tab === 'students'"
              data-testid="roster-tab-students"
              @click="switchTab('students')"
            >
              学生名单（管理）
            </button>
          </div>
        </div>
      </div>

      <template v-if="tab === 'import'">
        <RosterUploadCard
          @imported="onImported"
          @failed="onFailed"
          @cancelled="onImportCancelled"
          @create="openCreateFromImport"
          @forbidden="importForbidden = true"
          @template-downloaded="onTemplateDownloaded"
        />

        <RosterImportResult v-if="lastImport" :item="lastImport" @dismiss="lastImport = null" />

        <RosterLogList
          :rows="rows as unknown as Record<string, unknown>[]"
          :query="query"
          :loading="loading"
          :error="errorText"
          :has-prev="hasPrev"
          :has-next="hasNext"
          :depth="depth"
          @update:query="applyQuery"
          @refresh="refresh"
          @prev="goPrev"
          @next="goNext"
        />
      </template>

      <template v-else>
        <RosterStudentTable
          :rows="studentRows"
          :query="studentQuery"
          :classes="classes"
          :loading="studentsLoading"
          :error="studentsError"
          :classes-error="classesError"
          :has-prev="studentsHasPrev"
          :has-next="studentsHasNext"
          :depth="studentsDepth"
          @update:query="applyStudentQuery"
          @refresh="refreshStudents"
          @prev="studentsGoPrev"
          @next="studentsGoNext"
          @edit="openEdit"
          @remove="openDelete"
          @clear="clearOpen = true"
          @create="openCreate"
        />

        <RosterStudentCreateDialog
          :open="createOpen"
          :classes="classes"
          :submit-handler="submitCreate"
          @close="createOpen = false"
          @created="onCreated"
        />
        <RosterStudentEditDialog
          :open="editOpen"
          :student="editTarget"
          :classes="classes"
          :submit-handler="submitEdit"
          @close="editOpen = false"
          @saved="onSaved"
        />
        <RosterStudentDeleteDialog
          :open="deleteOpen"
          :student="deleteTarget"
          :submit-handler="submitDelete"
          @close="deleteOpen = false"
          @deleted="onDeleted"
        />
        <RosterClearDialog
          :open="clearOpen"
          :classes="classes"
          :scope="clearScope"
          :clear-handler="clearRoster"
          @close="clearOpen = false"
          @cleared="onCleared"
        />
      </template>
    </template>
  </section>
</template>

<script setup lang="ts">
/**
 * 名单页：导入（上传即导入 + 导入日志）与学生名单（浏览 / 改删 / 批量清空）。
 *
 * - 两个 tab 各自独立取数：导入 tab 只是原页面内容，学生名单 tab 懒加载（第一次进入才请求），
 *   避免给只看导入的人多打两个请求；
 * - 只加一两个学生不必做 Excel：学生名单卡头「新增学生」直接写一行（不建账号、不建班、不留导入日志），
 *   导入 tab 也给一条 ghost 引导；新增成功后按学号筛选把新行定位出来；
 * - 学生名单 tab 的四类危险操作分档确认：编辑=diff（中）、单行删除=输入学号（高）、
 *   按班级清空=输入班级名（高）、整档清空/删除=固定短语（最高），清空对话框先 dry_run 预演；
 * - 403 PERMISSION_DENIED 整页无权限（导入或名单任一接口判定即可）。
 */
import { computed, onMounted, ref } from "vue"
import { useRoute, useRouter } from "vue-router"
import {
  RosterClearDialog,
  RosterImportResult,
  RosterLogList,
  RosterStudentCreateDialog,
  RosterStudentDeleteDialog,
  RosterStudentEditDialog,
  RosterStudentTable,
  RosterUploadCard,
  clearRoster,
  createRosterStudent,
  deleteRosterStudent,
  updateRosterStudent,
  useRosterImports,
  useRosterStudents,
  type RosterClearResult,
  type RosterImport,
  type RosterQuery,
  type RosterStudent,
  type RosterStudentCreateRequest,
  type RosterStudentUpdateRequest,
} from "@/features/admin-roster"
import NoPermission from "@/shared/ui/states/NoPermission.vue"
import { problemMessage } from "@/shared/api/problem"
import { toast } from "@/shared/utils/toast"
import PageHeader from "@/shared/ui/PageHeader.vue"

const crumbs = [{ label: "后台", to: "/dashboard" }, { label: "名单管理" }]

const route = useRoute()
const router = useRouter()

/** ?status= 只认 FAILED/SUCCEEDED，其它值忽略 */
const statusFromQuery = (value: unknown): RosterQuery["status"] => {
  const raw = Array.isArray(value) ? value[0] : value
  return raw === "FAILED" || raw === "SUCCEEDED" ? raw : undefined
}

type RosterTab = "import" | "students"

const tabFromQuery = (value: unknown): RosterTab => {
  const raw = Array.isArray(value) ? value[0] : value
  return raw === "students" ? "students" : "import"
}

const tab = ref<RosterTab>(tabFromQuery(route.query?.tab))

const {
  query,
  rows,
  loading,
  errorText,
  forbidden: importForbidden,
  hasNext,
  hasPrev,
  depth,
  refresh,
  applyQuery,
  goNext,
  goPrev,
} = useRosterImports(
  statusFromQuery(route.query?.status)
    ? { status: statusFromQuery(route.query?.status) }
    : undefined,
)

const {
  query: studentQuery,
  rows: studentRows,
  loading: studentsLoading,
  errorText: studentsError,
  forbidden: studentsForbidden,
  classes,
  classesError,
  hasNext: studentsHasNext,
  hasPrev: studentsHasPrev,
  depth: studentsDepth,
  refresh: refreshStudents,
  applyQuery: applyStudentQuery,
  goNext: studentsGoNext,
  goPrev: studentsGoPrev,
  loadClasses,
} = useRosterStudents()

const forbidden = computed(() => importForbidden.value || studentsForbidden.value)

const lastImport = ref<RosterImport | null>(null)

const importMessage = (item: RosterImport): string => {
  if (item.inserted_rows === 0 && item.updated_rows === 0) {
    return "名单没有变化（未变 " + item.unchanged_rows + " 行）"
  }
  return (
    "导入完成：总 " +
    item.total_rows +
    " 行，新增 " +
    item.inserted_rows +
    "，更新 " +
    item.updated_rows +
    "，未变 " +
    item.unchanged_rows
  )
}

const onImported = (item: RosterImport): void => {
  lastImport.value = item
  toast.success(importMessage(item))
  // 回到第 1 页看最新日志；保留当前 kind/status 过滤
  void applyQuery({})
}

const onFailed = (): void => {
  // 解析失败时后端已写一条 FAILED 日志。回到第 1 页，并解开「只看成功」的筛选，
  // 否则刚失败的那条可能被旧筛选或游标挡在视野外。
  const next: Partial<RosterQuery> = query.value.status === "SUCCEEDED" ? { status: undefined } : {}
  void applyQuery(next)
}

const onImportCancelled = (): void => {
  // 取消只是断开前端请求：服务端可能已经提交，刷新日志让管理员看到到底有没有落地
  void applyQuery({})
}

const onTemplateDownloaded = (): void => {
  toast.success("模板已开始下载")
}

/**
 * 学生名单 tab 懒加载：第一次进入才取班级与自己那一页。
 * 共享同一个 Promise：切 tab 后立刻点「新增学生」时不会因为「已标记加载过」而拿到空班级列表。
 */
let studentsLoad: Promise<void> | null = null
const ensureStudents = async (): Promise<void> => {
  if (!studentsLoad) {
    studentsLoad = Promise.all([loadClasses(), refreshStudents()]).then(() => undefined)
  }
  await studentsLoad
}

const switchTab = (next: RosterTab): void => {
  if (tab.value === next) return
  tab.value = next
  void router.replace({ query: { ...route.query, tab: next } })
  if (next === "students") void ensureStudents()
}

// ── 新增单个学生（中危：会同步已认领账号姓名，弹窗红字说明） ──
const createOpen = ref(false)

/** 学生名单 tab 的卡头入口：保证班级下拉与列表已经取过数 */
const openCreate = async (): Promise<void> => {
  await ensureStudents()
  createOpen.value = true
}

/** 导入 tab 的 ghost 引导：切到学生名单再打开弹窗 */
const openCreateFromImport = async (): Promise<void> => {
  switchTab("students")
  await ensureStudents()
  createOpen.value = true
}

const submitCreate = async (body: RosterStudentCreateRequest): Promise<string> => {
  const result = await createRosterStudent(body)
  if (!result.problem) return ""
  if (result.problem.status === 409) {
    const detail = result.problem.detail?.trim()
    return (
      "该学号已在名单中，请到列表里用「编辑」修改，而不是再次新增。" +
      (detail ? "（" + detail + "）" : "")
    )
  }
  return problemMessage(result.problem)
}

const onCreated = async (studentId: string, name: string): Promise<void> => {
  createOpen.value = false
  // 列表按学号 keyset 分页：新行不保证落在第 1 页，用关键字把它定位出来
  await applyStudentQuery({ keyword: studentId })
  toast.success("已新增 " + name + "（" + studentId + "），已按学号筛选定位")
}

// ── 单行编辑（中危：diff 确认在弹窗里） ──
const editOpen = ref(false)
const editTarget = ref<RosterStudent | null>(null)

const openEdit = (student: RosterStudent): void => {
  editTarget.value = student
  editOpen.value = true
}

const submitEdit = async (studentId: string, body: RosterStudentUpdateRequest): Promise<string> => {
  const result = await updateRosterStudent(studentId, body)
  return result.problem ? problemMessage(result.problem) : ""
}

const onSaved = async (): Promise<void> => {
  editOpen.value = false
  toast.success("已保存名单行")
  await refreshStudents()
}

// ── 单行删除（高危：输入学号确认） ──
const deleteOpen = ref(false)
const deleteTarget = ref<RosterStudent | null>(null)

const openDelete = (student: RosterStudent): void => {
  deleteTarget.value = student
  deleteOpen.value = true
}

const submitDelete = async (studentId: string): Promise<string> => {
  const result = await deleteRosterStudent(studentId)
  return result.problem ? problemMessage(result.problem) : ""
}

const onDeleted = async (): Promise<void> => {
  deleteOpen.value = false
  toast.success("名单行已删除；账号保留，只清掉了班级归属")
  await refreshStudents()
}

// ── 批量清空 / 删除（最高危：dry_run 预演 + 固定短语） ──
const clearOpen = ref(false)

/** 清空对话框的默认作用域：跟随当前筛选（没有筛选就是整档） */
const clearScope = computed(() => ({
  kind: (studentQuery.value.kind === "ELECTIVE" ? "ELECTIVE" : "ADMIN") as "ADMIN" | "ELECTIVE",
  classId: studentQuery.value.class_id,
  keyword: studentQuery.value.keyword,
}))

const onCleared = async (result: RosterClearResult): Promise<void> => {
  clearOpen.value = false
  toast.success(
    "已处理 " +
      result.matched_rows +
      " 行（保留 " +
      result.detached_rows +
      " / 删除 " +
      result.deleted_rows +
      "），账号保留",
  )
  if (result.scope.class_id && result.matched_rows > 0) {
    toast.info("该班名单已清空；如果班级本身也建错了，可到「班级管理」归档。")
  }
  await refreshStudents()
}

onMounted(() => {
  void refresh()
  if (tab.value === "students") void ensureStudents()
})
</script>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
/* .card-b 不带内上边距（靠 40px 卡头撑开）；这页的 tab 卡没有 .card-h，需要自己补上 */
.tabs-bar {
  padding-top: 12px;
  min-width: 0;
}
</style>
