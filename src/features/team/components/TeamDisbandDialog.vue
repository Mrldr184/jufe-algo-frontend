<template>
  <AppModal
    :open="open"
    title="解散团队"
    :subtitle="team ? team.name : ''"
    :width="460"
    :close-on-backdrop="!busy"
    @close="requestClose"
  >
    <div class="body">
      <ErrorState v-if="errorText" title="解散失败" :message="errorText" @retry="submit" />

      <p class="warn">
        解散后成员行会被删除、待审批申请会被取消，且无法恢复；已解散团队只保留队名与队长快照。
      </p>
      <p class="note">
        请输入当前队名
        <b class="team-name">{{ team?.name }}</b>
        以确认：
      </p>
      <input
        v-model="confirmName"
        data-testid="disband-name"
        maxlength="32"
        :disabled="busy"
        :placeholder="team?.name ?? ''"
      />
      <em v-if="confirmName && !matches" class="err">队名不一致，请重新输入</em>
    </div>
    <template #footer>
      <AppButton size="sm" :disabled="busy" @click="requestClose">取消</AppButton>
      <AppButton
        size="sm"
        variant="danger"
        :disabled="!matches || busy"
        data-testid="disband-confirm"
        @click="submit"
      >
        {{ busy ? "解散中…" : "确认解散" }}
      </AppButton>
    </template>
  </AppModal>
</template>

<script setup lang="ts">
/**
 * 解散二次确认（W4-11 / 《团队》）：必须手工输入完整队名，
 * 与后端 confirm_name 422 校验同口径；不一致时按钮禁用、不发请求。
 */
import { computed, ref, watch } from "vue"
import AppButton from "@/shared/ui/AppButton.vue"
import AppModal from "@/shared/ui/AppModal.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import type { Team } from "../api"

const props = defineProps<{
  open: boolean
  team: Team | null
  submitHandler: (confirmName: string) => Promise<string>
}>()

const emit = defineEmits<{ close: []; disbanded: [] }>()

const confirmName = ref("")
const busy = ref(false)
const errorText = ref("")

const matches = computed(() => {
  const expected = props.team?.name ?? ""
  return expected.length > 0 && confirmName.value.trim() === expected
})

watch(
  () => [props.open, props.team?.id] as const,
  ([open]) => {
    if (!open) return
    confirmName.value = ""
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
  if (busy.value || !matches.value) return
  busy.value = true
  errorText.value = ""
  const message = await props.submitHandler(confirmName.value.trim())
  busy.value = false
  if (message) {
    errorText.value = message
    return
  }
  emit("disbanded")
}
</script>

<style scoped>
.body {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.warn {
  margin: 0;
  padding: 10px 12px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--card-2);
  color: var(--warn);
  font-size: 12px;
  line-height: 1.7;
}
.note {
  margin: 0;
  font-size: 13px;
  color: var(--ink-2);
}
.team-name {
  color: var(--ink);
  font-weight: var(--fw-bold);
}
input {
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
