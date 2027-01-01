<template>
  <AppModal
    :open="open"
    title="删除名单行"
    :subtitle="student ? student.name + ' · ' + student.student_id : ''"
    :width="460"
    :close-on-backdrop="!busy"
    @close="requestClose"
  >
    <div class="body">
      <ErrorState v-if="errorText" title="删除失败" :message="errorText" @retry="submit" />

      <p class="warn" data-testid="roster-delete-irreversible">
        将删除学号 <b>{{ student?.student_id }}</b> 的名单行，无法恢复。
      </p>
      <p class="note" data-testid="roster-delete-account-note">
        账号保留：已认领的账号可以继续登录，OJ
        绑定与提交记录都不动；这里只清掉该账号的班级归属（班级统计里不再计入）。班级与导入日志不删。
      </p>
      <p v-if="student && !student.claimed" class="note">
        该学生还没有认领账号：删掉名单行后就无法再认领，需要重新导入才能恢复。
      </p>
      <label class="fld">
        <span
          >请输入学号 <b>{{ student?.student_id }}</b> 以确认：</span
        >
        <input
          v-model="confirmId"
          maxlength="10"
          :disabled="busy"
          data-testid="roster-delete-confirm-id"
          :placeholder="student?.student_id ?? ''"
        />
      </label>
      <em v-if="confirmId && !matches" class="err" data-testid="roster-delete-mismatch"
        >学号不一致，请重新输入</em
      >
    </div>
    <template #footer>
      <AppButton size="sm" :disabled="busy" data-testid="confirm-cancel" @click="requestClose"
        >取消</AppButton
      >
      <AppButton
        size="sm"
        variant="danger"
        :disabled="!matches || busy"
        data-testid="roster-delete-confirm"
        @click="submit"
      >
        {{ busy ? "删除中…" : "确认删除名单行" }}
      </AppButton>
    </template>
  </AppModal>
</template>

<script setup lang="ts">
/**
 * 删除一个名单行（危险等级=高）：必须手工输入学号才能确认。
 *
 * 语义关键：删的是「名单行」，不是账号——已认领账号保留，只清班级归属；
 * 后端同一事务把 memberships 两列置 NULL，iam.users 不动。
 */
import { computed, ref, watch } from "vue"
import AppButton from "@/shared/ui/AppButton.vue"
import AppModal from "@/shared/ui/AppModal.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import type { RosterStudent } from "../api"

const props = defineProps<{
  open: boolean
  student: RosterStudent | null
  submitHandler: (studentId: string) => Promise<string>
}>()

const emit = defineEmits<{ close: []; deleted: [] }>()

const confirmId = ref("")
const busy = ref(false)
const errorText = ref("")

watch(
  () => [props.open, props.student?.student_id] as const,
  ([open]) => {
    if (!open) return
    confirmId.value = ""
    busy.value = false
    errorText.value = ""
  },
  { immediate: true },
)

const matches = computed(
  () => Boolean(props.student) && confirmId.value.trim() === props.student?.student_id,
)

const requestClose = (): void => {
  if (busy.value) return
  emit("close")
}

const submit = async (): Promise<void> => {
  if (!matches.value || busy.value || !props.student) return
  busy.value = true
  errorText.value = ""
  const message = await props.submitHandler(props.student.student_id)
  busy.value = false
  if (message) {
    errorText.value = message
    return
  }
  emit("deleted")
}
</script>

<style scoped>
.body {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.warn {
  margin: 0;
  padding: 10px 12px;
  border: 1px solid var(--line);
  border-radius: var(--r-ctl);
  background: var(--card-2);
  color: var(--bad);
  font-size: 12px;
  line-height: 1.7;
}
.note {
  margin: 0;
  font-size: 13px;
  line-height: 1.7;
  color: var(--ink-2);
}
.fld {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 12px;
  color: var(--ink-2);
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
  margin: 0;
  font-size: 12px;
  color: var(--bad);
  font-style: normal;
}
</style>
