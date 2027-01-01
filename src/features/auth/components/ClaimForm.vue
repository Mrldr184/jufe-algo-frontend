<template>
  <form class="form" novalidate @submit.prevent="submit">
    <ErrorState
      v-if="errorText"
      :title="errorTitle"
      :message="errorText"
      :data-guide-step="errorGuideStep"
      @retry="submit"
    />
    <p v-if="successText" class="note tone-ok">{{ successText }}</p>

    <label class="fld">
      <span>学号（7 位或 10 位都可以）</span>
      <input
        v-model.trim="studentNo"
        name="student_no"
        inputmode="numeric"
        autocomplete="off"
        :disabled="submitting"
        :aria-invalid="fieldError.studentNo ? 'true' : undefined"
        @blur="normalizeHint"
      />
      <em v-if="normalized" class="note">将提交：{{ normalized }}</em>
      <em v-if="fieldError.studentNo" class="note-bad" data-testid="field-error">{{
        fieldError.studentNo
      }}</em>
    </label>

    <label class="fld">
      <span>姓名</span>
      <input
        v-model.trim="name"
        name="name"
        autocomplete="name"
        :disabled="submitting"
        :aria-invalid="fieldError.name ? 'true' : undefined"
      />
      <em v-if="fieldError.name" class="note-bad" data-testid="field-error">{{
        fieldError.name
      }}</em>
    </label>

    <label class="fld">
      <span>用户名（3..32 位字母、数字或下划线）</span>
      <input
        v-model.trim="username"
        name="username"
        autocomplete="username"
        :disabled="submitting"
        :aria-invalid="fieldError.username ? 'true' : undefined"
      />
      <em v-if="fieldError.username" class="note-bad" data-testid="field-error">{{
        fieldError.username
      }}</em>
    </label>

    <label class="fld">
      <span>密码</span>
      <input
        v-model="password"
        name="password"
        type="password"
        autocomplete="new-password"
        :disabled="submitting"
        :aria-invalid="fieldError.password ? 'true' : undefined"
      />
      <em class="note">至少 10 位</em>
      <em v-if="fieldError.password" class="note-bad" data-testid="field-error">{{
        fieldError.password
      }}</em>
    </label>

    <label class="fld">
      <span>确认密码</span>
      <input
        v-model="confirm"
        name="confirm"
        type="password"
        autocomplete="new-password"
        :disabled="submitting"
        :aria-invalid="fieldError.confirm ? 'true' : undefined"
      />
      <em v-if="fieldError.confirm" class="note-bad" data-testid="field-error">{{
        fieldError.confirm
      }}</em>
    </label>

    <AppButton variant="primary" type="submit" block :disabled="submitting">
      {{ submitting ? "认领中…" : "认领账号" }}
    </AppButton>

    <p class="note">
      已有账号？<RouterLink to="/login">去登录</RouterLink> · 教师请用<RouterLink
        to="/register?tab=teacher"
        >邀请码注册</RouterLink
      >
    </p>
  </form>
</template>

<script setup lang="ts">
/**
 * 学生认领注册（《用户与登录》）。
 *
 * 前端职责：学号归一（7→10，与后端 org 规则逐条一致）+ 表单早校验；
 * 名单匹配/姓名精确比对/唯一性都在后端。失败按 HTTP 状态码分流：
 *   404 名单无此学号 / 422 学号存在但姓名不符 / 400 字段不合规 / 409 已被占用 / 其它重试。
 * 成功后不自动登录（《用户与登录》 #3：不返回会话），提示后跳登录页。
 */
import { computed, reactive, ref } from "vue"
import { RouterLink, useRouter } from "vue-router"
import { claimRegister } from "../api"
import type { Problem } from "@/shared/api/problem"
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
const errorGuideStep = ref("")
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

/**
 * 认领失败按状态码给出不同的下一步：名单、姓名、参数三类失败的处理方式不同，
 * 统一按「学号不存在」提示会让姓名填错的学生无从判断。
 * 不转述后端 detail：名单匹配细节不对外展示，也不把内部措辞当用户指引。
 */
const claimFailure = (problem: Problem): { title: string; message: string; guideStep: string } => {
  switch (problem.status) {
    case 404:
      return {
        title: "学号不在名单",
        message: "请确认班级与批次已导入，或联系班助核对学号。",
        guideStep: "check-roster",
      }
    case 422:
      return {
        title: "姓名与名单不一致",
        message: "请核对姓名写法，须与教务名单完全一致。",
        guideStep: "check-name",
      }
    case 400:
      return {
        title: "输入不符合要求",
        message: "请按各输入框下方的提示修改后再提交。",
        guideStep: "fix-fields",
      }
    case 409:
      return {
        title: "学号或用户名已被占用",
        message: "若已认领过请直接登录，否则联系管理员核对。",
        guideStep: "check-account",
      }
    default:
      return {
        title: "认领失败",
        message: "请稍后重试；若多次失败，请联系管理员。",
        guideStep: "retry",
      }
  }
}

const submit = async (): Promise<void> => {
  if (submitting.value) return
  errorText.value = ""
  errorGuideStep.value = ""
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
    const failure = claimFailure(result.problem)
    errorTitle.value = failure.title
    errorText.value = failure.message
    errorGuideStep.value = failure.guideStep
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
</style>
