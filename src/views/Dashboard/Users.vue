<template>
  <div class="stack">
    <div class="strip admin-toolbar">
      <div class="admin-title">
        <b>用户管理</b>
        <span class="muted">学号 / 班级 / 角色 / 状态 / 测试号 · 重置密码</span>
      </div>
      <div class="admin-actions">
        <AppButton v-if="canBroadcast" size="sm" @click="openBroadcast">群发消息</AppButton>
        <AppButton size="sm" :disabled="loading" @click="loadUsers">刷新</AppButton>
      </div>
    </div>

    <section class="card">
      <div class="card-h">
        <div class="card-t">用户列表</div>
        <div class="card-s">邮箱仅管理员可见</div>
        <div class="r">
          <span class="muted num">共 {{ total }} 人</span>
        </div>
      </div>
      <div class="card-b">
        <div class="filter-row">
          <label class="fld filter-grow">
            <span>关键词</span>
            <input
              v-model="keywordInput"
              class="inp filter-inp"
              type="search"
              placeholder="姓名 / 用户名 / 学号"
              @keydown.enter.prevent="search"
            />
          </label>
          <label class="fld">
            <span>角色</span>
            <select v-model="roleInput" class="inp filter-inp" @change="search">
              <option
                v-for="option in ADMIN_ROLE_OPTIONS"
                :key="option.value"
                :value="option.value"
              >
                {{ option.label }}
              </option>
            </select>
          </label>
          <label class="fld">
            <span>班级</span>
            <select v-model="classInput" class="inp filter-inp filter-wide" @change="search">
              <option value="0">全部班级</option>
              <option v-for="item in allClasses" :key="item.id" :value="String(item.id)">
                {{ classTypeLabel(item.type) }} · {{ item.name }}
              </option>
            </select>
          </label>
          <label class="fld">
            <span>状态</span>
            <select v-model="statusInput" class="inp filter-inp" @change="search">
              <option value="">全部状态</option>
              <option
                v-for="option in USER_STATUS_OPTIONS"
                :key="option.value"
                :value="option.value"
              >
                {{ option.label }}
              </option>
            </select>
          </label>
          <AppButton size="sm" variant="primary" :disabled="loading" @click="search"
            >查询</AppButton
          >
          <AppButton size="sm" :disabled="loading" @click="resetFilters">重置</AppButton>
        </div>

        <ErrorState v-if="error" title="用户列表加载失败" :message="error" @retry="loadUsers" />
        <LoadingState
          v-else-if="loading && users.length === 0"
          title="用户"
          subtitle="正在加载用户列表"
        />
        <EmptyState
          v-else-if="!loading && users.length === 0"
          icon="search"
          title="没有匹配的用户"
          description="换一个关键词或清空筛选条件试试。"
        >
          <AppButton size="sm" @click="resetFilters">清空筛选</AppButton>
        </EmptyState>
        <div v-else class="admin-table-scroll">
          <div class="tbl th user-row">
            <span>用户</span>
            <span class="hide-860">学号</span>
            <span>角色</span>
            <span class="hide-1024">行政班</span>
            <span class="hide-1024">选班班</span>
            <span>状态</span>
            <span class="hide-640">测试号</span>
            <span class="user-actions-h">操作</span>
          </div>
          <div v-for="item in users" :key="item.userId" class="tbl user-row">
            <span class="who">
              <span class="avatar">
                <img v-if="item.avatar" :src="item.avatar" alt="" />
                <template v-else>{{ (item.name || item.username || "?").slice(0, 1) }}</template>
              </span>
              <span class="user-main">
                <span class="nm" :title="item.name">{{ item.name || item.username }}</span>
                <span class="muted num">@{{ item.username }} · #{{ item.userId }}</span>
              </span>
            </span>
            <span class="hide-860 num user-sid" :title="studentIdTitle(item)">{{
              item.studentId10 || item.studentId7 || "—"
            }}</span>
            <span>
              <span class="badge other">{{ roleLabel(item.roleId) }}</span>
            </span>
            <span class="hide-1024 class-cell" :title="item.className">{{
              item.className || "—"
            }}</span>
            <span class="hide-1024 class-cell" :title="item.electiveClassName">{{
              item.electiveClassName || "—"
            }}</span>
            <span>
              <span class="st" :class="userStatusClass(item.status)">{{
                userStatusLabel(item.status)
              }}</span>
            </span>
            <span class="hide-640">
              <span v-if="item.isTest" class="badge wa">测试号</span>
              <span v-else class="muted">—</span>
            </span>
            <span class="user-actions">
              <AppButton size="sm" @click="openExport(item)">导出</AppButton>
              <AppButton size="sm" @click="openEdit(item)">编辑</AppButton>
              <AppButton size="sm" variant="danger" @click="openReset(item)">重置密码</AppButton>
            </span>
          </div>
        </div>
        <div v-if="totalPages > 1" class="pager">
          <AppButton size="sm" :disabled="loading || page <= 1" @click="changePage(page - 1)">
            上一页
          </AppButton>
          <span class="muted num">第 {{ page }} / {{ totalPages }} 页</span>
          <AppButton
            size="sm"
            :disabled="loading || page >= totalPages"
            @click="changePage(page + 1)"
          >
            下一页
          </AppButton>
        </div>
      </div>
    </section>

    <!-- 编辑用户 -->
    <AppModal
      :open="editOpen"
      title="编辑用户"
      :subtitle="
        editTarget ? (editTarget.name || editTarget.username) + ' · #' + editTarget.userId : ''
      "
      :width="640"
      @close="closeEdit"
    >
      <div class="dlg-form">
        <div class="form-grid">
          <label class="fld form-span">
            <span>学号（7 或 10 位，保存后按 10 位写入单列）</span>
            <input
              v-model="form.studentIdInput"
              class="inp num"
              type="text"
              maxlength="10"
              placeholder="如 0256853 或 2202506853"
              :disabled="saving"
              @input="onStudentIdInput"
            />
            <span class="muted user-id-derived"
              >派生 7 位学号（只读）：{{ derivedStudentId7 || "—" }}</span
            >
          </label>
          <label class="fld">
            <span>行政班</span>
            <select v-model="form.classId" class="inp" :disabled="saving">
              <option value="0">未分班</option>
              <option v-for="item in adminClasses" :key="item.id" :value="String(item.id)">
                {{ item.name }}
              </option>
            </select>
          </label>
          <label class="fld">
            <span>选班班</span>
            <select v-model="form.electiveClassId" class="inp" :disabled="saving">
              <option value="0">未分班</option>
              <option v-for="item in electiveClasses" :key="item.id" :value="String(item.id)">
                {{ item.name }}
              </option>
            </select>
          </label>
          <label class="fld">
            <span>角色</span>
            <select v-model="form.roleId" class="inp" :disabled="saving">
              <option value="0">学生</option>
              <option value="1">助教</option>
              <option value="2">管理员</option>
              <option value="3">教师</option>
            </select>
          </label>
          <label class="fld">
            <span>账号状态</span>
            <select v-model="form.status" class="inp" :disabled="saving">
              <option
                v-for="option in USER_STATUS_OPTIONS"
                :key="option.value"
                :value="option.value"
              >
                {{ option.label }}
              </option>
            </select>
          </label>
          <label class="check-row form-span">
            <input v-model="form.isTest" type="checkbox" :disabled="saving" />
            <span>标记为测试号（不参与排行榜等统计）</span>
          </label>
        </div>
        <p class="note">
          角色或状态变化会让该用户强制重新登录；不能修改自己的角色/状态，也不能修改其他管理员的角色/状态。
        </p>
        <p v-if="editError" class="admin-error">{{ editError }}</p>
      </div>
      <template #footer>
        <AppButton size="sm" :disabled="saving" @click="closeEdit">取消</AppButton>
        <AppButton size="sm" variant="primary" :disabled="saving" @click="submitEdit">
          {{ saving ? "保存中…" : "保存" }}
        </AppButton>
      </template>
    </AppModal>

    <!-- 修改学号二次确认 -->
    <AppModal
      :open="confirmIdOpen"
      title="确认修改学号？"
      subtitle="学号将同步写入名单占用，请确认无误"
      @close="confirmIdOpen = false"
    >
      <div class="dlg-form">
        <p class="dlg-hint">
          {{ editTarget?.name || editTarget?.username || "该用户" }} 的学号将从
          <code class="mono">{{ editTarget?.studentId10 || editTarget?.studentId7 || "—" }}</code>
          改为
          <code class="mono">{{ pendingStudentId10 || "（清空）" }}</code>
          。
        </p>
        <p class="note">学号与姓名是学生认领账号的凭据，修改后请通知本人。</p>
        <p v-if="confirmIdError" class="admin-error">{{ confirmIdError }}</p>
      </div>
      <template #footer>
        <AppButton size="sm" :disabled="saving" @click="confirmIdOpen = false">取消</AppButton>
        <AppButton size="sm" variant="danger" :disabled="saving" @click="confirmSave">
          {{ saving ? "保存中…" : "确认修改并保存" }}
        </AppButton>
      </template>
    </AppModal>

    <!-- 群发站内消息（管理员；全站群发，两步确认） -->
    <AppModal
      :open="broadcastOpen"
      title="群发消息"
      subtitle="发送给全站所有启用账号（不含自己）"
      :width="560"
      @close="closeBroadcast"
    >
      <div class="dlg-form">
        <label class="fld">
          <span>消息内容 <em class="req">*</em></span>
          <textarea
            v-model="broadcastContent"
            class="inp broadcast-textarea"
            rows="6"
            maxlength="1000"
            placeholder="写给全站同学的通知内容（纯文本，1–1000 字）"
            :disabled="broadcasting"
          ></textarea>
        </label>
        <div class="broadcast-meta">
          <span class="muted num">{{ broadcastContent.length }} / 1000</span>
        </div>
        <p class="note">
          群发会把同一条消息发送给全站所有启用用户（不含自己），发送后无法撤回；请先确认内容无误。
        </p>
        <p v-if="broadcastError" class="admin-error">{{ broadcastError }}</p>
      </div>
      <template #footer>
        <AppButton size="sm" :disabled="broadcasting" @click="closeBroadcast">取消</AppButton>
        <AppButton
          size="sm"
          variant="primary"
          :disabled="broadcasting || !broadcastContent.trim()"
          @click="openBroadcastConfirm"
        >
          下一步：确认发送
        </AppButton>
      </template>
    </AppModal>

    <AppModal
      :open="broadcastConfirmOpen"
      title="确认群发消息？"
      subtitle="这是全站群发，发送后不可撤回"
      @close="broadcastConfirmOpen = false"
    >
      <div class="dlg-form">
        <div class="broadcast-warning">
          <b>将发送给全站所有启用用户（不含自己），且无法撤回。</b>
        </div>
        <div class="broadcast-preview" :title="broadcastContent.trim()">
          {{ broadcastContent.trim() }}
        </div>
        <p class="note">确认后将立即向全站所有启用账号发送这条站内消息。</p>
        <p v-if="broadcastError" class="admin-error">{{ broadcastError }}</p>
      </div>
      <template #footer>
        <AppButton size="sm" :disabled="broadcasting" @click="backToBroadcastCompose">
          返回修改
        </AppButton>
        <AppButton size="sm" variant="danger" :disabled="broadcasting" @click="submitBroadcast">
          {{ broadcasting ? "发送中…" : "确认群发" }}
        </AppButton>
      </template>
    </AppModal>

    <ResetPasswordDialog :open="resetOpen" :user="resetUser" @close="resetOpen = false" />

    <!-- 导出该生（E4；管理员，同步 CSV/TXT，03 §9.2） -->
    <ExportDialog
      :open="exportDialogOpen"
      scope="user"
      :target-id="exportTarget?.userId || 0"
      :target-name="exportTargetName"
      @close="exportDialogOpen = false"
    />
  </div>
</template>

<script setup lang="ts">
/**
 * 用户管理（spec §6.4 / §11.2；B1/B6 接口）：角色/班级/状态/keyword 筛选、分页；
 * 改学号（二次确认）/班级/角色/状态/is_test；重置密码（一次性临时密码弹窗）。
 */
import { computed, onMounted, reactive, ref } from "vue"
import API, {
  type AdminUserItem,
  type AdminUserListData,
  type AdminUserStatus,
  type AdminUserUpdateOrgRequest,
  type ClassListItem,
} from "@/utils/api"
import Toast from "@/utils/toast"
import AppButton from "@/components/ui/AppButton.vue"
import AppModal from "@/components/ui/AppModal.vue"
import EmptyState from "@/components/states/EmptyState.vue"
import ErrorState from "@/components/states/ErrorState.vue"
import LoadingState from "@/components/states/LoadingState.vue"
import ResetPasswordDialog from "@/components/admin/ResetPasswordDialog.vue"
import ExportDialog from "@/components/export/ExportDialog.vue"
import { useUserStore } from "@/stores/user"
import { roleLabel } from "@/utils/role"
import {
  ADMIN_ROLE_OPTIONS,
  classTypeLabel,
  normalizeStudentIdInput,
  USER_STATUS_OPTIONS,
  userStatusClass,
  userStatusLabel,
} from "@/utils/admin"

defineOptions({ name: "DashboardUsers" })

const PAGE_SIZE = 20

const users = ref<AdminUserItem[]>([])
const total = ref(0)
const page = ref(1)
const loading = ref(false)
const error = ref("")
const totalPages = computed(() => Math.max(1, Math.ceil(total.value / PAGE_SIZE)))

const keywordInput = ref("")
const roleInput = ref("")
const classInput = ref("0")
const statusInput = ref("")
const keyword = ref("")
const roleFilter = ref("")
const classFilter = ref(0)
const statusFilter = ref("")

const allClasses = ref<ClassListItem[]>([])
const adminClasses = computed(() => allClasses.value.filter((item) => item.type === "admin"))
const electiveClasses = computed(() => allClasses.value.filter((item) => item.type === "elective"))

const editOpen = ref(false)
const editTarget = ref<AdminUserItem | null>(null)
const saving = ref(false)
const editError = ref("")
/**
 * v1 学号单列：编辑只给一个输入框（7 或 10 位，保存时后端归一成 10 位写单列），
 * studentId7 是 DB 生成列派生的只读展示值。
 */
const form = reactive({
  studentIdInput: "",
  classId: "0",
  electiveClassId: "0",
  roleId: "0",
  status: "active",
  isTest: false,
})
const derivedStudentId7 = computed(() => normalizeStudentIdInput(form.studentIdInput).studentId7)
const confirmIdOpen = ref(false)
const pendingStudentId7 = ref("")
const pendingStudentId10 = ref("")
const confirmIdError = ref("")

/** 列表学号列：10 位原值优先，缺失用 7 位派生；title 同时给两个值便于核对 */
const studentIdTitle = (item: AdminUserItem): string => {
  const parts: string[] = []
  if (item.studentId10) parts.push("10 位：" + item.studentId10)
  if (item.studentId7) parts.push("7 位（派生）:" + item.studentId7)
  return parts.length > 0 ? parts.join(" · ") : "未填写学号"
}

const resetOpen = ref(false)
const resetUser = ref<AdminUserItem | null>(null)

/* 导出该生（E4；管理员）：行内入口 → 同步 CSV/TXT 弹窗 */
const exportDialogOpen = ref(false)
const exportTarget = ref<AdminUserItem | null>(null)
const exportTargetName = computed(() => {
  const item = exportTarget.value
  if (!item) return ""
  const name = String(item.name || item.username || "").trim() || "用户 #" + item.userId
  const studentId = String(item.studentId10 || item.studentId7 || "").trim()
  return studentId ? name + "（" + studentId + "）" : name
})

const openExport = (item: AdminUserItem) => {
  exportTarget.value = item
  exportDialogOpen.value = true
}

/* 群发消息（全站，管理员；后端只收 content，无标题字段） */
const userStore = useUserStore()
const canBroadcast = computed(() => userStore.isAdmin)
const broadcastOpen = ref(false)
const broadcastConfirmOpen = ref(false)
const broadcastContent = ref("")
const broadcasting = ref(false)
const broadcastError = ref("")

const openBroadcast = () => {
  broadcastContent.value = ""
  broadcastError.value = ""
  broadcastConfirmOpen.value = false
  broadcastOpen.value = true
}

const closeBroadcast = () => {
  if (broadcasting.value) return
  broadcastOpen.value = false
  broadcastConfirmOpen.value = false
}

const backToBroadcastCompose = () => {
  if (broadcasting.value) return
  broadcastConfirmOpen.value = false
  broadcastOpen.value = true
}

const openBroadcastConfirm = () => {
  const content = broadcastContent.value.trim()
  if (!content) {
    broadcastError.value = "消息内容不能为空"
    return
  }
  if (content.length > 1000) {
    broadcastError.value = "消息不能超过 1000 字"
    return
  }
  broadcastError.value = ""
  broadcastOpen.value = false
  broadcastConfirmOpen.value = true
}

const submitBroadcast = async () => {
  const content = broadcastContent.value.trim()
  if (!content || broadcasting.value) return
  broadcasting.value = true
  broadcastError.value = ""
  try {
    const response = await API.user.message.broadcast(content)
    if (!response.success) {
      broadcastError.value = response.message || "群发消息失败"
      return
    }
    const count = Number(response.data?.count) || 0
    Toast.success("群发成功，已发送给 " + count + " 人")
    broadcastOpen.value = false
    broadcastConfirmOpen.value = false
    broadcastContent.value = ""
    await loadUsers()
  } finally {
    broadcasting.value = false
  }
}

const loadUsers = async () => {
  loading.value = true
  error.value = ""
  try {
    const response = await API.admin.user.list({
      keyword: keyword.value,
      roleId: roleFilter.value,
      classId: classFilter.value,
      status: statusFilter.value as AdminUserStatus | "",
      page: page.value,
      pageSize: PAGE_SIZE,
    })
    if (!response.success) {
      error.value = response.message || "获取用户列表失败"
      return
    }
    const data: AdminUserListData = response.data
    users.value = data.list
    total.value = data.total
    page.value = data.page
  } finally {
    loading.value = false
  }
}

const loadClasses = async () => {
  const response = await API.user.classes.list()
  if (response.success) allClasses.value = response.data.list
}

const search = () => {
  keyword.value = keywordInput.value.trim()
  roleFilter.value = roleInput.value
  classFilter.value = Math.max(0, Number(classInput.value) || 0)
  statusFilter.value = statusInput.value
  page.value = 1
  void loadUsers()
}

const resetFilters = () => {
  keywordInput.value = ""
  roleInput.value = ""
  classInput.value = "0"
  statusInput.value = ""
  search()
}

const changePage = (next: number) => {
  if (loading.value) return
  const target = Math.min(Math.max(1, next), totalPages.value)
  if (target === page.value) return
  page.value = target
  void loadUsers()
}

const openEdit = (item: AdminUserItem) => {
  editTarget.value = item
  editError.value = ""
  form.studentIdInput = item.studentId10 || item.studentId7 || ""
  form.classId = String(item.classId || 0)
  form.electiveClassId = String(item.electiveClassId || 0)
  form.roleId = String(item.roleId || 0)
  form.status = String(item.status || "active")
  form.isTest = Boolean(item.isTest)
  editOpen.value = true
}

const closeEdit = () => {
  if (saving.value) return
  editOpen.value = false
}

/** 学号输入变化：清掉上一次的格式错误提示（派生 7 位由 computed 实时展示） */
const onStudentIdInput = () => {
  if (editError.value) editError.value = ""
}

/** v1 单列学号：只提交归一后的 10 位原值；空串 = 清空（后端兼容字段只写 student_id） */
const buildPayload = (studentId10: string): AdminUserUpdateOrgRequest => ({
  userId: editTarget.value?.userId || 0,
  studentId10,
  classId: Math.max(0, Number(form.classId) || 0),
  electiveClassId: Math.max(0, Number(form.electiveClassId) || 0),
  roleId: Number(form.roleId) || 0,
  status: form.status,
  isTest: form.isTest,
})

const submitEdit = async () => {
  if (!editTarget.value || saving.value) return
  const pair = normalizeStudentIdInput(form.studentIdInput)
  if (pair.error) {
    editError.value = pair.error
    return
  }
  const target = editTarget.value
  const idChanged = pair.studentId10 !== (target.studentId10 || "")
  if (idChanged) {
    pendingStudentId7.value = pair.studentId7
    pendingStudentId10.value = pair.studentId10
    confirmIdError.value = ""
    confirmIdOpen.value = true
    return
  }
  await save(pair.studentId10)
}

const confirmSave = async () => {
  if (saving.value) return
  const pair = normalizeStudentIdInput(pendingStudentId10.value || pendingStudentId7.value)
  if (pair.error) {
    confirmIdError.value = pair.error
    return
  }
  await save(pair.studentId10)
}

const save = async (studentId10: string) => {
  if (!editTarget.value || saving.value) return
  saving.value = true
  editError.value = ""
  confirmIdError.value = ""
  try {
    const response = await API.admin.user.updateOrg(buildPayload(studentId10))
    if (!response.success) {
      const message = response.message || "保存用户信息失败"
      if (confirmIdOpen.value) confirmIdError.value = message
      else editError.value = message
      return
    }
    Toast.success("用户信息已更新")
    confirmIdOpen.value = false
    editOpen.value = false
    await loadUsers()
  } finally {
    saving.value = false
  }
}

const openReset = (item: AdminUserItem) => {
  resetUser.value = item
  resetOpen.value = true
}

onMounted(async () => {
  await Promise.all([loadUsers(), loadClasses()])
})
</script>

<style scoped>
/* 只写布局；颜色字号走公共类。 */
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

.filter-row {
  display: flex;
  align-items: flex-end;
  gap: 8px 12px;
  flex-wrap: wrap;
  padding: 4px 0 12px;
}

.filter-grow {
  flex: 1 1 180px;
  min-width: 160px;
}

.filter-inp {
  height: 32px;
  font-size: 12px;
}

.filter-wide {
  min-width: 160px;
  max-width: 220px;
}

.admin-table-scroll {
  overflow-x: auto;
  min-width: 0;
}

.user-row {
  grid-template-columns:
    minmax(220px, 1.3fr) 92px 72px minmax(120px, 1fr) minmax(120px, 1fr)
    72px 72px 236px;
  height: 48px;
  min-width: 1104px;
  padding: 0 4px;
}

.user-main {
  display: flex;
  flex-direction: column;
  min-width: 0;
  gap: 2px;
}

.user-main .nm {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--ink);
  font-weight: var(--fw-medium);
}

.user-sid {
  font-family: var(--mono);
  font-size: 12px;
}

.class-cell {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--ink-3);
  font-size: 12px;
}

.user-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 6px;
  flex-wrap: nowrap;
}

.form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.form-span {
  grid-column: 1 / -1;
}

.form-grid .inp {
  height: 36px;
  font-size: 13px;
}

.check-row {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: var(--ink-2);
  cursor: pointer;
}

.check-row input {
  width: 16px;
  height: 16px;
  accent-color: var(--accent);
}

.admin-error {
  margin: 8px 0 0;
  color: var(--bad);
  font-size: 12px;
  line-height: 1.6;
}

.pager {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 12px;
  padding-top: 12px;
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

.broadcast-textarea {
  resize: vertical;
  min-height: 128px;
  height: auto;
  padding: 8px 10px;
  line-height: 1.7;
  font-family: var(--font);
}

.broadcast-meta {
  display: flex;
  justify-content: flex-end;
  margin-top: -4px;
}

.broadcast-warning {
  padding: 8px 10px;
  border-radius: var(--r-ctl);
  border: 1px dashed var(--bad);
  color: var(--bad);
  font-size: 12px;
  line-height: 1.7;
}

.broadcast-preview {
  max-height: 200px;
  overflow-y: auto;
  padding: 10px 12px;
  border-radius: var(--r-ctl);
  border: 1px solid var(--line-soft);
  background: var(--card-2);
  white-space: pre-wrap;
  word-break: break-word;
  line-height: 1.7;
  color: var(--ink);
}

@media (max-width: 640px) {
  .admin-actions {
    margin-left: 0;
  }

  .form-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
