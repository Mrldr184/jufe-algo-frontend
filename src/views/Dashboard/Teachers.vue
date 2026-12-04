<template>
  <div class="stack">
    <div class="strip admin-toolbar">
      <div class="admin-title">
        <b>教师账号</b>
        <span class="muted">教师（role3）通过邀请码注册 · 无 OJ · 不进后台</span>
      </div>
      <div class="admin-actions">
        <span class="muted num">共 {{ total }} 位</span>
        <AppButton size="sm" :disabled="loading" @click="loadTeachers">刷新</AppButton>
        <router-link class="link" to="/dashboard">← 后台首页</router-link>
      </div>
    </div>

    <section class="card">
      <div class="card-h">
        <div class="card-t">教师列表</div>
        <div class="card-s">禁用后立即强制下线；重置密码返回一次性临时密码</div>
        <div class="r"><span class="muted num">角色筛选固定为教师</span></div>
      </div>
      <div class="card-b">
        <div class="filter-row">
          <input
            v-model="keywordInput"
            class="inp filter-inp filter-grow"
            type="search"
            placeholder="搜索姓名 / 用户名"
            @keydown.enter.prevent="search"
          />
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

        <ErrorState v-if="error" title="教师列表加载失败" :message="error" @retry="loadTeachers" />
        <LoadingState
          v-else-if="loading && teachers.length === 0"
          title="教师"
          subtitle="正在加载教师账号"
        />
        <EmptyState
          v-else-if="!loading && teachers.length === 0"
          icon="inbox"
          title="没有匹配的教师账号"
          description="教师通过邀请码注册后会出现在这里；可通过关键词或状态筛选。"
        >
          <AppButton size="sm" @click="resetFilters">清空筛选</AppButton>
        </EmptyState>
        <div v-else class="admin-table-scroll">
          <div class="tbl th teacher-row">
            <span>教师</span>
            <span class="hide-860">邮箱</span>
            <span class="hide-640">邀请码注册</span>
            <span>状态</span>
            <span class="hide-1024">创建时间</span>
            <span class="teacher-actions-h">操作</span>
          </div>
          <div v-for="teacher in teachers" :key="teacher.userId" class="tbl teacher-row">
            <span class="who">
              <span class="avatar">
                <img v-if="teacher.avatar" :src="teacher.avatar" alt="" />
                <template v-else>{{
                  (teacher.name || teacher.username || "?").slice(0, 1)
                }}</template>
              </span>
              <span class="teacher-main">
                <span class="nm" :title="teacher.name">{{ teacher.name || teacher.username }}</span>
                <span class="muted num">@{{ teacher.username }} · #{{ teacher.userId }}</span>
              </span>
            </span>
            <span class="hide-860 teacher-cell" :title="teacher.email">{{
              teacher.email || "—"
            }}</span>
            <span class="hide-640 muted">邀请码注册</span>
            <span>
              <span class="st" :class="userStatusClass(teacher.status)">{{
                userStatusLabel(teacher.status)
              }}</span>
            </span>
            <span class="num hide-1024">{{ formatAdminDateTime(teacher.createdAt) }}</span>
            <span class="teacher-actions">
              <AppButton
                v-if="teacher.status === 'active'"
                size="sm"
                variant="danger"
                @click="openToggle(teacher, 'disabled')"
              >
                禁用
              </AppButton>
              <AppButton v-else size="sm" @click="openToggle(teacher, 'active')">启用</AppButton>
              <AppButton size="sm" @click="openReset(teacher)">重置密码</AppButton>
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

    <AppModal
      :open="toggleOpen"
      :title="toggleStatus === 'disabled' ? '禁用教师账号？' : '启用教师账号？'"
      :subtitle="toggleTarget ? toggleTarget.name || toggleTarget.username : ''"
      @close="toggleOpen = false"
    >
      <div class="dlg-form">
        <p v-if="toggleStatus === 'disabled'" class="dlg-hint">
          禁用后该教师会立即被强制下线，无法再登录；已发布内容保留。可随时重新启用。
        </p>
        <p v-else class="dlg-hint">启用后该教师可重新登录；角色与无 OJ 限制不变。</p>
        <p v-if="toggleError" class="admin-error">{{ toggleError }}</p>
      </div>
      <template #footer>
        <AppButton size="sm" :disabled="toggling" @click="toggleOpen = false">取消</AppButton>
        <AppButton
          size="sm"
          :variant="toggleStatus === 'disabled' ? 'danger' : 'primary'"
          :disabled="toggling"
          @click="submitToggle"
        >
          {{ toggling ? "提交中…" : toggleStatus === "disabled" ? "确认禁用" : "确认启用" }}
        </AppButton>
      </template>
    </AppModal>

    <ResetPasswordDialog :open="resetOpen" :user="resetUser" @close="resetOpen = false" />
  </div>
</template>

<script setup lang="ts">
/**
 * 教师账号管理（spec §6.2 / §11.2）：教师（roleId=3）列表、禁用/启用、重置密码。
 * 教师由邀请码注册、无 OJ、不进后台（adminGuard 仅放管理员）；仅管理员可访问。
 */
import { computed, onMounted, ref } from "vue"
import API, { type AdminUserItem, type AdminUserStatus } from "@/utils/api"
import Toast from "@/utils/toast"
import AppButton from "@/components/ui/AppButton.vue"
import AppModal from "@/components/ui/AppModal.vue"
import EmptyState from "@/components/states/EmptyState.vue"
import ErrorState from "@/components/states/ErrorState.vue"
import LoadingState from "@/components/states/LoadingState.vue"
import ResetPasswordDialog from "@/components/admin/ResetPasswordDialog.vue"
import {
  formatAdminDateTime,
  USER_STATUS_OPTIONS,
  userStatusClass,
  userStatusLabel,
} from "@/utils/admin"

defineOptions({ name: "DashboardTeachers" })

const PAGE_SIZE = 20

const teachers = ref<AdminUserItem[]>([])
const total = ref(0)
const page = ref(1)
const loading = ref(false)
const error = ref("")
const keywordInput = ref("")
const keyword = ref("")
const statusInput = ref("")
const statusFilter = ref("")
const totalPages = computed(() => Math.max(1, Math.ceil(total.value / PAGE_SIZE)))

const toggleOpen = ref(false)
const toggleTarget = ref<AdminUserItem | null>(null)
const toggleStatus = ref<"disabled" | "active">("disabled")
const toggling = ref(false)
const toggleError = ref("")

const resetOpen = ref(false)
const resetUser = ref<AdminUserItem | null>(null)

const loadTeachers = async () => {
  loading.value = true
  error.value = ""
  try {
    const response = await API.admin.user.list({
      roleId: "3",
      keyword: keyword.value,
      status: statusFilter.value as AdminUserStatus | "",
      page: page.value,
      pageSize: PAGE_SIZE,
    })
    if (!response.success) {
      error.value = response.message || "获取教师列表失败"
      return
    }
    teachers.value = response.data.list
    total.value = response.data.total
    page.value = response.data.page
  } finally {
    loading.value = false
  }
}

const search = () => {
  keyword.value = keywordInput.value.trim()
  statusFilter.value = statusInput.value
  page.value = 1
  void loadTeachers()
}

const resetFilters = () => {
  keywordInput.value = ""
  statusInput.value = ""
  search()
}

const changePage = (next: number) => {
  if (loading.value) return
  const target = Math.min(Math.max(1, next), totalPages.value)
  if (target === page.value) return
  page.value = target
  void loadTeachers()
}

const openToggle = (teacher: AdminUserItem, next: "disabled" | "active") => {
  toggleTarget.value = teacher
  toggleStatus.value = next
  toggleError.value = ""
  toggleOpen.value = true
}

const submitToggle = async () => {
  if (!toggleTarget.value || toggling.value) return
  toggling.value = true
  toggleError.value = ""
  try {
    const response = await API.admin.user.updateOrg({
      userId: toggleTarget.value.userId,
      status: toggleStatus.value,
    })
    if (!response.success) {
      toggleError.value = response.message || "更新教师状态失败"
      return
    }
    Toast.success(toggleStatus.value === "disabled" ? "教师账号已禁用" : "教师账号已启用")
    toggleOpen.value = false
    await loadTeachers()
  } finally {
    toggling.value = false
  }
}

const openReset = (teacher: AdminUserItem) => {
  resetUser.value = teacher
  resetOpen.value = true
}

onMounted(() => {
  void loadTeachers()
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
  max-width: 320px;
}

.filter-inp {
  height: 32px;
  font-size: 12px;
}

.admin-table-scroll {
  overflow-x: auto;
  min-width: 0;
}

.teacher-row {
  grid-template-columns: minmax(220px, 1.3fr) minmax(180px, 1fr) 112px 72px 152px 200px;
  height: 52px;
  min-width: 980px;
  padding: 0 4px;
}

.teacher-main {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.teacher-main .nm {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--ink);
  font-weight: var(--fw-medium);
}

.teacher-cell {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--ink-3);
  font-size: 12px;
}

.teacher-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 6px;
  flex-wrap: nowrap;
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

.admin-error {
  margin: 0;
  color: var(--bad);
  font-size: 12px;
  line-height: 1.6;
}

@media (max-width: 640px) {
  .admin-actions {
    margin-left: 0;
  }
}
</style>
