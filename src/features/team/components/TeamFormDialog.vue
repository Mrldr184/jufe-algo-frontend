<template>
  <AppModal
    :open="open"
    :title="isEdit ? '编辑团队资料' : '创建团队'"
    :subtitle="isEdit ? '组长或管理员可修改队名 / 简介 / 公告' : '建队者自动成为组长；一人一队'"
    @close="requestClose"
  >
    <div class="body">
      <ErrorState v-if="errorText" title="保存失败" :message="errorText" @retry="submit" />

      <label class="fld">
        <span>队名</span>
        <input
          v-model.trim="name"
          data-testid="team-name"
          maxlength="32"
          :disabled="busy"
          placeholder="1-32 个字符，在用团队内唯一"
        />
        <em v-if="fieldError.name" class="err">{{ fieldError.name }}</em>
      </label>

      <label class="fld">
        <span>简介（可选）</span>
        <textarea
          v-model="intro"
          data-testid="team-intro"
          rows="3"
          maxlength="2000"
          :disabled="busy"
          placeholder="介绍一下团队的训练方向"
        ></textarea>
      </label>

      <label v-if="isEdit" class="fld">
        <span>队内公告（可选）</span>
        <textarea
          v-model="announcement"
          data-testid="team-announcement"
          rows="3"
          maxlength="2000"
          :disabled="busy"
          placeholder="公告会展示在团队详情页"
        ></textarea>
      </label>
    </div>
    <template #footer>
      <AppButton size="sm" :disabled="busy" @click="requestClose">取消</AppButton>
      <AppButton
        size="sm"
        variant="primary"
        :disabled="busy"
        data-testid="save-team"
        @click="submit"
      >
        {{ busy ? "保存中…" : isEdit ? "保存" : "创建团队" }}
      </AppButton>
    </template>
  </AppModal>
</template>

<script setup lang="ts">
/**
 * 建队 / 编辑团队资料弹窗。
 * 请求由页面通过 submitHandler 注入（页面负责刷新/跳转与错误映射）；
 * 弹窗只做字段校验、busy 与错误展示。
 */
import { reactive, ref, watch } from "vue"
import AppButton from "@/shared/ui/AppButton.vue"
import AppModal from "@/shared/ui/AppModal.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import type { Team, TeamPatchRequest } from "../api"

const props = defineProps<{
  open: boolean
  team: Team | null
  submitHandler: (body: TeamPatchRequest) => Promise<string>
}>()

const emit = defineEmits<{ close: []; saved: [] }>()

const name = ref("")
const intro = ref("")
const announcement = ref("")
const busy = ref(false)
const errorText = ref("")
const fieldError = reactive({ name: "" })

const isEdit = ref(false)

watch(
  () => [props.open, props.team?.id] as const,
  ([open]) => {
    if (!open) return
    isEdit.value = Boolean(props.team)
    name.value = props.team?.name ?? ""
    intro.value = props.team?.intro ?? ""
    announcement.value = props.team?.announcement ?? ""
    busy.value = false
    errorText.value = ""
    fieldError.name = ""
  },
  { immediate: true },
)

const requestClose = (): void => {
  if (busy.value) return
  emit("close")
}

const submit = async (): Promise<void> => {
  if (busy.value) return
  fieldError.name = ""
  if (!name.value) {
    fieldError.name = "队名不能为空"
    return
  }
  if (name.value.length > 32) {
    fieldError.name = "队名不能超过 32 个字符"
    return
  }
  if (intro.value.length > 2000 || announcement.value.length > 2000) {
    errorText.value = "简介和公告都不能超过 2000 个字符"
    return
  }
  busy.value = true
  errorText.value = ""
  const body: TeamPatchRequest = isEdit.value
    ? { name: name.value, intro: intro.value, announcement: announcement.value }
    : { name: name.value, intro: intro.value }
  const message = await props.submitHandler(body)
  busy.value = false
  if (message) {
    errorText.value = message
    return
  }
  emit("saved")
}
</script>

<style scoped>
.body {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.fld {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 12px;
  color: var(--ink-2);
}
input,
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
