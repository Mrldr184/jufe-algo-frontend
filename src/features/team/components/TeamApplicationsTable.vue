<template>
  <AppTable
    :columns="columns"
    :rows="tableRows"
    :loading="loading"
    :error="error"
    :row-key="(row) => String(row.id ?? '')"
    :empty-title="mode === 'review' ? '没有待审批的申请' : '还没有申请记录'"
    :empty-description="
      mode === 'review' ? '新申请会出现在这里，审批后自动移除' : '在团队列表点击「申请加入」'
    "
    @retry="$emit('retry')"
  >
    <template #empty>
      <AppButton size="sm" data-testid="empty-refresh-applications" @click="$emit('retry')">
        刷新
      </AppButton>
    </template>
    <template #cell-applicant="{ row }">
      <div class="applicant">
        <UserLink
          :user-id="applicantIdOf(row)"
          :name="applicantNameOf(row)"
          :username="applicantUsernameOf(row)"
        />
        <span v-if="applicantUsernameOf(row)" class="muted">@{{ applicantUsernameOf(row) }}</span>
      </div>
      <span class="cell-sub only-640">{{ String(row.team_name ?? "") }}</span>
    </template>
    <template #cell-team="{ row }">
      <AppButton
        size="sm"
        variant="ghost"
        data-testid="open-team"
        @click="$emit('viewTeam', String(row.team_id ?? ''))"
      >
        <LongText :text="String(row.team_name ?? '')" />
      </AppButton>
      <span class="cell-sub only-640">
        {{ teamApplicationStatusLabel(row.status) }}{{ isUnread(row) ? " · 未读" : "" }}
      </span>
    </template>
    <template #cell-status="{ row }">
      <div class="status-cell">
        <span
          class="st"
          :class="teamApplicationStatusClass(row.status)"
          data-testid="application-status"
          :data-status="row.status"
        >
          {{ teamApplicationStatusLabel(row.status) }}
        </span>
        <span v-if="isUnread(row)" class="st wait"> 未读 </span>
      </div>
    </template>
    <template #cell-reason="{ row }">
      <LongText :text="String(row.reason ?? '') || '—'" />
    </template>
    <template #cell-created="{ row }">
      <span class="muted">{{ formatTeamDate(String(row.created_at ?? "")) }}</span>
    </template>
    <template #cell-reviewed="{ row }">
      <span class="muted">{{ formatTeamDate(String(row.reviewed_at ?? "")) }}</span>
    </template>
    <template #cell-actions="{ row }">
      <div class="acts">
        <template v-if="mode === 'review'">
          <AppButton
            size="sm"
            variant="primary"
            data-testid="approve-application"
            @click="$emit('approve', asApplication(row))"
          >
            通过
          </AppButton>
          <AppButton
            size="sm"
            variant="ghost"
            class="text-danger"
            data-testid="reject-application"
            @click="$emit('reject', asApplication(row))"
          >
            拒绝
          </AppButton>
        </template>
        <template v-else>
          <AppButton
            v-if="row.status === 'PENDING'"
            size="sm"
            data-testid="withdraw-application"
            @click="$emit('withdraw', asApplication(row))"
          >
            撤回
          </AppButton>
          <AppButton
            v-else-if="isUnread(row)"
            size="sm"
            data-testid="viewed-application"
            @click="$emit('markViewed', asApplication(row))"
          >
            标记已读
          </AppButton>
        </template>
      </div>
    </template>
  </AppTable>
</template>

<script setup lang="ts">
/**
 * 入队申请表：mode=mine 显示我的申请（状态/理由/时间/撤回/标已读），
 * mode=review 显示待我审批（申请人/团队/理由/通过/拒绝）。
 * 审批理由由页面弹窗收集；这里只发事件。
 */
import { computed } from "vue"
import AppButton from "@/shared/ui/AppButton.vue"
import AppTable, { type TableColumn } from "@/shared/ui/AppTable.vue"
import LongText from "@/shared/ui/states/LongText.vue"
import UserLink from "@/shared/ui/UserLink.vue"
import {
  formatTeamDate,
  hasUnreadApplicationResult,
  teamApplicationStatusClass,
  teamApplicationStatusLabel,
} from "../format"
import type { TeamApplication } from "../api"

const props = withDefaults(
  defineProps<{
    rows: TeamApplication[]
    mode?: "mine" | "review"
    loading?: boolean
    error?: string
  }>(),
  {
    mode: "mine",
    loading: false,
    error: "",
  },
)

defineEmits<{
  retry: []
  withdraw: [application: TeamApplication]
  approve: [application: TeamApplication]
  reject: [application: TeamApplication]
  markViewed: [application: TeamApplication]
  viewTeam: [teamId: string]
}>()

const columns = computed<TableColumn[]>(() => {
  if (props.mode === "review") {
    return [
      { key: "applicant", title: "申请人", primary: true },
      { key: "team", title: "团队", hide: "640" },
      { key: "reason", title: "申请理由", hide: "640" },
      { key: "created", title: "申请时间", width: "120px", hide: "640" },
      { key: "actions", title: "操作", align: "right", width: "152px" },
    ]
  }
  return [
    { key: "team", title: "团队", primary: true },
    { key: "status", title: "状态", width: "120px", hide: "640" },
    { key: "reason", title: "申请理由", hide: "640" },
    { key: "created", title: "申请时间", width: "120px", hide: "640" },
    { key: "reviewed", title: "审批时间", width: "120px", hide: "640" },
    { key: "actions", title: "操作", align: "right", width: "152px" },
  ]
})

const tableRows = computed(() => props.rows as unknown as Record<string, unknown>[])
const asApplication = (row: Record<string, unknown>): TeamApplication =>
  row as unknown as TeamApplication

interface ApplicantUser {
  id?: unknown
  name?: unknown
  username?: unknown
}
const applicantUserOf = (row: Record<string, unknown>): ApplicantUser | null => {
  const user = row.user
  return user && typeof user === "object" ? (user as ApplicantUser) : null
}
const applicantIdOf = (row: Record<string, unknown>): string =>
  String(applicantUserOf(row)?.id ?? "")
const applicantNameOf = (row: Record<string, unknown>): string =>
  String(applicantUserOf(row)?.name ?? "")
const applicantUsernameOf = (row: Record<string, unknown>): string =>
  String(applicantUserOf(row)?.username ?? "")

/** 模板里避免 TS 断言：直接调用带类型收窄的辅助函数 */
const isUnread = (row: Record<string, unknown>): boolean =>
  hasUnreadApplicationResult(row as unknown as TeamApplication)
</script>

<style scoped>
.applicant {
  display: flex;
  align-items: baseline;
  gap: 8px;
  min-width: 0;
}
.status-cell {
  display: flex;
  align-items: center;
  gap: 6px;
}
.acts {
  display: flex;
  justify-content: flex-end;
  gap: 4px;
}
@media (max-width: 640px) {
  :deep(.table) {
    table-layout: fixed;
  }
}
</style>
