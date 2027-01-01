<template>
  <AppModal
    :open="open"
    title="团队成员"
    :subtitle="team ? team.name : ''"
    :width="680"
    @close="requestClose"
  >
    <div class="body">
      <ErrorState v-if="errorText" title="成员加载失败" :message="errorText" @retry="load" />

      <div v-if="kickTarget" class="confirm" data-testid="kick-confirm-bar">
        <span>确认将「{{ kickTarget.name }}」移出团队？</span>
        <div class="confirm-acts">
          <AppButton size="sm" :disabled="kickBusy" @click="kickTarget = null">取消</AppButton>
          <AppButton
            size="sm"
            variant="danger"
            :disabled="kickBusy"
            data-testid="admin-kick-confirm"
            @click="confirmKick"
          >
            {{ kickBusy ? "处理中…" : "确认移出" }}
          </AppButton>
        </div>
      </div>

      <TeamMemberTable
        :rows="members"
        :loading="loading"
        :error="errorText"
        :can-govern="true"
        :allow-transfer="false"
        @retry="load"
        @kick="askKick"
      />
    </div>
    <template #footer>
      <AppButton size="sm" :disabled="kickBusy" @click="requestClose">关闭</AppButton>
    </template>
  </AppModal>
</template>

<script setup lang="ts">
/**
 * 后台团队治理：成员弹窗。
 *
 * - 成员从 GET /api/teams/{id}/members 现拉（含组长时不可移出，后端同口径 409）；
 * - 移出走行内二次确认（不再叠一层弹窗），成功后刷新并通知父页刷新列表。
 */
import { ref, watch } from "vue"
import AppButton from "@/shared/ui/AppButton.vue"
import AppModal from "@/shared/ui/AppModal.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import TeamMemberTable from "./TeamMemberTable.vue"
import { listTeamMembers, removeTeamMember, type Team, type TeamMember } from "../api"
import { problemMessage } from "@/shared/api/problem"
import { teamActionErrorMessage } from "../format"
import { toast } from "@/shared/utils/toast"

const props = defineProps<{ open: boolean; team: Team | null }>()
const emit = defineEmits<{ close: []; changed: [] }>()

const members = ref<TeamMember[]>([])
const loading = ref(false)
const errorText = ref("")
const kickTarget = ref<TeamMember | null>(null)
const kickBusy = ref(false)

const load = async (): Promise<void> => {
  const team = props.team
  if (!team) return
  loading.value = true
  errorText.value = ""
  const result = await listTeamMembers(team.id)
  loading.value = false
  if (result.problem) {
    members.value = []
    errorText.value = problemMessage(result.problem)
    return
  }
  members.value = result.data?.items ?? []
}

watch(
  () => [props.open, props.team?.id] as const,
  ([open]) => {
    if (!open) {
      kickTarget.value = null
      kickBusy.value = false
      return
    }
    void load()
  },
  { immediate: true },
)

const requestClose = (): void => {
  if (kickBusy.value) return
  emit("close")
}

const askKick = (member: TeamMember): void => {
  kickTarget.value = member
}

const confirmKick = async (): Promise<void> => {
  const team = props.team
  const target = kickTarget.value
  if (!team || !target || kickBusy.value) return
  kickBusy.value = true
  const result = await removeTeamMember(team.id, target.user_id)
  kickBusy.value = false
  if (result.problem) {
    errorText.value = teamActionErrorMessage(result.problem, "kick")
    return
  }
  toast.success("已移出成员")
  kickTarget.value = null
  await load()
  emit("changed")
}
</script>

<style scoped>
.body {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.confirm {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  padding: 10px 12px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--card-2);
  font-size: 12px;
  color: var(--ink-2);
}
.confirm-acts {
  display: flex;
  gap: 8px;
  margin-left: auto;
}
</style>
