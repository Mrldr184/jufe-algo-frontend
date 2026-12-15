<template>
  <section class="page">
    <PageHeader :crumbs="crumbs">
      <AppButton size="sm" :disabled="loading" data-testid="refresh-applications" @click="refresh">
        刷新
      </AppButton>
    </PageHeader>

    <div v-if="!teacher" class="seg-tabs" role="group" aria-label="申请范围筛选">
      <button
        type="button"
        class="t"
        :class="{ on: scope === 'MINE' }"
        data-testid="tab-mine"
        @click="switchScope('MINE')"
      >
        我的申请
      </button>
      <button
        type="button"
        class="t"
        :class="{ on: scope === 'REVIEW' }"
        data-testid="tab-review"
        @click="switchScope('REVIEW')"
      >
        待我审批
      </button>
    </div>

    <p v-if="scope === 'REVIEW' && !teacher" class="notice">
      仅展示待你审批的申请：组长看本队，管理员看全部。队伍满员时无法再通过申请。
    </p>
    <p v-else class="notice">
      申请被通过 / 拒绝后，红点按「已处理未读」计数；打开本页会自动标记已读。
    </p>

    <NoPermission v-if="forbidden" description="当前账号无权查看团队申请。" />

    <div v-else class="card">
      <div class="card-h">
        <div class="card-t">{{ scope === "REVIEW" ? "待我审批" : "我的申请" }}</div>
        <div class="card-s">按申请时间倒序</div>
      </div>
      <div class="card-b">
        <TeamApplicationsTable
          :rows="rows"
          :mode="scope === 'REVIEW' ? 'review' : 'mine'"
          :loading="loading"
          :error="errorText"
          @retry="refresh"
          @withdraw="openWithdraw"
          @approve="openApprove"
          @reject="openReject"
          @mark-viewed="markViewed"
          @view-team="viewTeam"
        />
        <CursorPager
          :has-prev="hasPrev"
          :has-next="hasNext"
          :depth="depth"
          :disabled="loading"
          @prev="goPrev"
          @next="goNext"
        />
      </div>
    </div>

    <TeamRejectDialog
      :open="rejectTarget !== null"
      :application="rejectTarget"
      :submit-handler="submitReject"
      @close="rejectTarget = null"
      @rejected="rejectTarget = null"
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
    <ConfirmDialog
      :open="withdrawTarget !== null"
      title="撤回入队申请"
      :message="withdrawMessage"
      confirm-text="撤回申请"
      danger
      :busy="withdrawing"
      @confirm="confirmWithdraw"
      @cancel="withdrawTarget = null"
    />
  </section>
</template>

<script setup lang="ts">
/**
 * 入队申请页（W4-11 / /teams/applications；《团队》/5）。
 *
 * - MINE：我的申请 + 状态/理由/审批时间；PENDING 可撤回；已处理未读打开页面自动清红点；
 * - REVIEW：组长=本队、管理员=全部待审批；通过二次确认、拒绝必填理由（弹窗校验）；
 * - 教师：只保留我的申请（REVIEW 接口 403，不展示 Tab），并显示只读说明。
 */
import { computed, onMounted, ref } from "vue"
import { useRoute, useRouter } from "vue-router"
import AppButton from "@/shared/ui/AppButton.vue"
import ConfirmDialog from "@/shared/ui/ConfirmDialog.vue"
import CursorPager from "@/shared/ui/CursorPager.vue"
import NoPermission from "@/shared/ui/states/NoPermission.vue"
import { useAuthStore } from "@/shared/stores/auth"
import { toast } from "@/shared/utils/toast"
import {
  TeamApplicationsTable,
  TeamRejectDialog,
  useTeamApplications,
  type TeamApplication,
  type TeamApplicationScope,
} from "@/features/team"
import PageHeader from "@/shared/ui/PageHeader.vue"

const crumbs = [{ label: "入队申请" }]

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const teacher = computed(() => auth.isTeacher)

const {
  scope,
  rows,
  loading,
  errorText,
  forbidden,
  hasNext,
  hasPrev,
  depth,
  refresh,
  setScope,
  goNext,
  goPrev,
  withdraw,
  decide,
  markViewed,
  markProcessedViewed,
} = useTeamApplications()

const initialScope: TeamApplicationScope =
  route.query.scope === "REVIEW" && !auth.isTeacher ? "REVIEW" : "MINE"

const rejectTarget = ref<TeamApplication | null>(null)
const approveTarget = ref<TeamApplication | null>(null)
const approving = ref(false)
const withdrawTarget = ref<TeamApplication | null>(null)
const withdrawing = ref(false)
const switching = ref(false)

const approveMessage = computed(() =>
  approveTarget.value
    ? "确认通过「" +
      approveTarget.value.user.name +
      "」对「" +
      approveTarget.value.team_name +
      "」的入队申请？"
    : "",
)
const withdrawMessage = computed(() =>
  withdrawTarget.value
    ? "确认撤回对「" + withdrawTarget.value.team_name + "」的入队申请？撤回后可以重新申请。"
    : "",
)

const switchScope = async (next: TeamApplicationScope): Promise<void> => {
  if (switching.value || scope.value === next) return
  switching.value = true
  const ok = await setScope(next)
  switching.value = false
  void router.replace({
    path: "/teams/applications",
    query: next === "REVIEW" ? { scope: "REVIEW" } : {},
  })
  if (ok && next === "MINE") void markProcessedViewed()
}

const viewTeam = (teamId: string): void => {
  if (teamId) void router.push("/teams/" + teamId)
}

const openApprove = (application: TeamApplication): void => {
  approveTarget.value = application
}

const confirmApprove = async (): Promise<void> => {
  if (!approveTarget.value || approving.value) return
  approving.value = true
  const result = await decide(approveTarget.value, "APPROVE", "")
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
  const result = await decide(rejectTarget.value, "REJECT", reason)
  if (result.error) return result.error
  rejectTarget.value = null
  toast.success("已拒绝申请")
  return ""
}

const openWithdraw = (application: TeamApplication): void => {
  withdrawTarget.value = application
}

const confirmWithdraw = async (): Promise<void> => {
  if (!withdrawTarget.value || withdrawing.value) return
  withdrawing.value = true
  const result = await withdraw(withdrawTarget.value)
  withdrawing.value = false
  if (result.error) {
    toast.error(result.error)
    return
  }
  withdrawTarget.value = null
  toast.success("已撤回申请")
}

onMounted(async () => {
  const ok = await setScope(initialScope)
  if (ok && initialScope === "MINE") void markProcessedViewed()
})
</script>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: 16px;
  max-width: 1080px;
}
.notice {
  margin: 0;
  padding: 10px 12px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--card-2);
  color: var(--ink-2);
  font-size: 12px;
  line-height: 1.7;
}
</style>
