<template>
  <AppModal
    :open="open"
    title="申请加入团队"
    :subtitle="team ? team.name : ''"
    @close="requestClose"
  >
    <div class="body">
      <ErrorState v-if="errorText" title="申请失败" :message="errorText" @retry="submit" />

      <p class="note">申请制：申请中不占名额，组长审批通过后才入队。一人只能加入一个团队。</p>

      <label class="fld">
        <span>申请理由（可选，最多 500 字）</span>
        <textarea
          v-model="reason"
          data-testid="apply-reason"
          rows="4"
          maxlength="500"
          :disabled="busy"
          placeholder="例如：想一起练 Codeforces，本周目标 20 题"
        ></textarea>
      </label>
    </div>
    <template #footer>
      <AppButton size="sm" :disabled="busy" @click="requestClose">取消</AppButton>
      <AppButton
        size="sm"
        variant="primary"
        :disabled="busy"
        data-testid="apply-submit"
        @click="submit"
      >
        {{ busy ? "提交中…" : "提交申请" }}
      </AppButton>
    </template>
  </AppModal>
</template>

<script setup lang="ts">
/** 申请入队弹窗：理由可选；业务错误由页面映射后回传。 */
import { ref, watch } from "vue"
import AppButton from "@/shared/ui/AppButton.vue"
import AppModal from "@/shared/ui/AppModal.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import type { Team } from "../api"

const props = defineProps<{
  open: boolean
  team: Team | null
  submitHandler: (reason: string) => Promise<string>
}>()

const emit = defineEmits<{ close: []; done: [] }>()

const reason = ref("")
const busy = ref(false)
const errorText = ref("")

watch(
  () => [props.open, props.team?.id] as const,
  ([open]) => {
    if (!open) return
    reason.value = ""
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
  if (busy.value) return
  busy.value = true
  errorText.value = ""
  const message = await props.submitHandler(reason.value)
  busy.value = false
  if (message) {
    errorText.value = message
    return
  }
  emit("done")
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
textarea {
  padding: 8px 10px;
  border: 1px solid var(--line);
  border-radius: var(--r-ctl);
  background: var(--card);
  color: var(--ink);
  font-family: var(--font);
  font-size: 13px;
  line-height: 1.6;
  resize: vertical;
}
</style>
