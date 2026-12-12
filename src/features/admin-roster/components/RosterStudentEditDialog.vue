<template>
  <AppModal
    :open="open"
    title="编辑名单学生"
    :subtitle="student ? student.student_id : ''"
    :width="560"
    :close-on-backdrop="!busy"
    @close="requestClose"
  >
    <div class="body">
      <ErrorState v-if="errorText" title="保存失败" :message="errorText" @retry="submit" />

      <label class="fld">
        <span>学号（不可修改）</span>
        <input :value="student?.student_id ?? ''" readonly data-testid="roster-edit-student-id" />
        <em class="tips">学号是名单主键；录错请删除该行后重新导入。</em>
      </label>

      <label class="fld">
        <span>姓名（1..64）</span>
        <input v-model="name" maxlength="64" data-testid="roster-edit-name" :disabled="busy" />
      </label>

      <label class="fld">
        <span>学院（≤128）</span>
        <input
          v-model="college"
          maxlength="128"
          data-testid="roster-edit-college"
          :disabled="busy"
        />
      </label>

      <label class="fld">
        <span>专业（≤128）</span>
        <input v-model="major" maxlength="128" data-testid="roster-edit-major" :disabled="busy" />
      </label>

      <label class="fld">
        <span>行政班</span>
        <select v-model="adminClassId" data-testid="roster-edit-admin-class" :disabled="busy">
          <option value="">未分配</option>
          <option v-for="item in adminClasses" :key="item.id" :value="item.id">
            {{ item.name }}
          </option>
        </select>
      </label>

      <label class="fld">
        <span>选课班</span>
        <select v-model="electiveClassId" data-testid="roster-edit-elective-class" :disabled="busy">
          <option value="">未分配</option>
          <option v-for="item in electiveClasses" :key="item.id" :value="item.id">
            {{ item.name }}
          </option>
        </select>
      </label>

      <p v-if="bothEmpty" class="err" data-testid="roster-edit-class-error">
        行政班与选课班不能同时为空：名单里没有班级的行会被删除。
      </p>

      <ul v-if="diff.length" class="diff" data-testid="roster-edit-diff">
        <li v-for="row in diff" :key="row.label">
          <span class="diff-label">{{ row.label }}</span>
          <span class="diff-old">{{ row.before }}</span>
          <span class="diff-arrow" aria-hidden="true">→</span>
          <span class="diff-new">{{ row.after }}</span>
        </li>
      </ul>
      <p v-else class="tips" data-testid="roster-edit-nochange">还没有改动。</p>

      <p v-if="nameSyncWarning" class="warn" data-testid="roster-edit-name-warning">
        该学生已认领账号：改姓名会同时改掉账号姓名，旧的姓名不保留、不可恢复。
      </p>
    </div>
    <template #footer>
      <AppButton size="sm" :disabled="busy" @click="requestClose">取消</AppButton>
      <AppButton
        size="sm"
        variant="primary"
        :disabled="!canSubmit"
        data-testid="roster-edit-save"
        @click="submit"
      >
        {{ busy ? "保存中…" : "保存修改" }}
      </AppButton>
    </template>
  </AppModal>
</template>

<script setup lang="ts">
/**
 * 编辑一个名单学生（整行替换，学号只读）。
 *
 * 危险等级=中：保存前展示「改前 → 改后」逐字段 diff；已认领学生改姓名时红字提示
 * 会同步改账号姓名且不可恢复（后端同事务写 iam.users.name，名单是姓名的唯一来源）。
 */
import { computed, ref, watch } from "vue"
import AppButton from "@/shared/ui/AppButton.vue"
import AppModal from "@/shared/ui/AppModal.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import type { RosterClassOption, RosterStudent, RosterStudentUpdateRequest } from "../api"

const props = defineProps<{
  open: boolean
  student: RosterStudent | null
  classes: RosterClassOption[]
  submitHandler: (studentId: string, body: RosterStudentUpdateRequest) => Promise<string>
}>()

const emit = defineEmits<{ close: []; saved: [] }>()

const name = ref("")
const college = ref("")
const major = ref("")
const adminClassId = ref("")
const electiveClassId = ref("")
const busy = ref(false)
const errorText = ref("")

const adminClasses = computed(() => props.classes.filter((item) => item.type === "ADMIN"))
const electiveClasses = computed(() => props.classes.filter((item) => item.type === "ELECTIVE"))

const classNameOf = (id: string): string => props.classes.find((item) => item.id === id)?.name ?? ""

watch(
  () => [props.open, props.student?.student_id] as const,
  ([open]) => {
    if (!open) return
    const current = props.student
    name.value = current?.name ?? ""
    college.value = current?.college ?? ""
    major.value = current?.major ?? ""
    adminClassId.value = current?.admin_class?.id ?? ""
    electiveClassId.value = current?.elective_class?.id ?? ""
    busy.value = false
    errorText.value = ""
  },
  { immediate: true },
)

const bothEmpty = computed(() => !adminClassId.value && !electiveClassId.value)

const nameSyncWarning = computed(
  () => props.student?.claimed === true && props.student.name !== name.value.trim(),
)

const valid = computed(() => {
  const trimmed = name.value.trim()
  if (!trimmed || trimmed.length > 64) return false
  if (college.value.trim().length > 128 || major.value.trim().length > 128) return false
  return !bothEmpty.value
})

interface DiffRow {
  label: string
  before: string
  after: string
}

/** 「改前 → 改后」逐字段 diff：只列真正变化的字段 */
const diff = computed<DiffRow[]>(() => {
  const current = props.student
  if (!current) return []
  const rows: DiffRow[] = []
  const push = (label: string, before: string, after: string): void => {
    if (before !== after) rows.push({ label, before: before || "—", after: after || "—" })
  }
  push("姓名", current.name, name.value.trim())
  push("学院", current.college, college.value.trim())
  push("专业", current.major, major.value.trim())
  push("行政班", current.admin_class?.name ?? "", classNameOf(adminClassId.value))
  push("选课班", current.elective_class?.name ?? "", classNameOf(electiveClassId.value))
  return rows
})

const canSubmit = computed(
  () => !busy.value && valid.value && diff.value.length > 0 && props.student !== null,
)

const requestClose = (): void => {
  if (busy.value) return
  emit("close")
}

const submit = async (): Promise<void> => {
  if (!canSubmit.value || !props.student) return
  busy.value = true
  errorText.value = ""
  const message = await props.submitHandler(props.student.student_id, {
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
  emit("saved")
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
input[readonly] {
  color: var(--ink-3);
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
.diff {
  margin: 0;
  padding: 8px 12px;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 4px;
  border: 1px solid var(--line);
  border-radius: var(--r-ctl);
  background: var(--card-2);
  font-size: 12px;
}
.diff li {
  display: flex;
  align-items: baseline;
  gap: 6px;
  flex-wrap: wrap;
}
.diff-label {
  min-width: 48px;
  color: var(--ink-3);
}
.diff-old {
  color: var(--ink-3);
  text-decoration: line-through;
}
.diff-arrow {
  color: var(--ink-3);
}
.diff-new {
  color: var(--ink);
  font-weight: var(--fw-medium);
}
</style>
