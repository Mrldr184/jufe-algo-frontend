<template>
  <AppModal :open="open" :title="isEdit ? '改班级名' : '新建班级'" @close="$emit('close')">
    <div class="body">
      <ErrorState v-if="errorText" :title="title" :message="errorText" @retry="submit" />

      <label class="fld">
        <span>类型</span>
        <select v-model="type" data-testid="class-type" :disabled="isEdit">
          <option value="ADMIN">行政班</option>
          <option value="ELECTIVE">选课班</option>
        </select>
        <em v-if="isEdit" class="tips">类型不可修改</em>
      </label>

      <label class="fld">
        <span>名称</span>
        <input v-model.trim="name" data-testid="class-name" maxlength="128" />
        <em v-if="fieldError.name" class="err" data-testid="class-name-error">{{
          fieldError.name
        }}</em>
      </label>

      <label class="fld">
        <span>学院（可选）</span>
        <input v-model.trim="college" maxlength="64" />
      </label>

      <label class="fld">
        <span>专业（可选）</span>
        <input v-model.trim="major" maxlength="64" />
      </label>
    </div>
    <template #footer>
      <AppButton size="sm" @click="$emit('close')">取消</AppButton>
      <AppButton
        size="sm"
        variant="primary"
        :disabled="saving"
        data-testid="save-class"
        @click="submit"
      >
        {{ saving ? "保存中…" : "保存" }}
      </AppButton>
    </template>
  </AppModal>
</template>

<script setup lang="ts">
/** 班级新建/改名弹窗：类型不可改；同类型同名冲突由后端 409 返回 */
import { reactive, ref, watch } from "vue"
import AppButton from "@/shared/ui/AppButton.vue"
import AppModal from "@/shared/ui/AppModal.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import { createClass, patchClass, type AdminClass, type ClassType } from "../api"
import { problemMessage } from "@/shared/api/problem"

const props = defineProps<{ open: boolean; editTarget: AdminClass | null }>()
const emit = defineEmits<{ close: []; saved: [] }>()

const type = ref<ClassType>("ADMIN")
const name = ref("")
const college = ref("")
const major = ref("")
const saving = ref(false)
const errorText = ref("")
const title = ref("保存失败")
const fieldError = reactive({ name: "" })

const isEdit = ref(false)

watch(
  () => [props.open, props.editTarget] as const,
  ([open, target]) => {
    if (!open) return
    isEdit.value = Boolean(target)
    type.value = target?.type ?? "ADMIN"
    name.value = target?.name ?? ""
    college.value = target?.college ?? ""
    major.value = target?.major ?? ""
    errorText.value = ""
    fieldError.name = ""
  },
  { immediate: true },
)

const submit = async (): Promise<void> => {
  if (saving.value) return
  fieldError.name = name.value ? "" : "班级名称不能为空"
  if (fieldError.name) return
  saving.value = true
  errorText.value = ""
  const result = props.editTarget
    ? await patchClass(props.editTarget.id, {
        name: name.value,
        college: college.value,
        major: major.value,
      })
    : await createClass({
        type: type.value,
        name: name.value,
        college: college.value,
        major: major.value,
      })
  saving.value = false
  if (result.problem) {
    const message = problemMessage(result.problem)
    title.value = result.problem.code === "ALREADY_EXISTS" ? "同名班级已存在" : "保存失败"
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
.tips {
  color: var(--ink-3);
  font-size: 12px;
  font-style: normal;
}
</style>
