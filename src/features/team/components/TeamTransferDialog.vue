<template>
  <AppModal :open="open" title="转让队长" :subtitle="team ? team.name : ''" @close="requestClose">
    <div class="body">
      <ErrorState v-if="errorText" title="转让失败" :message="errorText" @retry="submit" />

      <p class="note">转让后你会降为普通成员，新组长获得改名 / 公告 / 审批 / 踢人等治理权限。</p>

      <label class="fld">
        <span>新组长</span>
        <select v-model="toUserId" data-testid="transfer-select" :disabled="busy">
          <option value="">请选择本队成员</option>
          <option v-for="member in candidateMembers" :key="member.user_id" :value="member.user_id">
            {{ member.name }}（@{{ member.username }}）
          </option>
        </select>
        <em v-if="!candidateMembers.length" class="err">队内没有可转让的普通成员</em>
      </label>
    </div>
    <template #footer>
      <AppButton size="sm" :disabled="busy" @click="requestClose">取消</AppButton>
      <AppButton
        size="sm"
        variant="primary"
        :disabled="!toUserId || busy"
        data-testid="transfer-confirm"
        @click="submit"
      >
        {{ busy ? "转让中…" : "确认转让" }}
      </AppButton>
    </template>
  </AppModal>
</template>

<script setup lang="ts">
/** 转让队长弹窗：目标必须是本队普通成员（后端 422 二次校验）。 */
import { computed, ref, watch } from "vue"
import AppButton from "@/shared/ui/AppButton.vue"
import AppModal from "@/shared/ui/AppModal.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import type { Team, TeamMember } from "../api"

const props = defineProps<{
  open: boolean
  team: Team | null
  members: TeamMember[]
  /** 从成员行点「转让队长」时预选该成员 */
  presetUserId?: string
  submitHandler: (toUserId: string) => Promise<string>
}>()

const emit = defineEmits<{ close: []; transferred: [] }>()

const toUserId = ref("")
const busy = ref(false)
const errorText = ref("")

const candidateMembers = computed(() => props.members.filter((member) => member.role !== "LEADER"))

watch(
  () => [props.open, props.team?.id, props.presetUserId] as const,
  ([open]) => {
    if (!open) return
    const preset = props.presetUserId ?? ""
    toUserId.value =
      preset &&
      props.members.some((member) => member.user_id === preset && member.role !== "LEADER")
        ? preset
        : ""
    busy.value = false
    errorText.value = ""
  },
  { immediate: true },
)

const requestClose = (): void => {
  if (busy.value) return
  emit("close")
}

const submit = async (): Promise<void> => {
  if (busy.value || !toUserId.value) return
  busy.value = true
  errorText.value = ""
  const message = await props.submitHandler(toUserId.value)
  busy.value = false
  if (message) {
    errorText.value = message
    return
  }
  emit("transferred")
}
</script>

<style scoped>
.body {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.note {
  margin: 0;
  font-size: 12px;
  line-height: 1.7;
  color: var(--ink-3);
}
.fld {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 12px;
  color: var(--ink-2);
}
select {
  height: 34px;
  padding: 0 10px;
  border: 1px solid var(--line);
  border-radius: var(--r-ctl);
  background: var(--card);
  color: var(--ink);
  font-family: var(--font);
  font-size: 13px;
}
.err {
  color: var(--bad);
  font-size: 12px;
  font-style: normal;
}
</style>
