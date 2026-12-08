<template>
  <form class="form" novalidate @submit.prevent="submit">
    <ErrorState v-if="errorText" :title="errorTitle" :message="errorText" @retry="submit" />
    <p v-if="successText" class="ok">{{ successText }}</p>

    <label class="fld">
      <span>学号（7 位或 10 位均可，驱动自动归一为 10 位）</span>
      <input
        v-model.trim="studentNo"
        name="student_no"
        inputmode="numeric"
        autocomplete="off"
        :disabled="submitting"
        :aria-invalid="fieldError.studentNo ? 'true' : undefined"
        @blur="normalizeHint"
      />
      <em v-if="normalized" class="tips">将提交：{{ normalized }}</em>
      <em v-if="fieldError.studentNo" class="err">{{ fieldError.studentNo }}</em>
    </label>

    <label class="fld">
      <span>姓名</span>
      <input v-model.trim="name" name="name" autocomplete="name" :disabled="submitting" />
      <em v-if="fieldError.name" class="err">{{ fieldError.name }}</em>
    </label>

    <label class="fld">
      <span>用户名（3..32 位字母、数字或下划线）</span>
      <input
        v-model.trim="username"
        name="username"
        autocomplete="username"
        :disabled="submitting"
      />
      <em v-if="fieldError.username" class="err">{{ fieldError.username }}</em>
    </label>

    <label class="fld">
      <span>密码（10..128 位）</span>
      <input
        v-model="password"
        name="password"
        type="password"
        autocomplete="new-password"
        :disabled="submitting"
      />
      <em v-if="fieldError.password" class="err">{{ fieldError.password }}</em>
    </label>

    <label class="fld">
      <span>确认密码</span>
      <input
        v-model="confirm"
        name="confirm"
        type="password"
        autocomplete="new-password"
        :disabled="submitting"
      />
      <em v-if="fieldError.confirm" class="err">{{ fieldError.confirm }}</em>
    </label>

    <AppButton variant="primary" type="submit" block :disabled="submitting">
      {{ submitting ? "认领中…" : "认领账号" }}
    </AppButton>

    <p class="hint">
      已有账号？<RouterLink to="/login">去登录</RouterLink> · 教师请用<RouterLink
        to="/register?tab=teacher"
        >邀请码注册</RouterLink
      >
    </p>
  </form>
</template>

<script setup lang="ts">
/**
 * 学生认领注册（W2-16 / 08 §2.2）。
 *
 * 前端职责：学号归一（7→10，与后端 org 规则逐条一致）+ 表单早校验；
 * 名单匹配/姓名精确比对/唯一性都在后端，失败按 problem.code 给出可读提示：
 *   404 NOT_FOUND（名单无）、409 ALREADY_EXISTS（学号/用户名已用）、422 UNPROCESSABLE（姓名不符）。
 * 成功后不自动登录（08 §2.2 #3：不返回会话），提示后跳登录页。
 */
import { computed, reactive, ref } from "vue"
import { RouterLink, useRouter } from "vue-router"
import { claimRegister } from "../api"
import { problemMessage } from "@/shared/api/problem"
import { normalizeStudentId10 } from "@/shared/utils/studentId"
import {
  checkName,
  checkPasswordConfirm,
  checkPasswordPolicy,
  checkUsername,
} from "@/shared/utils/password"
import AppButton from "@/shared/ui/AppButton.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"

const router = useRouter()

const studentNo = ref("")
const name = ref("")
const username = ref("")
const password = ref("")
const confirm = ref("")
const submitting = ref(false)
const errorText = ref("")
const errorTitle = ref("认领失败")
const successText = ref("")
const normalized = computed(() => normalizeStudentId10(studentNo.value).studentId10)
const fieldError = reactive({
  studentNo: "",
  name: "",
  username: "",
  password: "",
  confirm: "",
})

const normalizeHint = (): void => {
  if (!studentNo.value) return
  const result = normalizeStudentId10(studentNo.value)
  fieldError.studentNo = result.error
}

const validate = (): boolean => {
  const sid = normalizeStudentId10(studentNo.value)
  const nameCheck = checkName(name.value)
  const userCheck = checkUsername(username.value)
  const pwdCheck = checkPasswordPolicy(password.value)
  const confirmCheck = checkPasswordConfirm(password.value, confirm.value)
  fieldError.studentNo = sid.error
  fieldError.name = nameCheck.error
  fieldError.username = userCheck.error
  fieldError.password = pwdCheck.error
  fieldError.confirm = confirmCheck.error
  return !Object.values(fieldError).some(Boolean)
}

const submit = async (): Promise<void> => {
  if (submitting.value) return
  errorText.value = ""
  successText.value = ""
  if (!validate()) return
  submitting.value = true
  const result = await claimRegister({
    student_id: normalizeStudentId10(studentNo.value).studentId10,
    name: name.value,
    username: username.value,
    password: password.value,
  })
  submitting.value = false
  if (result.problem) {
    errorTitle.value = result.problem.code === "NOT_FOUND" ? "名单中没有这条记录" : "认领失败"
    errorText.value = problemMessage(result.problem)
    return
  }
  successText.value = "认领成功，即将前往登录…"
  await router.replace({ path: "/login", query: { registered: "1" } })
}
</script>

<style scoped>
.form {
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
.fld input {
  height: 34px;
  padding: 0 10px;
  border: 1px solid var(--line);
  border-radius: var(--r-ctl);
  background: var(--card);
  color: var(--ink);
  font-family: var(--font);
  font-size: 13px;
}
.fld input[aria-invalid="true"] {
  border-color: var(--bad);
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
.ok {
  margin: 0;
  color: var(--ok);
  font-size: 12px;
}
.hint {
  margin: 0;
  font-size: 12px;
  color: var(--ink-3);
}
</style>
