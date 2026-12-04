<template>
  <div class="stack">
    <div class="strip admin-toolbar">
      <div class="admin-title">
        <b>团队管理</b>
        <span class="muted">全站团队 · 强制解散 / 移出成员（不能移出组长）</span>
      </div>
      <div class="admin-actions">
        <span class="muted num">共 {{ total }} 支</span>
        <AppButton size="sm" :disabled="loading" @click="loadTeams">刷新</AppButton>
        <router-link class="link" to="/dashboard">← 后台首页</router-link>
      </div>
    </div>

    <section class="card">
      <div class="card-h">
        <div class="card-t">全站团队</div>
        <div class="card-s">申请制团队 · 小组长负责审批</div>
        <div class="r"><span v-if="loading" class="spin" aria-hidden="true"></span></div>
      </div>
      <div class="card-b">
        <div class="filter-row">
          <input
            v-model="keywordInput"
            class="inp filter-inp filter-grow"
            type="search"
            placeholder="搜索队名"
            @keydown.enter.prevent="search"
          />
          <div class="seg-tabs" role="tablist" aria-label="团队状态">
            <button
              v-for="tab in STATUS_TABS"
              :key="tab.key"
              type="button"
              class="t"
              :class="{ on: statusFilter === tab.key }"
              @click="switchStatus(tab.key)"
            >
              {{ tab.label }}
            </button>
          </div>
          <AppButton size="sm" variant="primary" :disabled="loading" @click="search"
            >搜索</AppButton
          >
        </div>

        <ErrorState v-if="error" title="团队列表加载失败" :message="error" @retry="loadTeams" />
        <LoadingState
          v-else-if="loading && teams.length === 0"
          title="团队"
          subtitle="正在加载团队"
        />
        <EmptyState
          v-else-if="!loading && teams.length === 0"
          icon="search"
          title="没有匹配的团队"
          description="换一个关键词，或清空搜索查看全部团队。"
        >
          <AppButton size="sm" @click="resetSearch">清空搜索</AppButton>
        </EmptyState>
        <div v-else class="admin-table-scroll">
          <div class="tbl th team-row">
            <span>团队</span>
            <span class="hide-640">队长</span>
            <span class="num">人数</span>
            <span>状态</span>
            <span class="hide-1024">创建时间</span>
            <span class="team-actions-h">操作</span>
          </div>
          <div v-for="team in teams" :key="team.id" class="tbl team-row">
            <span class="team-main">
              <span class="team-name" :title="team.name">{{ team.name }}</span>
              <span class="muted team-intro" :title="team.intro">{{
                team.intro || "暂无简介"
              }}</span>
            </span>
            <span class="hide-640 team-leader" :title="team.leaderName">{{ team.leaderName }}</span>
            <span class="num">{{ team.members }} / 10</span>
            <span
              ><span class="st" :class="team.status === 'active' ? 'ok' : 'none'">{{
                team.status === "active" ? "正常" : "已解散"
              }}</span></span
            >
            <span class="num hide-1024">{{ formatAdminDateTime(team.createdAt) }}</span>
            <span class="team-actions">
              <AppButton size="sm" @click="openMembers(team)">成员</AppButton>
              <AppButton
                v-if="team.status === 'active'"
                size="sm"
                variant="danger"
                @click="openDisband(team)"
              >
                强制解散
              </AppButton>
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

    <!-- 成员管理 -->
    <AppModal
      :open="membersOpen"
      :title="'成员管理 · ' + (membersTeam?.name || '')"
      :subtitle="
        membersDetail
          ? membersDetail.team.members + ' / 10 人 · 组长 ' + (membersDetail.team.leaderName || '—')
          : ''
      "
      :width="640"
      @close="membersOpen = false"
    >
      <div class="dlg-form">
        <ErrorState
          v-if="membersError"
          title="成员加载失败"
          :message="membersError"
          @retry="reloadMembers"
        />
        <LoadingState v-else-if="membersLoading" title="成员" subtitle="正在加载" :height="80" />
        <div v-else-if="membersDetail" class="rows">
          <div
            v-for="member in membersDetail.members"
            :key="member.userId"
            class="row s member-row"
          >
            <span class="grow member-name" :title="member.name || member.username">
              {{ member.name || member.username }}
              <span class="muted">@{{ member.username }}</span>
            </span>
            <span v-if="member.role === 'leader'" class="badge wa">组长</span>
            <span v-else class="num member-ac">{{ member.totalAc }} AC</span>
            <AppButton
              v-if="member.role !== 'leader'"
              size="sm"
              variant="danger"
              @click="openRemove(member)"
            >
              移出
            </AppButton>
          </div>
        </div>
        <p class="note">组长不能直接移出；如需处理组长问题，请使用「强制解散」。</p>
      </div>
    </AppModal>

    <!-- 强制解散 -->
    <AppModal
      :open="disbandOpen"
      title="强制解散团队？"
      :subtitle="disbandTarget ? disbandTarget.name : ''"
      @close="disbandOpen = false"
    >
      <div class="dlg-form">
        <p class="dlg-hint">
          解散后团队与成员关系立即失效，成员可以重新申请加入其它团队；该操作不可恢复。
          请输入团队名称二次确认：
        </p>
        <label class="fld">
          <span>团队名称</span>
          <input
            v-model="disbandConfirm"
            class="inp"
            type="text"
            maxlength="64"
            :placeholder="disbandTarget?.name"
            :disabled="disbanding"
          />
        </label>
        <p v-if="disbandError" class="admin-error">{{ disbandError }}</p>
      </div>
      <template #footer>
        <AppButton size="sm" :disabled="disbanding" @click="disbandOpen = false">取消</AppButton>
        <AppButton size="sm" variant="danger" :disabled="disbanding" @click="submitDisband">
          {{ disbanding ? "解散中…" : "确认解散" }}
        </AppButton>
      </template>
    </AppModal>

    <!-- 移出成员 -->
    <AppModal
      :open="removeOpen"
      title="移出团队成员"
      :subtitle="removeTarget?.name || removeTarget?.username || ''"
      @close="removeOpen = false"
    >
      <div class="dlg-form">
        <p class="dlg-hint">
          将把「{{
            removeTarget?.name || removeTarget?.username
          }}」移出团队；被移出后可重新申请加入。
        </p>
        <p v-if="removeError" class="admin-error">{{ removeError }}</p>
      </div>
      <template #footer>
        <AppButton size="sm" :disabled="removing" @click="removeOpen = false">取消</AppButton>
        <AppButton size="sm" variant="danger" :disabled="removing" @click="submitRemove">
          {{ removing ? "移出中…" : "确认移出" }}
        </AppButton>
      </template>
    </AppModal>
  </div>
</template>

<script setup lang="ts">
/**
 * 团队管理（spec §7.5 / §11.2；B2/B6）：全站团队搜索/分页、强制解散（confirmName）、
 * 成员查看与移出（不能移出组长）。仅管理员（路由 adminGuard + 后端 403）。
 */
import { computed, onMounted, ref } from "vue"
import API, { type AdminTeamListItem, type TeamDetailData, type TeamMemberInfo } from "@/utils/api"
import Toast from "@/utils/toast"
import AppButton from "@/components/ui/AppButton.vue"
import AppModal from "@/components/ui/AppModal.vue"
import EmptyState from "@/components/states/EmptyState.vue"
import ErrorState from "@/components/states/ErrorState.vue"
import LoadingState from "@/components/states/LoadingState.vue"
import { formatAdminDateTime } from "@/utils/admin"

defineOptions({ name: "DashboardTeams" })

type StatusFilter = "" | "active" | "disbanded"
const STATUS_TABS: Array<{ key: StatusFilter; label: string }> = [
  { key: "", label: "全部" },
  { key: "active", label: "正常" },
  { key: "disbanded", label: "已解散" },
]
const PAGE_SIZE = 20

const teams = ref<AdminTeamListItem[]>([])
const total = ref(0)
const page = ref(1)
const loading = ref(false)
const error = ref("")
const keywordInput = ref("")
const keyword = ref("")
const statusFilter = ref<StatusFilter>("")
const totalPages = computed(() => Math.max(1, Math.ceil(total.value / PAGE_SIZE)))

const membersOpen = ref(false)
const membersTeam = ref<AdminTeamListItem | null>(null)
const membersDetail = ref<TeamDetailData | null>(null)
const membersLoading = ref(false)
const membersError = ref("")

const disbandOpen = ref(false)
const disbandTarget = ref<AdminTeamListItem | null>(null)
const disbandConfirm = ref("")
const disbanding = ref(false)
const disbandError = ref("")

const removeOpen = ref(false)
const removeTarget = ref<TeamMemberInfo | null>(null)
const removing = ref(false)
const removeError = ref("")

const loadTeams = async () => {
  loading.value = true
  error.value = ""
  try {
    const response = await API.admin.team.list({
      keyword: keyword.value,
      status: statusFilter.value || undefined,
      page: page.value,
      pageSize: PAGE_SIZE,
    })
    if (!response.success) {
      error.value = response.message || "获取团队列表失败"
      return
    }
    teams.value = response.data.list
    total.value = response.data.total
    page.value = response.data.page
  } finally {
    loading.value = false
  }
}

const search = () => {
  keyword.value = keywordInput.value.trim()
  page.value = 1
  void loadTeams()
}

const resetSearch = () => {
  keywordInput.value = ""
  search()
}

const switchStatus = (next: StatusFilter) => {
  if (statusFilter.value === next) return
  statusFilter.value = next
  page.value = 1
  void loadTeams()
}

const changePage = (next: number) => {
  if (loading.value) return
  const target = Math.min(Math.max(1, next), totalPages.value)
  if (target === page.value) return
  page.value = target
  void loadTeams()
}

const reloadMembers = () => {
  if (membersTeam.value) void loadMembers(membersTeam.value)
}

const loadMembers = async (team: AdminTeamListItem) => {
  membersLoading.value = true
  membersError.value = ""
  try {
    const response = await API.user.team.detail(team.id)
    if (!response.success) {
      membersError.value = response.message || "获取成员失败"
      membersDetail.value = null
      return
    }
    membersDetail.value = response.data
  } finally {
    membersLoading.value = false
  }
}

const openMembers = (team: AdminTeamListItem) => {
  membersTeam.value = team
  membersDetail.value = null
  membersError.value = ""
  membersOpen.value = true
  void loadMembers(team)
}

const openDisband = (team: AdminTeamListItem) => {
  disbandTarget.value = team
  disbandConfirm.value = ""
  disbandError.value = ""
  disbandOpen.value = true
}

const submitDisband = async () => {
  if (!disbandTarget.value || disbanding.value) return
  if (disbandConfirm.value.trim() !== disbandTarget.value.name) {
    disbandError.value = "输入的团队名称与当前队名不一致"
    return
  }
  disbanding.value = true
  disbandError.value = ""
  try {
    const response = await API.admin.team.disband({
      teamId: disbandTarget.value.id,
      confirmName: disbandConfirm.value.trim(),
    })
    if (!response.success) {
      disbandError.value = response.message || "强制解散团队失败"
      return
    }
    Toast.success("团队已强制解散")
    disbandOpen.value = false
    await loadTeams()
  } finally {
    disbanding.value = false
  }
}

const openRemove = (member: TeamMemberInfo) => {
  removeTarget.value = member
  removeError.value = ""
  removeOpen.value = true
}

const submitRemove = async () => {
  if (!removeTarget.value || !membersTeam.value || removing.value) return
  removing.value = true
  removeError.value = ""
  try {
    const response = await API.admin.team.memberRemove({
      teamId: membersTeam.value.id,
      userId: removeTarget.value.userId,
    })
    if (!response.success) {
      removeError.value = response.message || "移出成员失败"
      return
    }
    Toast.success("成员已移出团队")
    removeOpen.value = false
    removeTarget.value = null
    await Promise.all([loadMembers(membersTeam.value), loadTeams()])
  } finally {
    removing.value = false
  }
}

onMounted(() => {
  void loadTeams()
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
  align-items: center;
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

.team-row {
  grid-template-columns: minmax(220px, 1.4fr) 100px 64px 72px 152px 200px;
  height: 52px;
  min-width: 900px;
  padding: 0 4px;
}

.team-main {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.team-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--ink);
  font-weight: var(--fw-medium);
}

.team-intro {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.team-leader {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.team-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 6px;
  flex-wrap: nowrap;
}

.member-row {
  gap: 8px;
}

.member-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.member-ac {
  flex: none;
  font-size: 11px;
  color: var(--ink-3);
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
