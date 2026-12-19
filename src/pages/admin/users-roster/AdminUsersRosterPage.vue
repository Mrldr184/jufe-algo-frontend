<template>
  <section class="page">
    <NoPermission v-if="forbidden" description="当前账号不是管理员，无法进入用户与名单。" />

    <template v-else>
      <PageHeader :crumbs="crumbs" />

      <div class="card">
        <div class="card-b tabs-bar">
          <div class="seg-tabs" role="tablist" aria-label="用户与名单视图">
            <button
              type="button"
              class="t"
              :class="{ on: tab === 'users' }"
              role="tab"
              :aria-selected="tab === 'users'"
              data-testid="users-roster-tab-users"
              @click="switchTab('users')"
            >
              用户管理
            </button>
            <button
              type="button"
              class="t"
              :class="{ on: tab === 'import' }"
              role="tab"
              :aria-selected="tab === 'import'"
              data-testid="users-roster-tab-import"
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
              data-testid="users-roster-tab-students"
              @click="switchTab('students')"
            >
              学生名单
            </button>
          </div>
        </div>
      </div>

      <template v-if="tab === 'users'">
        <div class="card">
          <div class="card-b">
            <UserFilterBar
              :filters="filters"
              :loading="usersLoading"
              @update:filters="applyFilters"
              @refresh="refreshUsers"
              @reset="resetFilters"
            />
          </div>
        </div>

        <div class="card">
          <div class="card-b">
            <AdminUsersTable
              :rows="userRows as unknown as Record<string, unknown>[]"
              :loading="usersLoading"
              :error="usersError"
              :can-delete="canDelete"
              @refresh="refreshUsers"
              @edit="openUserEdit"
              @reset="askReset"
              @delete="askUserDelete"
            />
            <CursorPager
              :has-prev="usersHasPrev"
              :has-next="usersHasNext"
              :depth="usersDepth"
              :disabled="usersLoading"
              @prev="usersGoPrev"
              @next="usersGoNext"
            />
          </div>
        </div>

        <UserEditDialog
          :open="userEditOpen"
          :user="userEditing"
          @close="userEditOpen = false"
          @saved="onUserSaved"
        />
        <TempPasswordDialog :open="pwdOpen" :password="tempPassword" @close="closePasswordDialog" />
        <ConfirmDialog
          :open="userDeleteOpen"
          title="删除用户（不可逆）"
          :message="userDeleteMessage"
          confirm-text="确认删除"
          danger
          :busy="userDeleteBusy"
          @confirm="confirmUserDelete"
          @cancel="closeUserDelete"
        />
      </template>

      <template v-else-if="tab === 'import'">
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
          :rows="importRows as unknown as Record<string, unknown>[]"
          :query="query"
          :loading="importLoading"
          :error="importError"
          :has-prev="importHasPrev"
          :has-next="importHasNext"
          :depth="importDepth"
          @update:query="applyQuery"
          @refresh="refreshImports"
          @prev="importGoPrev"
          @next="importGoNext"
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
          @edit="openStudentEdit"
          @remove="openStudentDelete"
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
          :open="studentEditOpen"
          :student="studentEditTarget"
          :classes="classes"
          :submit-handler="submitStudentEdit"
          @close="studentEditOpen = false"
          @saved="onStudentSaved"
        />
        <RosterStudentDeleteDialog
          :open="studentDeleteOpen"
          :student="studentDeleteTarget"
          :submit-handler="submitStudentDelete"
          @close="studentDeleteOpen = false"
          @deleted="onStudentDeleted"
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
 * 后台「用户与名单」（t10）：用户管理、导入名单、学生名单三个页签在同一路由页。
 *
 * - 仅进入对应页签才发起该域请求（用户 / 导入日志 / 名单学生+班级），单飞去重，刷新按钮走各卡片自己的刷新。
 * - 旧 /dashboard/users、/dashboard/roster（含 ?tab=students、?status=FAILED）、/dashboard/roster/:batchId
 *   与 /admin/* 兼容 redirect 由路由层转到本页的对应页签；本页 query 只读初始 tab/status 并响应外部 tab 变化。
 * - users/import/students 任一接口 403 统一整页无权限五态（不把隐藏当权限）；
 * - 重置密码一次性展示；删除用户、名单修改/删除/清空的二次确认流程沿用原页面与 feature 组件。
 */
import { computed, onMounted, ref, watch } from "vue"
import { useRoute, useRouter } from "vue-router"
import {
  AdminUsersTable,
  TempPasswordDialog,
  UserEditDialog,
  UserFilterBar,
  useAdminUsers,
  type AdminUser,
} from "@/features/admin-users"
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
import { useAuthStore } from "@/shared/stores/auth"
import ConfirmDialog from "@/shared/ui/ConfirmDialog.vue"
import CursorPager from "@/shared/ui/CursorPager.vue"
import NoPermission from "@/shared/ui/states/NoPermission.vue"
import { problemMessage } from "@/shared/api/problem"
import { toast } from "@/shared/utils/toast"
import PageHeader from "@/shared/ui/PageHeader.vue"

type UsersRosterTab = "users" | "import" | "students"

const route = useRoute()
const router = useRouter()

const firstQueryValue = (value: unknown): string => {
  const raw = Array.isArray(value) ? value[0] : value
  return typeof raw === "string" ? raw : ""
}

/** ?status= 只认 FAILED/SUCCEEDED，其它值忽略 */
const statusFromQuery = (value: unknown): RosterQuery["status"] => {
  const raw = firstQueryValue(value)
  return raw === "FAILED" || raw === "SUCCEEDED" ? raw : undefined
}

const tabFromQuery = (value: unknown): UsersRosterTab => {
  const raw = firstQueryValue(value)
  return raw === "import" || raw === "students" ? raw : "users"
}

const initialStatus = statusFromQuery(route.query?.status)
const tab = ref<UsersRosterTab>(tabFromQuery(route.query?.tab))

const crumbs = [{ label: "后台", to: "/dashboard" }, { label: "用户与名单" }]
const auth = useAuthStore()
const canDelete = computed(() => auth.isAdmin)

// ── 用户管理 ────────────────────────────────────────────────────────────────
const {
  filters,
  rows: userRows,
  loading: usersLoading,
  errorText: usersError,
  forbidden: usersForbidden,
  hasNext: usersHasNext,
  hasPrev: usersHasPrev,
  depth: usersDepth,
  refresh: refreshUsers,
  applyFilters,
  resetFilters,
  goNext: usersGoNext,
  goPrev: usersGoPrev,
  resetPassword,
  removeUser,
} = useAdminUsers()

const authForbidden = ref(false)
const userEditOpen = ref(false)
const userEditing = ref<AdminUser | null>(null)
const pwdOpen = ref(false)
const tempPassword = ref("")
const userDeleteOpen = ref(false)
const userDeleteBusy = ref(false)
const userDeleteTarget = ref<AdminUser | null>(null)

const userDeleteMessage = computed(() => {
  const user = userDeleteTarget.value
  if (!user) return ""
  const who = user.name ? user.name + "（" + user.username + "）" : user.username
  return (
    "确定删除用户「" +
    who +
    "」吗？\n" +
    "此操作不可逆：账号将无法登录且无法恢复，并清除该用户在团队、班级、OJ 绑定、" +
    "提交记录、文化互动等处的数据；审计日志保留。"
  )
})

const openUserEdit = (user: AdminUser): void => {
  userEditing.value = user
  userEditOpen.value = true
}

const askReset = async (user: AdminUser): Promise<void> => {
  const result = await resetPassword(user)
  if (result.error) {
    if (result.error.includes("无权限")) authForbidden.value = true
    toast.error(result.error)
    return
  }
  tempPassword.value = result.password
  pwdOpen.value = true
}

/** 打开删除确认（再次校验角色：隐藏按钮不是权限） */
const askUserDelete = (user: AdminUser): void => {
  if (!canDelete.value) return
  userDeleteTarget.value = user
  userDeleteOpen.value = true
}

const closeUserDelete = (): void => {
  if (userDeleteBusy.value) return
  userDeleteOpen.value = false
  userDeleteTarget.value = null
}

/** 二次确认后真正删除；403/404 等错误统一用 problem 的 detail/code 文案 toast */
const confirmUserDelete = async (): Promise<void> => {
  const target = userDeleteTarget.value
  if (!target || userDeleteBusy.value) return
  userDeleteBusy.value = true
  const result = await removeUser(target)
  userDeleteBusy.value = false
  if (!result.ok) {
    toast.error(result.error)
    // 账号已不存在（例如另一位管理员刚删过）：刷新把陈旧行去掉，弹窗保留展示原因
    if (result.notFound) void refreshUsers()
    return
  }
  userDeleteOpen.value = false
  userDeleteTarget.value = null
  toast.success("已删除用户")
}

/** 关闭一次性密码弹窗：立刻从内存清掉密码（只展示一次） */
const closePasswordDialog = (): void => {
  pwdOpen.value = false
  tempPassword.value = ""
}

const onUserSaved = (): void => {
  userEditOpen.value = false
  toast.success("已保存")
  void refreshUsers()
}

// ── 导入名单 ────────────────────────────────────────────────────────────────
const {
  query,
  rows: importRows,
  loading: importLoading,
  errorText: importError,
  forbidden: importForbidden,
  hasNext: importHasNext,
  hasPrev: importHasPrev,
  depth: importDepth,
  refresh: refreshImports,
  applyQuery,
  goNext: importGoNext,
  goPrev: importGoPrev,
} = useRosterImports(initialStatus ? { status: initialStatus } : undefined)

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

// ── 学生名单 ────────────────────────────────────────────────────────────────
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

const forbidden = computed(
  () =>
    usersForbidden.value || importForbidden.value || studentsForbidden.value || authForbidden.value,
)

// 三个页签各自单飞：第一次进入才请求；成功/失败都只发一次，页内刷新按钮负责重试
let usersLoad: Promise<void> | null = null
const ensureUsers = async (): Promise<void> => {
  if (!usersLoad) usersLoad = refreshUsers()
  await usersLoad
}

let importLoad: Promise<void> | null = null
const ensureImport = async (): Promise<void> => {
  if (!importLoad) importLoad = refreshImports()
  await importLoad
}

let studentsLoad: Promise<void> | null = null
const ensureStudents = async (): Promise<void> => {
  if (!studentsLoad) {
    studentsLoad = Promise.all([loadClasses(), refreshStudents()]).then(() => undefined)
  }
  await studentsLoad
}

const ensureTab = (next: UsersRosterTab): void => {
  if (next === "users") void ensureUsers()
  else if (next === "import") void ensureImport()
  else void ensureStudents()
}

const switchTab = (next: UsersRosterTab): void => {
  if (tab.value === next) return
  tab.value = next
  void router.replace({ query: { ...route.query, tab: next } })
  ensureTab(next)
}

// 外部改 query（深链、前进后退、AdminHome 链接）：同步页签并按需加载
watch(
  () => route.query?.tab,
  (value) => {
    const next = tabFromQuery(value)
    if (next === tab.value) return
    tab.value = next
    ensureTab(next)
  },
)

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
const studentEditOpen = ref(false)
const studentEditTarget = ref<RosterStudent | null>(null)

const openStudentEdit = (student: RosterStudent): void => {
  studentEditTarget.value = student
  studentEditOpen.value = true
}

const submitStudentEdit = async (
  studentId: string,
  body: RosterStudentUpdateRequest,
): Promise<string> => {
  const result = await updateRosterStudent(studentId, body)
  return result.problem ? problemMessage(result.problem) : ""
}

const onStudentSaved = async (): Promise<void> => {
  studentEditOpen.value = false
  toast.success("已保存名单行")
  await refreshStudents()
}

// ── 单行删除（高危：输入学号确认） ──
const studentDeleteOpen = ref(false)
const studentDeleteTarget = ref<RosterStudent | null>(null)

const openStudentDelete = (student: RosterStudent): void => {
  studentDeleteTarget.value = student
  studentDeleteOpen.value = true
}

const submitStudentDelete = async (studentId: string): Promise<string> => {
  const result = await deleteRosterStudent(studentId)
  return result.problem ? problemMessage(result.problem) : ""
}

const onStudentDeleted = async (): Promise<void> => {
  studentDeleteOpen.value = false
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
  ensureTab(tab.value)
})
</script>

<style scoped>
/* .card-b 不带内上边距（靠 40px 卡头撑开）；这页的 tab 卡没有 .card-h，需要自己补上 */
.tabs-bar {
  padding-top: 12px;
  min-width: 0;
}
</style>
