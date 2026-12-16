<template>
  <section class="page page-mid">
    <NoPermission v-if="forbidden" description="当前账号无权查看该团队。" />

    <div v-else-if="notFound" class="card notfound">
      <EmptyState
        icon="search"
        title="团队不存在或已失效"
        description="链接可能已过期，或者团队已解散。"
      >
        <AppButton size="sm" @click="router.push('/teams')">返回团队列表</AppButton>
      </EmptyState>
    </div>

    <template v-else-if="team">
      <PageHeader :crumbs="crumbs">
        <AppButton
          v-if="canGovern"
          size="sm"
          variant="primary"
          data-testid="edit-team"
          @click="formOpen = true"
        >
          编辑资料
        </AppButton>
        <AppButton
          v-if="canReview"
          size="sm"
          variant="ghost"
          data-testid="review-link"
          @click="openReviewPage"
        >
          审批申请<template v-if="reviewApplications.length"
            >（{{ reviewApplications.length }}）</template
          >
        </AppButton>
        <AppButton
          v-if="canGovern && memberCount > 1"
          size="sm"
          variant="ghost"
          data-testid="transfer-team"
          @click="openTransfer()"
        >
          转让队长
        </AppButton>
        <AppButton
          v-if="canGovern"
          size="sm"
          variant="ghost"
          class="text-danger"
          data-testid="disband-team"
          @click="disbandOpen = true"
        >
          解散团队
        </AppButton>
        <AppButton
          v-if="canLeave"
          size="sm"
          variant="ghost"
          data-testid="leave-team"
          @click="leaveOpen = true"
        >
          退出团队
        </AppButton>
        <AppButton
          v-if="canApply"
          size="sm"
          variant="primary"
          data-testid="apply-team"
          @click="applyOpen = true"
        >
          申请加入
        </AppButton>
        <AppButton
          v-if="pendingApplication"
          size="sm"
          data-testid="withdraw-application"
          @click="withdrawOpen = true"
        >
          撤回申请
        </AppButton>
        <AppButton
          size="sm"
          variant="ghost"
          :disabled="loading || statsLoading"
          data-testid="refresh-team"
          @click="refresh"
        >
          刷新
        </AppButton>
      </PageHeader>
      <div class="title-line">
        <span class="st" :class="teamStatusClass(team.status)">{{
          teamStatusLabel(team.status)
        }}</span>
      </div>

      <p v-if="pendingApplication && !teacher" class="note">
        入队申请待组长审批；申请中不占名额，通过后才正式入队。
      </p>

      <div class="card">
        <div class="card-h">
          <div class="card-t">团队概况</div>
          <div class="card-s">简介与队内公告由组长维护</div>
        </div>
        <div class="card-b">
          <dl class="frows">
            <div class="frow">
              <dt class="lb">简介</dt>
              <dd class="val">
                <p class="ov-v" data-testid="team-intro">{{ team.intro || "未填写" }}</p>
              </dd>
            </div>
            <div class="frow">
              <dt class="lb">队内公告</dt>
              <dd class="val">
                <p class="ov-v" data-testid="team-announcement">
                  {{ team.announcement || "未填写" }}
                </p>
              </dd>
            </div>
          </dl>
        </div>
      </div>

      <TeamStatsCard
        :statistics="statistics"
        :loading="statsLoading"
        :error="statsError"
        @retry="loadStatistics"
      />

      <div class="card">
        <div class="card-h">
          <div class="card-t">成员</div>
          <div class="card-s">含队长最多 10 人 · 不展示学号与邮箱</div>
        </div>
        <TeamMemberTable
          :rows="members"
          :loading="loading"
          :error="membersError"
          :can-govern="canGovern"
          @retry="refresh"
          @kick="openKick"
          @transfer="openTransfer"
        />
      </div>

      <div v-if="canReview" class="card">
        <div class="card-h">
          <div class="card-t">待审批申请</div>
          <div class="card-s">队伍满员时无法再通过申请</div>
        </div>
        <TeamApplicationsTable
          mode="review"
          :rows="reviewApplications"
          :loading="reviewLoading"
          :error="reviewError"
          @retry="loadReview"
          @approve="openApprove"
          @reject="openReject"
          @view-team="viewTeam"
        />
      </div>
    </template>

    <ErrorState v-else-if="teamError" title="团队加载失败" :message="teamError" @retry="refresh" />
    <LoadingState v-else title="正在读取团队" subtitle="" :height="160" />

    <TeamFormDialog
      :open="formOpen"
      :team="team"
      :submit-handler="submitEdit"
      @close="formOpen = false"
      @saved="formOpen = false"
    />
    <TeamApplyDialog
      :open="applyOpen"
      :team="team"
      :submit-handler="submitApply"
      @close="applyOpen = false"
      @done="applyOpen = false"
    />
    <TeamDisbandDialog
      :open="disbandOpen"
      :team="team"
      :submit-handler="submitDisband"
      @close="disbandOpen = false"
      @disbanded="onDisbanded"
    />
    <TeamTransferDialog
      :open="transferOpen"
      :team="team"
      :members="members"
      :preset-user-id="transferPresetId"
      :submit-handler="submitTransfer"
      @close="closeTransfer"
      @transferred="closeTransfer"
    />
    <TeamRejectDialog
      :open="rejectTarget !== null"
      :application="rejectTarget"
      :submit-handler="submitReject"
      @close="rejectTarget = null"
      @rejected="rejectTarget = null"
    />

    <ConfirmDialog
      :open="leaveOpen"
      title="退出团队"
      :message="leaveMessage"
      confirm-text="退出团队"
      danger
      :busy="leaving"
      @confirm="confirmLeave"
      @cancel="leaveOpen = false"
    />
    <ConfirmDialog
      :open="kickTarget !== null"
      title="移出成员"
      :message="kickMessage"
      confirm-text="移出"
      danger
      :busy="kicking"
      @confirm="confirmKick"
      @cancel="kickTarget = null"
    />
    <ConfirmDialog
      :open="withdrawOpen"
      title="撤回入队申请"
      :message="withdrawMessage"
      confirm-text="撤回申请"
      danger
      :busy="withdrawing"
      @confirm="confirmWithdraw"
      @cancel="withdrawOpen = false"
    />
    <ConfirmDialog
      :open="approveTarget !== null"
      title="通过入队申请"
      :message="approveMessage"
      confirm-text="通过"
      :busy="approving"
      @confirm="confirmApprove"
      @cancel="approveTarget = null"
    />
  </section>
</template>

<script setup lang="ts">
/**
 * 团队详情页（W4-11 / /teams/:id；《团队》）。
 *
 * 权限分支（前端只做显示守卫，后端二次校验）：
 * - 组长 / 管理员：改名 / 简介 / 公告、审批、踢人、转让、解散（队名二次确认）；
 * - 普通成员：退出（组长必须先转让，后端 409）；
 * - 非成员（学生 / 助教 / 管理员）：申请加入；PENDING 时可撤回；
 * - 教师：只读，不出现任何写入口。
 *
 * 统计卡与详情/成员分区加载：统计失败只重试统计，不拖垮整页。
 */
import { computed, ref, watch } from "vue"
import { useRoute, useRouter } from "vue-router"
import AppButton from "@/shared/ui/AppButton.vue"
import ConfirmDialog from "@/shared/ui/ConfirmDialog.vue"
import EmptyState from "@/shared/ui/states/EmptyState.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import LoadingState from "@/shared/ui/states/LoadingState.vue"
import NoPermission from "@/shared/ui/states/NoPermission.vue"
import { useAuthStore } from "@/shared/stores/auth"
import { toast } from "@/shared/utils/toast"
import {
  TeamApplicationsTable,
  TeamApplyDialog,
  TeamDisbandDialog,
  TeamFormDialog,
  TeamMemberTable,
  TeamRejectDialog,
  TeamStatsCard,
  TeamTransferDialog,
  canApplyToTeam,
  canGovernTeam,
  canLeaveTeam,
  canReviewApplications,
  formatTeamDate,
  isTeacherReadOnly,
  teamMemberCountText,
  teamStatusClass,
  teamStatusLabel,
  useTeamDetail,
  type TeamApplication,
  type TeamMember,
  type TeamPatchRequest,
} from "@/features/team"
import PageHeader from "@/shared/ui/PageHeader.vue"

const crumbs = computed(() => [
  { label: "团队", to: "/teams" },
  { label: team.value?.name || "团队详情" },
])

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const teamId = computed(() => String(route.params.id ?? ""))

const {
  team,
  members,
  statistics,
  myApplication,
  reviewApplications,
  loading,
  statsLoading,
  reviewLoading,
  teamError,
  membersError,
  statsError,
  reviewError,
  forbidden,
  notFound,
  load,
  refresh,
  loadStatistics,
  loadReview,
  updateTeam,
  disband,
  leave,
  kick,
  transfer,
  apply,
  withdrawApplication,
  decide,
} = useTeamDetail(teamId)

const role = computed(() => auth.role)
const teacher = computed(() => isTeacherReadOnly(role.value))
const myRole = computed(() => team.value?.my_role ?? null)
const canGovern = computed(() => canGovernTeam(role.value, myRole.value))
const canReview = computed(() => canReviewApplications(role.value, myRole.value))
const canLeave = computed(() => canLeaveTeam(myRole.value))
const memberCount = computed(() => members.value.length || team.value?.member_count || 0)

const pendingApplication = computed<TeamApplication | null>(() =>
  myApplication.value && myApplication.value.status === "PENDING" ? myApplication.value : null,
)

const canApply = computed(
  () =>
    canApplyToTeam(role.value) &&
    team.value !== null &&
    team.value.my_role === null &&
    team.value.status === "ACTIVE" &&
    pendingApplication.value === null,
)

/* 待审批只对组长/管理员加载（教师请求 REVIEW 会 403，避免无意义请求）。
   管理员 canReview 恒为真，因此还要看团队是否已加载：团队加载成功、权限就绪时补取；
   404/403/未加载不发 REVIEW，刷新/错误态重试成功后 team 变为非空也会经过这里。 */
const canLoadReview = computed(() => canReview.value && team.value !== null)
watch(
  canLoadReview,
  (ready, wasReady) => {
    if (ready && !wasReady) void loadReview()
  },
  { immediate: true },
)

const formOpen = ref(false)
const applyOpen = ref(false)
const disbandOpen = ref(false)
const transferOpen = ref(false)
const transferPresetId = ref("")
const rejectTarget = ref<TeamApplication | null>(null)

const leaveOpen = ref(false)
const leaving = ref(false)
const kickTarget = ref<TeamMember | null>(null)
const kicking = ref(false)
const withdrawOpen = ref(false)
const withdrawing = ref(false)
const approveTarget = ref<TeamApplication | null>(null)
const approving = ref(false)

const leaveMessage = computed(() =>
  team.value ? "退出后可以立即加入新团队。确认退出「" + team.value.name + "」吗？" : "",
)
const kickMessage = computed(() =>
  kickTarget.value
    ? "确认将「" + kickTarget.value.name + "」移出团队？移除后该成员可立即加入新团队。"
    : "",
)
const withdrawMessage = computed(() =>
  team.value ? "确认撤回对「" + team.value.name + "」的入队申请？" : "",
)
const approveMessage = computed(() =>
  approveTarget.value ? "确认通过「" + approveTarget.value.user.name + "」的入队申请？" : "",
)

const openReviewPage = (): void => {
  void router.push({ path: "/teams/applications", query: { scope: "REVIEW" } })
}

const viewTeam = (id: string): void => {
  if (id) void router.push("/teams/" + id)
}

const submitEdit = async (body: TeamPatchRequest): Promise<string> => {
  const result = await updateTeam(body)
  if (result.error) return result.error
  formOpen.value = false
  toast.success("团队资料已保存")
  return ""
}

const submitApply = async (reason: string): Promise<string> => {
  const result = await apply(reason)
  if (result.error) return result.error
  applyOpen.value = false
  toast.success("申请已提交，等待组长审批")
  return ""
}

const submitDisband = async (confirmName: string): Promise<string> => {
  const result = await disband(confirmName)
  if (result.error) return result.error
  return ""
}

const onDisbanded = (): void => {
  disbandOpen.value = false
  toast.success("团队已解散")
  void router.push("/teams")
}

const openTransfer = (member?: TeamMember): void => {
  transferPresetId.value = member?.user_id ?? ""
  transferOpen.value = true
}

const closeTransfer = (): void => {
  transferOpen.value = false
  transferPresetId.value = ""
}

const submitTransfer = async (toUserId: string): Promise<string> => {
  const result = await transfer(toUserId)
  if (result.error) return result.error
  closeTransfer()
  toast.success("队长已转让，你已降为普通成员")
  return ""
}

const openKick = (member: TeamMember): void => {
  kickTarget.value = member
}

const confirmKick = async (): Promise<void> => {
  if (!kickTarget.value || kicking.value) return
  kicking.value = true
  const result = await kick(kickTarget.value.user_id)
  kicking.value = false
  if (result.error) {
    toast.error(result.error)
    return
  }
  kickTarget.value = null
  toast.success("已移出成员")
}

const confirmLeave = async (): Promise<void> => {
  if (leaving.value) return
  leaving.value = true
  const result = await leave()
  leaving.value = false
  if (result.error) {
    toast.error(result.error)
    return
  }
  leaveOpen.value = false
  toast.success("已退出团队")
  void router.push("/teams")
}

const confirmWithdraw = async (): Promise<void> => {
  if (withdrawing.value) return
  withdrawing.value = true
  const result = await withdrawApplication()
  withdrawing.value = false
  if (result.error) {
    toast.error(result.error)
    return
  }
  withdrawOpen.value = false
  toast.success("已撤回申请")
}

const openApprove = (application: TeamApplication): void => {
  approveTarget.value = application
}

const confirmApprove = async (): Promise<void> => {
  if (!approveTarget.value || approving.value) return
  approving.value = true
  const result = await decide(approveTarget.value.id, "APPROVE", "")
  approving.value = false
  if (result.error) {
    toast.error(result.error)
    return
  }
  approveTarget.value = null
  toast.success("已通过申请")
}

const openReject = (application: TeamApplication): void => {
  rejectTarget.value = application
}

const submitReject = async (reason: string): Promise<string> => {
  if (!rejectTarget.value) return "请选择申请"
  const result = await decide(rejectTarget.value.id, "REJECT", reason)
  if (result.error) return result.error
  rejectTarget.value = null
  toast.success("已拒绝申请")
  return ""
}

// 同路由参数切换（/teams/A → /teams/B）复用组件实例：关闭旧实体的对话框并重新取数
watch(
  teamId,
  () => {
    formOpen.value = false
    applyOpen.value = false
    disbandOpen.value = false
    transferOpen.value = false
    transferPresetId.value = ""
    rejectTarget.value = null
    leaveOpen.value = false
    leaving.value = false
    kickTarget.value = null
    kicking.value = false
    withdrawOpen.value = false
    withdrawing.value = false
    approveTarget.value = null
    approving.value = false
    void load()
  },
  { immediate: true },
)
</script>

<style scoped>
.notfound {
  padding: 24px 0;
}
.title-line {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.ov-v {
  margin: 0;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
</style>
