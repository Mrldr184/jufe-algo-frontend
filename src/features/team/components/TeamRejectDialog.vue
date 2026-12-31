<template>
  <AppModal
    :open="open"
    title="拒绝入队申请"
    :subtitle="application ? applicantName + ' · ' + application.team_name : ''"
    @close="requestClose"
  >
    <div class="body">
      <ErrorState v-if="errorText" title="拒绝失败" :message="errorText" @retry="submit" />

      <p class="note">拒绝理由必填（最多 500 字），仅用于本次审批操作。</p>

      <label class="fld">
        <span>拒绝理由</span>
        <textarea
          v-model="reason"
          data-testid="reject-reason"
          rows="4"
          maxlength="500"
          :disabled="busy"
          placeholder="请说明拒绝原因"
        ></textarea>
        <em v-if="fieldError" class="err">{{ fieldError }}</em>
      </label>
    </div>
    <template #footer>
      <AppButton size="sm" :disabled="busy" @click="requestClose">取消</AppButton>
      <AppButton
        size="sm"
        variant="danger"
        :disabled="!canSubmit || busy"
        data-testid="reject-confirm"
        @click="submit"
      >
        {{ busy ? "提交中…" : "确认拒绝" }}
      </AppButton>
    </template>
  </AppModal>
</template>

<script setup lang="ts">
/** 拒绝申请弹窗：理由必填；后端 reason 可选，但产品要求前端强制填写。 */
import { computed, ref, watch } from "vue"
import AppButton from "@/shared/ui/AppButton.vue"
import AppModal from "@/shared/ui/AppModal.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import type { TeamApplication } from "../api"

const props = defineProps<{
  open: boolean
  application: TeamApplication | null
  submitHandler: (reason: string) => Promise<string>
}>()

const emit = defineEmits<{ close: []; rejected: [] }>()

const reason = ref("")
const busy = ref(false)
const errorText = ref("")
const fieldError = ref("")

const applicantName = computed(() => props.application?.user.name ?? "")
const canSubmit = computed(() => reason.value.trim().length > 0)

watch(
  () => [props.open, props.application?.id] as const,
  ([open]) => {
    if (!open) return
    reason.value = ""
    busy.value = false
    errorText.value = ""
    fieldError.value = ""
  },
  { immediate: true },
)

const requestClose = (): void => {
  if (busy.value) return
  emit("close")
}

const submit = async (): Promise<void> => {
  if (busy.value) return
  fieldError.value = ""
  if (!reason.value.trim()) {
    fieldError.value = "拒绝理由不能为空"
    return
  }
  busy.value = true
  errorText.value = ""
  const message = await props.submitHandler(reason.value.trim())
  busy.value = false
  if (message) {
    errorText.value = message
    return
  }
  emit("rejected")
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
.err {
  color: var(--bad);
  font-size: 12px;
  font-style: normal;
}
</style>
