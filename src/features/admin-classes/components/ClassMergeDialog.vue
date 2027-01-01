<template>
  <AppModal
    :open="open"
    title="合并班级"
    subtitle="源班成员迁到目标班，源班归档"
    @close="$emit('close')"
  >
    <div class="body">
      <ErrorState v-if="errorText" title="合并失败" :message="errorText" @retry="submit" />
      <p v-if="doneText" class="ok" data-testid="merge-done">{{ doneText }}</p>

      <label class="fld">
        <span>源班（合并后归档）</span>
        <select v-model="sourceId" data-testid="merge-source">
          <option value="">请选择源班</option>
          <option v-for="item in options" :key="item.id" :value="item.id">
            {{ item.name }}（{{ classTypeText(item.type) }} · {{ item.member_count ?? 0 }} 人）
          </option>
        </select>
      </label>

      <label class="fld">
        <span>目标班（须为同类型且在用）</span>
        <select v-model="targetId" data-testid="merge-target">
          <option value="">请选择目标班</option>
          <option v-for="item in targetOptions" :key="item.id" :value="item.id">
            {{ item.name }}（{{ classTypeText(item.type) }}）
          </option>
        </select>
      </label>

      <p class="tips">合并只迁移成员，不删除任何账号；源班保留为「已归档」可查。</p>
    </div>
    <template #footer>
      <AppButton size="sm" @click="$emit('close')">取消</AppButton>
      <AppButton
        size="sm"
        variant="primary"
        :disabled="busy || !sourceId || !targetId"
        data-testid="confirm-merge"
        @click="submit"
      >
        {{ busy ? "合并中…" : "确认合并" }}
      </AppButton>
    </template>
  </AppModal>
</template>

<script setup lang="ts">
/**
 * 班级合并弹窗（《班级与名单》 #3）。
 * 目标班下拉只列「同类型 + ACTIVE」的班，减少后端 422 的概率；最终仍由后端校验。
 */
import { computed, ref, watch } from "vue"
import AppButton from "@/shared/ui/AppButton.vue"
import AppModal from "@/shared/ui/AppModal.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import { classTypeText } from "@/shared/utils/adminLabels"
import { mergeClasses, type AdminClass } from "../api"
import { problemMessage } from "@/shared/api/problem"

const props = defineProps<{ open: boolean; classes: AdminClass[] }>()
const emit = defineEmits<{ close: []; merged: [] }>()

const sourceId = ref("")
const targetId = ref("")
const busy = ref(false)
const errorText = ref("")
const doneText = ref("")

const options = computed(() => props.classes.filter((item) => item.status === "ACTIVE"))

const sourceType = computed(() => options.value.find((item) => item.id === sourceId.value)?.type)

const targetOptions = computed(() =>
  options.value.filter((item) => item.id !== sourceId.value && item.type === sourceType.value),
)

watch(
  () => props.open,
  (open) => {
    if (!open) return
    sourceId.value = ""
    targetId.value = ""
    errorText.value = ""
    doneText.value = ""
  },
)

const submit = async (): Promise<void> => {
  if (busy.value || !sourceId.value || !targetId.value) return
  busy.value = true
  errorText.value = ""
  const result = await mergeClasses({
    source_class_id: sourceId.value,
    target_class_id: targetId.value,
  })
  busy.value = false
  if (result.problem) {
    errorText.value = problemMessage(result.problem)
    return
  }
  doneText.value = "已合并，迁移 " + (result.data?.moved_members ?? 0) + " 名成员"
  emit("merged")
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
.ok {
  margin: 0;
  color: var(--ok);
  font-size: 12px;
}
.tips {
  margin: 0;
  font-size: 12px;
  color: var(--ink-3);
}
</style>
