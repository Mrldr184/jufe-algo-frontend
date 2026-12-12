<template>
  <AppModal
    :open="open"
    title="新增名单学生"
    subtitle="只写一行名单，不创建账号"
    :width="560"
    :close-on-backdrop="!busy"
    @close="requestClose"
  >
    <div class="body">
      <ErrorState v-if="errorText" title="新增失败" :message="errorText" @retry="submit" />

      <label class="fld">
        <span>学号（10 位数字）</span>
        <input
          v-model="studentId"
          maxlength="10"
          inputmode="numeric"
          data-testid="roster-create-student-id"
          :disabled="busy"
        />
        <em class="tips">学号是名单主键；已在名单里会被拒绝，请到列表里用「编辑」改。</em>
      </label>

      <label class="fld">
        <span>姓名（1..64）</span>
        <input v-model="name" maxlength="64" data-testid="roster-create-name" :disabled="busy" />
      </label>

      <label class="fld">
        <span>学院（≤128，可留空）</span>
        <input
          v-model="college"
          maxlength="128"
          data-testid="roster-create-college"
          :disabled="busy"
        />
      </label>

      <label class="fld">
        <span>专业（≤128，可留空）</span>
        <input v-model="major" maxlength="128" data-testid="roster-create-major" :disabled="busy" />
      </label>

      <div class="form-row">
        <label class="fld">
          <span>行政班</span>
          <select v-model="adminClassId" data-testid="roster-create-admin-class" :disabled="busy">
            <option value="">未分配</option>
            <option v-for="item in adminClasses" :key="item.id" :value="item.id">
              {{ item.name }}
            </option>
          </select>
        </label>

        <label class="fld">
          <span>选课班</span>
          <select
            v-model="electiveClassId"
            data-testid="roster-create-elective-class"
            :disabled="busy"
          >
            <option value="">未分配</option>
            <option v-for="item in electiveClasses" :key="item.id" :value="item.id">
              {{ item.name }}
            </option>
          </select>
        </label>
      </div>

      <p v-if="bothEmpty" class="err" data-testid="roster-create-class-error">
        行政班与选课班至少要选一个：名单里没有班级的行不成立。
      </p>
      <p v-if="!classes.length" class="tips" data-testid="roster-create-no-class">
        还没有可选班级：先到「班级管理」新建班级（这里不会自动建班）。
      </p>

      <p class="warn" data-testid="roster-create-name-warning">
        名单是学号 / 姓名的唯一来源：该学号若已认领账号，会同时恢复班级归属并同步账号姓名 ——
        旧姓名不保留、<b>不可回滚</b>。
      </p>
    </div>
    <template #footer>
      <AppButton size="sm" :disabled="busy" @click="requestClose">取消</AppButton>
      <AppButton
        size="sm"
        variant="primary"
        :disabled="!canSubmit"
        data-testid="roster-create-save"
        @click="submit"
      >
        {{ busy ? "新增中…" : "新增学生" }}
      </AppButton>
    </template>
  </AppModal>
</template>

<script setup lang="ts">
/**
 * 新增一个名单学生（POST /api/roster-students）。
 *
 * 与导入的关系：批量走导入卡（留导入日志、可自动建班）；单条走这里 —— 不建账号、
 * 不自动建班、不写导入日志。两个班级列可各为「未分配」，但不能同时为「未分配」（后端 422）。
 *
 * 危险等级=中：已认领的学号会同步账号姓名且不可回滚，用红字事先说明。
 */
import { computed, ref, watch } from "vue"
import AppButton from "@/shared/ui/AppButton.vue"
import AppModal from "@/shared/ui/AppModal.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import type { RosterClassOption, RosterStudentCreateRequest } from "../api"

const props = defineProps<{
  open: boolean
  classes: RosterClassOption[]
  /** 返回空串表示成功；非空串是可读错误（后端 problem 已归一） */
  submitHandler: (body: RosterStudentCreateRequest) => Promise<string>
}>()

const emit = defineEmits<{ close: []; created: [studentId: string, name: string] }>()

const STUDENT_ID = /^[0-9]{10}$/

const studentId = ref("")
const name = ref("")
const college = ref("")
const major = ref("")
const adminClassId = ref("")
const electiveClassId = ref("")
const busy = ref(false)
const errorText = ref("")

const adminClasses = computed(() => props.classes.filter((item) => item.type === "ADMIN"))
const electiveClasses = computed(() => props.classes.filter((item) => item.type === "ELECTIVE"))

watch(
  () => props.open,
  (open) => {
    if (!open) return
    studentId.value = ""
    name.value = ""
    college.value = ""
    major.value = ""
    adminClassId.value = ""
    electiveClassId.value = ""
    busy.value = false
    errorText.value = ""
  },
  { immediate: true },
)

const bothEmpty = computed(() => !adminClassId.value && !electiveClassId.value)

const valid = computed(() => {
  if (!STUDENT_ID.test(studentId.value)) return false
  const trimmed = name.value.trim()
  if (!trimmed || trimmed.length > 64) return false
  if (college.value.trim().length > 128 || major.value.trim().length > 128) return false
  return !bothEmpty.value
})

const canSubmit = computed(() => !busy.value && valid.value)

const requestClose = (): void => {
  if (busy.value) return
  emit("close")
}

const submit = async (): Promise<void> => {
  if (!canSubmit.value) return
  busy.value = true
  errorText.value = ""
  const message = await props.submitHandler({
    student_id: studentId.value,
    name: name.value.trim(),
    college: college.value.trim(),
    major: major.value.trim(),
    admin_class_id: adminClassId.value || null,
    elective_class_id: electiveClassId.value || null,
  })
  busy.value = false
  if (message) {
    errorText.value = message
    return
  }
  emit("created", studentId.value, name.value.trim())
}
</script>

<style scoped>
.body {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.fld {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 12px;
  color: var(--ink-2);
  min-width: 0;
}
.form-row {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  min-width: 0;
}
.form-row .fld {
  flex: 1;
  min-width: 160px;
}
input,
select {
  box-sizing: border-box;
  height: 34px;
  width: 100%;
  padding: 0 10px;
  border: 1px solid var(--line);
  border-radius: var(--r-ctl);
  background: var(--card);
  color: var(--ink);
  font-family: var(--font);
  font-size: 13px;
}
.tips {
  margin: 0;
  font-size: 12px;
  color: var(--ink-3);
}
.err {
  margin: 0;
  font-size: 12px;
  color: var(--bad);
}
.warn {
  margin: 0;
  padding: 10px 12px;
  border: 1px solid var(--line);
  border-radius: var(--r-ctl);
  background: var(--card-2);
  color: var(--warn);
  font-size: 12px;
  line-height: 1.7;
}
.warn b {
  color: var(--bad);
}
</style>
