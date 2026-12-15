<template>
  <AppTable
    :columns="columns"
    :rows="tableRows"
    :loading="loading"
    :error="error"
    :row-key="(row) => String(row.id ?? '')"
    empty-title="还没有团队"
    empty-description="换个关键词试试，或创建一个新团队"
    @retry="$emit('refresh')"
  >
    <template v-if="canCreate" #empty>
      <AppButton
        size="sm"
        variant="primary"
        data-testid="empty-create-team"
        @click="$emit('create')"
      >
        创建团队
      </AppButton>
    </template>
    <template #cell-name="{ row }">
      <div class="name-cell">
        <LongText :text="String(row.name ?? '')" />
        <span v-if="row.my_role" class="me-tag">我的团队</span>
        <span v-if="row.status === 'DISBANDED'" class="st none">已解散</span>
      </div>
      <div class="leader-line cell-sub">
        组长 {{ leaderNameOf(row) }}
        <template v-if="row.my_role"> · {{ teamMyRoleLabel(row.my_role) }}</template>
        <template v-else-if="pendingOf(row)"> · 申请待审批</template>
        <span class="member-mobile"> · 成员 {{ teamMemberCountText(row.member_count) }}</span>
      </div>
    </template>
    <template #cell-members="{ row }">
      <span class="num">{{ teamMemberCountText(row.member_count) }}</span>
      <span class="progress member-progress">
        <span class="progress-bar" :style="{ width: memberPercent(row.member_count) + '%' }"></span>
      </span>
    </template>
    <template #cell-status="{ row }">
      <span class="st" :class="teamStatusClass(row.status)">{{ teamStatusLabel(row.status) }}</span>
    </template>
    <template #cell-created="{ row }">
      <span class="muted">{{ formatTeamDate(String(row.created_at ?? "")) }}</span>
    </template>
    <template #cell-actions="{ row }">
      <div class="acts">
        <AppButton
          size="sm"
          variant="ghost"
          data-testid="view-team"
          @click="$emit('view', asTeam(row))"
        >
          查看
        </AppButton>
        <AppButton
          v-if="canApply && !row.my_role && !pendingOf(row) && row.status === 'ACTIVE'"
          size="sm"
          variant="primary"
          data-testid="apply-team"
          @click="$emit('apply', asTeam(row))"
        >
          申请加入
        </AppButton>
        <AppButton
          v-if="pendingOf(row)"
          size="sm"
          variant="ghost"
          data-testid="withdraw-application"
          @click="$emit('withdraw', asTeam(row))"
        >
          撤回申请
        </AppButton>
      </div>
    </template>
  </AppTable>
</template>

<script setup lang="ts">
/**
 * 团队列表表格（W4-11）。
 *
 * - 只展示契约字段：队名 / 组长 / 成员数（含队长 ≤10）/ 状态 / 创建时间；
 * - 我的团队用 me-tag + 队内角色高亮（列表排序由 useTeamList 负责置顶）；
 * - 申请/撤回按钮只由页面传 canApply（教师只读、已加入其他团队时为 false）控制，
 *   不做权限推断：一人一队时「申请加入」点了必然 409，不如不给；
 * - 空态只在 canCreate（页面传入）时给「创建团队」动作，点击派发 create 由页面开弹窗。
 */
import { computed } from "vue"
import AppButton from "@/shared/ui/AppButton.vue"
import AppTable, { type TableColumn } from "@/shared/ui/AppTable.vue"
import LongText from "@/shared/ui/states/LongText.vue"
import {
  formatTeamDate,
  teamMemberCountText,
  teamMyRoleLabel,
  teamStatusClass,
  teamStatusLabel,
} from "../format"
import type { Team, TeamApplication } from "../api"

const props = withDefaults(
  defineProps<{
    rows: Team[]
    loading?: boolean
    error?: string
    pendingByTeam?: Record<string, TeamApplication>
    canApply?: boolean
    canCreate?: boolean
  }>(),
  {
    loading: false,
    error: "",
    pendingByTeam: () => ({}),
    canApply: false,
    canCreate: false,
  },
)

defineEmits<{
  refresh: []
  view: [team: Team]
  apply: [team: Team]
  withdraw: [team: Team]
  create: []
}>()

const columns: TableColumn[] = [
  { key: "name", title: "团队", primary: true },
  { key: "members", title: "成员", align: "right", width: "88px", hide: "640" },
  { key: "status", title: "状态", width: "88px", hide: "640" },
  { key: "created", title: "创建时间", width: "120px", hide: "640" },
  { key: "actions", title: "操作", align: "right", width: "156px" },
]

const memberPercent = (value: unknown): number => {
  const count = Number(value)
  if (!Number.isFinite(count)) return 0
  return Math.min(100, Math.max(0, Math.round((count / 10) * 100)))
}

const leaderNameOf = (row: Record<string, unknown>): string => {
  const leader = row.leader as { name?: string } | null | undefined
  return String(leader?.name ?? "") || "—"
}

const pendingOf = (row: Record<string, unknown>): TeamApplication | null =>
  props.pendingByTeam[String(row.id ?? "")] ?? null

const asTeam = (row: Record<string, unknown>): Team => row as unknown as Team

const tableRows = computed(() => props.rows as unknown as Record<string, unknown>[])
</script>

<style scoped>
.name-cell {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}
.acts {
  display: flex;
  justify-content: flex-end;
  gap: 4px;
}
.member-progress {
  width: 56px;
  margin-top: 4px;
}
.member-mobile {
  display: none;
}
@media (max-width: 640px) {
  :deep(.table) {
    table-layout: fixed;
  }
  .member-mobile {
    display: inline;
  }
}
</style>
