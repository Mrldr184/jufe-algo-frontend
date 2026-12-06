<template>
  <div class="stack">
    <div class="cd-top">
      <router-link class="link" to="/teams">← 团队列表</router-link>
    </div>

    <LoadingState v-if="loading" title="团队详情" subtitle="正在加载成员与统计" />

    <div v-else-if="loadError" class="card">
      <div class="card-b">
        <ErrorState title="团队详情加载失败" :message="loadError" @retry="loadDetail" />
      </div>
    </div>

    <template v-else-if="detail">
      <!-- 标题区：队名 / 状态 / 组长 / 人数 / 创建时间 + 角色动作 -->
      <div class="cd-head">
        <div class="cd-info">
          <div class="cd-title">
            <span class="cd-name" :title="team.name">{{ team.name }}</span>
            <span class="badge" :class="team.status === 'active' ? 'ac' : 'other'">{{
              team.status === "active" ? "招募中" : "已解散"
            }}</span>
          </div>
          <div class="cd-meta">
            <span>组长 {{ team.leaderName || "—" }}</span>
            <span>·</span>
            <span class="num">含队长 {{ team.members }} / {{ TEAM_MAX_MEMBERS }} 人</span>
            <span>·</span>
            <span>创建于 {{ formatTeamDate(team.createdAt) }}</span>
          </div>
          <p class="team-intro" :title="team.intro">{{ team.intro || "暂无团队简介" }}</p>
        </div>
        <div class="cd-right team-head-actions">
          <span v-if="isTeacher" class="ro">教师 · 只读</span>
          <template v-else-if="team.status === 'active'">
            <template v-if="isLeader">
              <AppButton size="sm" @click="openEdit">编辑资料</AppButton>
              <AppButton size="sm" variant="danger" @click="openDisband(false)">解散团队</AppButton>
            </template>
            <template v-else-if="isMember">
              <AppButton size="sm" variant="danger" @click="openLeave">退出团队</AppButton>
            </template>
            <template v-else-if="myStatus === 'applied'">
              <span class="st wait">申请待审批</span>
            </template>
            <template v-else>
              <AppButton
                size="sm"
                variant="primary"
                :disabled="team.members >= TEAM_MAX_MEMBERS"
                :title="team.members >= TEAM_MAX_MEMBERS ? '团队已满员（含队长 10 人）' : undefined"
                @click="openApply"
              >
                {{ team.members >= TEAM_MAX_MEMBERS ? "已满员" : "申请加入" }}
              </AppButton>
            </template>
            <AppButton
              v-if="isAdmin && !isLeader"
              size="sm"
              variant="danger"
              @click="openDisband(true)"
            >
              强制解散
            </AppButton>
          </template>
        </div>
      </div>

      <!-- 统计条：本周 AC 合计 / 人均 AC / 本周活跃人数 / 生涯 AC 合计 -->
      <div class="strip">
        <div class="m">
          <span>成员</span><b>{{ stats.members }}</b>
        </div>
        <div class="m">
          <span>本周 AC</span><b>{{ stats.weekAc }}</b>
        </div>
        <div class="m">
          <span>人均 AC</span><b>{{ stats.avgAc }}</b>
        </div>
        <div class="m">
          <span>本周活跃</span><b>{{ stats.activeMembers }}</b
          ><span>人</span>
        </div>
        <div class="m">
          <span>生涯 AC</span><b>{{ stats.totalAc }}</b>
        </div>
      </div>

      <div class="grid2">
        <!-- 成员表：含成员生涯 AC / 本周 AC；队内排行榜等 B5 的 ranking 重写后再接 -->
        <section class="card">
          <div class="card-h">
            <div class="card-t">成员</div>
            <div class="card-s hide-640">组长在前 · 按加入时间排序</div>
            <div class="r">
              <span class="muted num">{{ members.length }} 人</span>
              <AppButton v-if="isStaff" size="sm" @click="exportDialogOpen = true"
                >导出队伍包</AppButton
              >
            </div>
          </div>
          <div class="card-b">
            <EmptyState
              v-if="members.length === 0"
              icon="inbox"
              title="还没有成员"
              description="团队刚解散或数据异常，请返回列表刷新。"
            />
            <template v-else>
              <div class="tbl th tmrow">
                <span>成员</span>
                <span class="num">生涯 AC</span>
                <span class="num">本周 AC</span>
                <span class="tm-actions tm-actions-h"></span>
              </div>
              <div v-for="member in members" :key="member.userId" class="tbl tmrow">
                <span class="who">
                  <span class="avatar">
                    <img v-if="member.avatar" :src="member.avatar" alt="" />
                    <template v-else>{{ memberInitial(member) }}</template>
                  </span>
                  <span class="nm" :title="memberDisplayName(member)">{{
                    memberDisplayName(member)
                  }}</span>
                  <span v-if="member.role === 'leader'" class="me-tag">组长</span>
                  <span v-if="member.userId === currentUserId" class="me-tag">我</span>
                </span>
                <span class="num">{{ member.totalAc }}</span>
                <span class="num">{{ member.weekAc }}</span>
                <span class="tm-actions">
                  <template v-if="!isTeacher && team.status === 'active'">
                    <template v-if="isLeader && isOrdinaryMember(member)">
                      <a class="link" @click.prevent="openTransfer(member)">转让</a>
                      <a class="link tm-danger" @click.prevent="openRemove(member, false)">移出</a>
                    </template>
                    <template v-else-if="isAdmin && !isLeader && isOrdinaryMember(member)">
                      <a class="link tm-danger" @click.prevent="openRemove(member, true)">踢出</a>
                    </template>
                  </template>
                </span>
              </div>
            </template>
          </div>
        </section>

        <div class="col">
          <!-- 待审批：组长可审；管理员可见（不参与日常审批，spec §7.2-4） -->
          <section v-if="canViewPending && team.status === 'active'" class="card">
            <div class="card-h">
              <div class="card-t">待审批</div>
              <div class="card-s">{{ isLeader ? "通过后自动入队" : "仅组长可审批" }}</div>
              <div v-if="detail.pendingCount > 0" class="r">
                <span class="badge ac">{{ detail.pendingCount }}</span>
              </div>
            </div>
            <div class="card-b">
              <EmptyState
                v-if="pendingApplications.length === 0"
                icon="inbox"
                title="没有待审批申请"
                description="同学在团队列表申请加入后会出现在这里。"
              />
              <div v-else class="rows">
                <div
                  v-for="application in pendingApplications"
                  :key="application.id"
                  class="row tall pending-row"
                >
                  <div class="grow">
                    <span class="r1" :title="application.userName">{{
                      application.userName || "用户 " + application.userId
                    }}</span>
                    <span class="r2">
                      <span
                        class="pending-reason"
                        :title="application.reason || '未填写申请理由'"
                        >{{ application.reason || "未填写申请理由" }}</span
                      >
                      <span class="num">{{ formatTeamDateTime(application.createdAt) }}</span>
                    </span>
                  </div>
                  <template v-if="isLeader">
                    <AppButton
                      size="sm"
                      variant="primary"
                      :disabled="reviewingId === application.id"
                      :title="
                        team.members >= TEAM_MAX_MEMBERS ? '团队已满员，需先移出成员' : undefined
                      "
                      @click="submitReview(application, true)"
                    >
                      {{ reviewingId === application.id ? "处理中…" : "通过" }}
                    </AppButton>
                    <AppButton
                      size="sm"
                      :disabled="reviewingId === application.id"
                      @click="submitReview(application, false)"
                    >
                      拒绝
                    </AppButton>
                  </template>
                  <span v-else class="st wait">待组长审批</span>
                </div>
              </div>
            </div>
          </section>

          <!-- 公告 -->
          <section class="card">
            <div class="card-h">
              <div class="card-t">公告</div>
              <div class="card-s">组长可编辑</div>
              <div class="r">
                <AppButton
                  v-if="isLeader && team.status === 'active' && !isTeacher"
                  size="sm"
                  @click="openEdit"
                >
                  编辑
                </AppButton>
              </div>
            </div>
            <div class="card-b">
              <p v-if="team.announcement" class="team-announcement">{{ team.announcement }}</p>
              <p v-else class="muted team-announcement">暂无公告</p>
            </div>
          </section>

          <!-- 我的申请状态：未入队时展示（打开 /teams 才会清红点，这里只读） -->
          <section v-if="!isMember && team.status === 'active'" class="card">
            <div class="card-h">
              <div class="card-t">我的申请</div>
              <div v-if="myApplication && myApplication.unread" class="r">
                <span class="badge ac">新结果</span>
              </div>
            </div>
            <div class="card-b">
              <div v-if="myApplication" class="my-app">
                <div class="my-app-row">
                  <span class="muted">状态</span>
                  <span class="st" :class="teamApplicationStatusClass(myApplication.status)">{{
                    teamApplicationStatusLabel(myApplication.status)
                  }}</span>
                </div>
                <div class="my-app-row">
                  <span class="muted">提交时间</span>
                  <span class="num my-app-value">{{
                    formatTeamDateTime(myApplication.createdAt)
                  }}</span>
                </div>
                <div v-if="myApplication.reviewedAt" class="my-app-row">
                  <span class="muted">处理时间</span>
                  <span class="num my-app-value">{{
                    formatTeamDateTime(myApplication.reviewedAt)
                  }}</span>
                </div>
                <div class="my-app-row">
                  <span class="muted">申请理由</span>
                  <span class="my-app-value my-app-reason">{{
                    myApplication.reason || "未填写"
                  }}</span>
                </div>
              </div>
              <EmptyState
                v-else
                icon="inbox"
                title="还没有申请加入这个团队"
                description="点右上角「申请加入」，组长审批通过后即可入队。"
              >
                <AppButton
                  v-if="!isTeacher"
                  size="sm"
                  variant="primary"
                  :disabled="team.members >= TEAM_MAX_MEMBERS"
                  @click="openApply"
                >
                  {{ team.members >= TEAM_MAX_MEMBERS ? "已满员" : "申请加入" }}
                </AppButton>
              </EmptyState>
            </div>
          </section>
        </div>
      </div>
    </template>

    <!-- 编辑团队资料（组长） -->
    <AppModal :open="dialog === 'edit'" title="编辑团队资料" @close="closeDialog">
      <div class="dlg-form">
        <label class="fld">
          <span>团队名称</span>
          <input
            v-model="editForm.name"
            class="inp"
            type="text"
            name="teamName"
            maxlength="64"
            placeholder="1-64 个字符，全站团队内不区分大小写唯一"
          />
        </label>
        <label class="fld">
          <span>团队简介</span>
          <textarea
            v-model="editForm.intro"
            class="inp team-textarea"
            name="teamIntro"
            rows="2"
            maxlength="500"
            placeholder="≤500 字"
          ></textarea>
        </label>
        <label class="fld">
          <span>团队公告</span>
          <textarea
            v-model="editForm.announcement"
            class="inp team-textarea"
            name="teamAnnouncement"
            rows="3"
            maxlength="2000"
            placeholder="训练安排、队规等，≤2000 字"
          ></textarea>
        </label>
        <p v-if="dialogError" class="dlg-error">{{ dialogError }}</p>
      </div>
      <template #footer>
        <AppButton size="sm" :disabled="submitting" @click="closeDialog">取消</AppButton>
        <AppButton size="sm" variant="primary" :disabled="submitting" @click="submitEdit">
          {{ submitting ? "保存中…" : "保存" }}
        </AppButton>
      </template>
    </AppModal>

    <!-- 申请加入 -->
    <AppModal
      :open="dialog === 'apply'"
      :title="'申请加入「' + team.name + '」'"
      :subtitle="'申请中不占名额，组长审批通过后入队；含队长最多 ' + TEAM_MAX_MEMBERS + ' 人'"
      @close="closeDialog"
    >
      <div class="dlg-form">
        <label class="fld">
          <span>申请理由（可选）</span>
          <textarea
            v-model="applyReason"
            class="inp team-textarea"
            name="applyReason"
            rows="3"
            maxlength="200"
            placeholder="简单介绍自己或加入原因，≤200 字"
          ></textarea>
        </label>
        <p v-if="dialogError" class="dlg-error">{{ dialogError }}</p>
      </div>
      <template #footer>
        <AppButton size="sm" :disabled="submitting" @click="closeDialog">取消</AppButton>
        <AppButton size="sm" variant="primary" :disabled="submitting" @click="submitApply">
          {{ submitting ? "提交中…" : "提交申请" }}
        </AppButton>
      </template>
    </AppModal>

    <!-- 退出团队 -->
    <AppModal :open="dialog === 'leave'" title="退出团队" @close="closeDialog">
      <p class="dlg-text">确定退出团队「{{ team.name }}」吗？退出后可以重新申请加入其他团队。</p>
      <p v-if="dialogError" class="dlg-error">{{ dialogError }}</p>
      <template #footer>
        <AppButton size="sm" :disabled="submitting" @click="closeDialog">取消</AppButton>
        <AppButton size="sm" variant="danger" :disabled="submitting" @click="submitLeave">
          {{ submitting ? "退出中…" : "确认退出" }}
        </AppButton>
      </template>
    </AppModal>

    <!-- 解散 / 管理员强制解散：confirmName 二次确认 -->
    <AppModal
      :open="dialog === 'disband' || dialog === 'adminDisband'"
      :title="dialog === 'adminDisband' ? '管理员强制解散' : '解散团队'"
      @close="closeDialog"
    >
      <div class="dlg-form">
        <p class="dlg-text">
          {{
            dialog === "adminDisband"
              ? "强制解散后成员立即变为无团队，待审批申请一并取消；该操作不可撤销。"
              : "解散后所有成员立即变为无团队，待审批申请一并取消；该操作不可撤销。"
          }}
        </p>
        <p class="dlg-text">
          请输入当前队名
          <b class="mono">{{ team.name }}</b>
          以确认：
        </p>
        <label class="fld">
          <span>确认队名</span>
          <input
            v-model="confirmName"
            class="inp"
            type="text"
            name="confirmName"
            :placeholder="team.name"
            @keydown.enter.prevent="submitDisband"
          />
        </label>
        <p v-if="dialogError" class="dlg-error">{{ dialogError }}</p>
      </div>
      <template #footer>
        <AppButton size="sm" :disabled="submitting" @click="closeDialog">取消</AppButton>
        <AppButton
          size="sm"
          variant="danger"
          :disabled="submitting || confirmName.trim() !== team.name"
          @click="submitDisband"
        >
          {{ submitting ? "解散中…" : dialog === "adminDisband" ? "强制解散" : "确认解散" }}
        </AppButton>
      </template>
    </AppModal>

    <!-- 移出 / 管理员踢人 -->
    <AppModal
      :open="dialog === 'remove' || dialog === 'adminRemove'"
      :title="dialog === 'adminRemove' ? '管理员踢出成员' : '移出成员'"
      @close="closeDialog"
    >
      <p class="dlg-text">
        确定把
        <b>{{ targetMember ? memberDisplayName(targetMember) : "" }}</b>
        移出团队「{{ team.name }}」吗？移出后可重新申请加入。
      </p>
      <p v-if="dialogError" class="dlg-error">{{ dialogError }}</p>
      <template #footer>
        <AppButton size="sm" :disabled="submitting" @click="closeDialog">取消</AppButton>
        <AppButton size="sm" variant="danger" :disabled="submitting" @click="submitRemove">
          {{ submitting ? "处理中…" : "确认移出" }}
        </AppButton>
      </template>
    </AppModal>

    <!-- 转让组长 -->
    <AppModal :open="dialog === 'transfer'" title="转让组长" @close="closeDialog">
      <p class="dlg-text">
        确定把组长转让给
        <b>{{ targetMember ? memberDisplayName(targetMember) : "" }}</b>
        吗？转让后你降为普通成员，将失去审批 / 移人 / 解散权限。
      </p>
      <p v-if="dialogError" class="dlg-error">{{ dialogError }}</p>
      <template #footer>
        <AppButton size="sm" :disabled="submitting" @click="closeDialog">取消</AppButton>
        <AppButton size="sm" variant="primary" :disabled="submitting" @click="submitTransfer">
          {{ submitting ? "转让中…" : "确认转让" }}
        </AppButton>
      </template>
    </AppModal>

    <!-- 导出队伍包（staff；异步 ZIP，03 §9.2 E3） -->
    <ExportDialog
      :open="exportDialogOpen"
      scope="team"
      :target-id="teamId"
      :target-name="teamExportTargetName"
      @close="exportDialogOpen = false"
    />
  </div>
</template>

<script setup lang="ts">
/**
 * 团队详情（spec §7 / §11.2；v11 结构）。
 *
 * - 成员表含 totalAc / weekAc + 团队统计条 + 公告 + 我的申请状态；
 * - 组长：审批通过/拒绝、移出、转让、改名/简介/公告、解散（confirmName 二次确认）；
 * - 管理员：强制解散 / 踢人（不能踢组长，组长问题走强制解散），可见待审批但不代替组长审批；
 * - 教师：只读（所有写按钮隐藏，后端同样 403）；学生不能审批（审批按钮仅组长可见）；
 * - 队内排行榜等 B5 的 ranking 重写，本页只展示成员生涯 / 本周 AC。
 */
import { computed, onMounted, reactive, ref, watch } from "vue"
import { useRoute, useRouter } from "vue-router"
import API, {
  type TeamApplicationInfo,
  type TeamDetailData,
  type TeamMemberInfo,
} from "@/utils/api"
import Toast from "@/utils/toast"
import { useUserStore } from "@/stores/user"
import AppButton from "@/components/ui/AppButton.vue"
import AppModal from "@/components/ui/AppModal.vue"
import EmptyState from "@/components/states/EmptyState.vue"
import ErrorState from "@/components/states/ErrorState.vue"
import LoadingState from "@/components/states/LoadingState.vue"
import ExportDialog from "@/components/export/ExportDialog.vue"
import {
  emitTeamUpdated,
  formatTeamDate,
  formatTeamDateTime,
  TEAM_MAX_MEMBERS,
  teamApplicationStatusClass,
  teamApplicationStatusLabel,
} from "@/utils/team"

defineOptions({ name: "TeamDetail" })

type DialogKind =
  | ""
  | "edit"
  | "apply"
  | "leave"
  | "disband"
  | "adminDisband"
  | "remove"
  | "adminRemove"
  | "transfer"

const route = useRoute()
const router = useRouter()
const userStore = useUserStore()

const teamId = computed(() => {
  const value = Math.floor(Number(route.params.id) || 0)
  return value > 0 ? value : 0
})

const loading = ref(true)
const loadError = ref("")
const detail = ref<TeamDetailData | null>(null)

const team = computed(
  () =>
    detail.value?.team ?? {
      id: 0,
      name: "",
      intro: "",
      announcement: "",
      leaderId: 0,
      leaderName: "",
      status: "active",
      members: 0,
      createdAt: 0,
      updatedAt: 0,
    },
)
const members = computed(() => detail.value?.members ?? [])

/** 弹窗范围展示文案：队名（人数），请求只发 teamId */
const teamExportTargetName = computed(() => {
  const name = String(team.value.name || "").trim() || "当前队伍"
  const count = members.value.length
  return count > 0 ? name + "（" + count + " 人）" : name
})
const stats = computed(
  () => detail.value?.stats ?? { weekAc: 0, avgAc: 0, activeMembers: 0, totalAc: 0, members: 0 },
)
const myStatus = computed(() => detail.value?.myStatus || "none")
const myApplication = computed(() => detail.value?.myApplication ?? null)
const pendingApplications = computed(() => detail.value?.pendingApplications ?? [])

const currentUserId = computed(() => Number(userStore.userId) || 0)
const isAdmin = computed(() => userStore.isAdmin)
const isTeacher = computed(() => userStore.isTeacher)
const isStaff = computed(() => userStore.isAdmin || userStore.isCoach || userStore.isTeacher)
/** 导出队伍包弹窗（E3；staff 可见，异步 ZIP） */
const exportDialogOpen = ref(false)
const isLeader = computed(() => myStatus.value === "leader")
const isMember = computed(() => myStatus.value === "member" || isLeader.value)
const canViewPending = computed(() => isLeader.value || isAdmin.value)

const dialog = ref<DialogKind>("")
const dialogError = ref("")
const submitting = ref(false)
const reviewingId = ref(0)
const confirmName = ref("")
const applyReason = ref("")
const targetMember = ref<TeamMemberInfo | null>(null)
const editForm = reactive({ name: "", intro: "", announcement: "" })

const memberDisplayName = (member: TeamMemberInfo): string =>
  member.name || member.username || "用户 " + member.userId

const memberInitial = (member: TeamMemberInfo): string => memberDisplayName(member).slice(0, 1)

const isOrdinaryMember = (member: TeamMemberInfo): boolean => member.role !== "leader"

const loadDetail = async (silent = false) => {
  if (!silent) loading.value = true
  loadError.value = ""
  if (!teamId.value) {
    loadError.value = "团队 ID 无效"
    loading.value = false
    return
  }
  try {
    const response = await API.user.team.detail(teamId.value)
    if (!response.success) {
      detail.value = null
      loadError.value = response.message || "获取团队详情失败"
      return
    }
    detail.value = response.data
  } finally {
    loading.value = false
  }
}

/** 写操作成功后：刷新详情 + 通知侧栏（团队红点 / 空间位）*/
const refreshAfterAction = async () => {
  emitTeamUpdated()
  await loadDetail(true)
}

const closeDialog = () => {
  if (submitting.value) return
  dialog.value = ""
  dialogError.value = ""
  targetMember.value = null
  confirmName.value = ""
  applyReason.value = ""
}

const openEdit = () => {
  if (!isLeader.value || isTeacher.value) return
  editForm.name = team.value.name
  editForm.intro = team.value.intro || ""
  editForm.announcement = team.value.announcement || ""
  dialogError.value = ""
  dialog.value = "edit"
}

const openApply = () => {
  if (isTeacher.value || isMember.value) return
  applyReason.value = ""
  dialogError.value = ""
  dialog.value = "apply"
}

const openLeave = () => {
  if (!isMember.value || isLeader.value || isTeacher.value) return
  dialogError.value = ""
  dialog.value = "leave"
}

const openDisband = (adminForce: boolean) => {
  if (isTeacher.value) return
  dialogError.value = ""
  confirmName.value = ""
  dialog.value = adminForce ? "adminDisband" : "disband"
}

const openRemove = (member: TeamMemberInfo, adminForce: boolean) => {
  if (isTeacher.value || !isOrdinaryMember(member)) return
  targetMember.value = member
  dialogError.value = ""
  dialog.value = adminForce ? "adminRemove" : "remove"
}

const openTransfer = (member: TeamMemberInfo) => {
  if (!isLeader.value || isTeacher.value || !isOrdinaryMember(member)) return
  targetMember.value = member
  dialogError.value = ""
  dialog.value = "transfer"
}

const submitEdit = async () => {
  if (submitting.value) return
  const name = editForm.name.trim()
  const intro = editForm.intro.trim()
  const announcement = editForm.announcement.trim()
  if (!name) {
    dialogError.value = "请输入团队名称"
    return
  }
  if (name.length > 64) {
    dialogError.value = "队名不能超过 64 个字符"
    return
  }
  if (intro.length > 500) {
    dialogError.value = "团队简介不能超过 500 个字符"
    return
  }
  if (announcement.length > 2000) {
    dialogError.value = "团队公告不能超过 2000 个字符"
    return
  }
  submitting.value = true
  dialogError.value = ""
  try {
    const response = await API.user.team.update({
      teamId: teamId.value,
      name,
      intro,
      announcement,
    })
    if (!response.success) {
      dialogError.value = response.message || "更新团队资料失败"
      return
    }
    Toast.success("团队资料已更新")
    dialog.value = ""
    await refreshAfterAction()
  } finally {
    submitting.value = false
  }
}

const submitApply = async () => {
  if (submitting.value) return
  const reason = applyReason.value.trim()
  if (reason.length > 200) {
    dialogError.value = "申请理由不能超过 200 个字符"
    return
  }
  submitting.value = true
  dialogError.value = ""
  try {
    const response = await API.user.team.apply({ teamId: teamId.value, reason })
    if (!response.success) {
      dialogError.value = response.message || "申请加入团队失败"
      return
    }
    Toast.success("申请已提交，等待组长审批")
    dialog.value = ""
    await refreshAfterAction()
  } finally {
    submitting.value = false
  }
}

const submitLeave = async () => {
  if (submitting.value) return
  submitting.value = true
  dialogError.value = ""
  try {
    const response = await API.user.team.leave({ teamId: teamId.value })
    if (!response.success) {
      dialogError.value = response.message || "退出团队失败"
      return
    }
    Toast.success("已退出团队")
    dialog.value = ""
    emitTeamUpdated()
    void router.push("/teams")
  } finally {
    submitting.value = false
  }
}

const submitDisband = async () => {
  if (submitting.value) return
  const name = confirmName.value.trim()
  if (name !== team.value.name) {
    dialogError.value = "输入的队名与当前队名不一致"
    return
  }
  const adminForce = dialog.value === "adminDisband"
  submitting.value = true
  dialogError.value = ""
  try {
    const response = adminForce
      ? await API.admin.team.disband({ teamId: teamId.value, confirmName: name })
      : await API.user.team.disband({ teamId: teamId.value, confirmName: name })
    if (!response.success) {
      dialogError.value = response.message || "解散团队失败"
      return
    }
    Toast.success(adminForce ? "团队已被强制解散" : "团队已解散")
    dialog.value = ""
    emitTeamUpdated()
    void router.push("/teams")
  } finally {
    submitting.value = false
  }
}

const submitRemove = async () => {
  if (submitting.value || !targetMember.value) return
  const adminForce = dialog.value === "adminRemove"
  submitting.value = true
  dialogError.value = ""
  try {
    const response = adminForce
      ? await API.admin.team.memberRemove({
          teamId: teamId.value,
          userId: targetMember.value.userId,
        })
      : await API.user.team.removeMember({
          teamId: teamId.value,
          userId: targetMember.value.userId,
        })
    if (!response.success) {
      dialogError.value = response.message || "移出成员失败"
      return
    }
    Toast.success("成员已移出团队")
    dialog.value = ""
    targetMember.value = null
    await refreshAfterAction()
  } finally {
    submitting.value = false
  }
}

const submitTransfer = async () => {
  if (submitting.value || !targetMember.value) return
  submitting.value = true
  dialogError.value = ""
  try {
    const response = await API.user.team.transferOwner({
      teamId: teamId.value,
      userId: targetMember.value.userId,
    })
    if (!response.success) {
      dialogError.value = response.message || "转让组长失败"
      return
    }
    Toast.success("组长已转让")
    dialog.value = ""
    targetMember.value = null
    await refreshAfterAction()
  } finally {
    submitting.value = false
  }
}

const submitReview = async (application: TeamApplicationInfo, approve: boolean) => {
  if (reviewingId.value) return
  reviewingId.value = application.id
  try {
    const response = await API.user.team.review({ applicationId: application.id, approve })
    Toast.stdResponse(response)
    if (response.success) await refreshAfterAction()
  } finally {
    reviewingId.value = 0
  }
}

onMounted(() => {
  void loadDetail()
})

watch(
  () => route.params.id,
  () => {
    detail.value = null
    void loadDetail()
  },
)
</script>

<style scoped>
/* 只补布局：成员表 4 列、行内操作链接、公告滚动；颜色 / 字号全部走公共类。 */
.cd-info {
  min-width: 0;
  width: 100%;
}

/* 返回列表是纯文字链接：去掉 <a> 默认下划线，hover 时由 .link 公共样式补上 */
.cd-top .link {
  text-decoration: none;
}

.cd-name {
  overflow-wrap: anywhere;
}

.team-intro {
  margin: 4px 0 0;
  font-size: 13px;
  color: var(--ink-2);
  line-height: 20px;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.team-head-actions {
  flex-wrap: wrap;
  gap: 8px;
  justify-content: flex-end;
}

/* 成员表：桌面 4 列（成员 / 生涯 AC / 本周 AC / 操作） */
.tmrow {
  grid-template-columns: minmax(0, 1fr) 96px 96px 120px;
  height: 44px;
}

.tm-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  min-width: 0;
}

.tm-actions-h {
  min-height: 1px;
}

.tm-danger {
  color: var(--bad);
}

.pending-row {
  gap: 8px;
}

.pending-reason {
  min-width: 0;
  max-width: 180px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.team-announcement {
  margin: 0;
  font-size: 13px;
  line-height: 1.8;
  color: var(--ink-2);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  max-height: 260px;
  overflow-y: auto;
}

.my-app {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 4px 0;
}

.my-app-row {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  font-size: 13px;
  line-height: 20px;
  min-width: 0;
}

.my-app-row .muted {
  flex: none;
  width: 64px;
}

.my-app-value {
  min-width: 0;
  overflow-wrap: anywhere;
  color: var(--ink);
}

.my-app-reason {
  white-space: pre-wrap;
}

.dlg-form {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.dlg-text {
  margin: 0 0 8px;
  line-height: 1.8;
}

.team-textarea {
  height: auto;
  min-height: 64px;
  padding: 8px 12px;
  resize: vertical;
  line-height: 1.6;
}

.dlg-error {
  margin: 0;
  color: var(--bad);
  font-size: 12px;
  line-height: 18px;
}

@media (max-width: 640px) {
  /* 390 宽：成员 / 两列数值 / 行内操作，收窄数值列并压缩间距，不产生横向滚动 */
  .tmrow {
    grid-template-columns: minmax(0, 1fr) 56px 64px 84px;
    gap: 8px;
  }

  .tm-actions {
    gap: 4px;
  }

  /* 390 宽：姓名列被「组长 / 我」两个标签挤到只剩一个字，隐去第二个标签（我），
     组长身份仍保留；本人行仍可通过昵称与头像辨认。 */
  .tmrow .who .me-tag + .me-tag {
    display: none;
  }

  .my-app-row .muted {
    width: 56px;
  }
}
</style>
