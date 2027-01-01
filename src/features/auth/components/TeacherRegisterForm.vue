<template>
  <form class="form" novalidate @submit.prevent="submit">
    <ErrorState v-if="errorText" :title="errorTitle" :message="errorText" @retry="submit" />

    <label class="fld">
      <span>教师邀请码</span>
      <input
        v-model.trim="inviteCode"
        name="invite_code"
        autocomplete="off"
        :disabled="submitting"
      />
      <em
        v-if="fieldError.inviteCode"
        class="note-bad"
        data-testid="field-error"
        data-field="invite_code"
        >{{ fieldError.inviteCode }}</em
      >
    </label>

    <label class="fld">
      <span>用户名（3..32 位字母、数字或下划线）</span>
      <input
        v-model.trim="username"
        name="username"
        autocomplete="username"
        :disabled="submitting"
      />
      <em
        v-if="fieldError.username"
        class="note-bad"
        data-testid="field-error"
        data-field="username"
        >{{ fieldError.username }}</em
      >
    </label>

    <label class="fld">
      <span>姓名</span>
      <input v-model.trim="name" name="name" autocomplete="name" :disabled="submitting" />
      <em v-if="fieldError.name" class="note-bad" data-testid="field-error" data-field="name">{{
        fieldError.name
      }}</em>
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
      <em
        v-if="fieldError.password"
        class="note-bad"
        data-testid="field-error"
        data-field="password"
        >{{ fieldError.password }}</em
      >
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
      <em
        v-if="fieldError.confirm"
        class="note-bad"
        data-testid="field-error"
        data-field="confirm"
        >{{ fieldError.confirm }}</em
      >
    </label>

    <AppButton variant="primary" type="submit" block :disabled="submitting">
      {{ submitting ? "注册中…" : "教师注册" }}
    </AppButton>

    <p class="note">
      在校学生请走<RouterLink to="/register">学生认领</RouterLink>；已有账号<RouterLink to="/login"
        >去登录</RouterLink
      >
    </p>
  </form>
</template>

<script setup lang="ts">
/**
 * 教师邀请码注册（《用户与登录》）。
 * 邀请码由管理员下发，服务端只存哈希；失败常见 400（格式）/409（用户名占用）/422（邀请码无效）。
 */
import { reactive, ref } from "vue"
import { RouterLink, useRouter } from "vue-router"
import { teacherRegister } from "../api"
import { problemMessage } from "@/shared/api/problem"
import {
  checkName,
  checkPasswordConfirm,
  checkPasswordPolicy,
  checkUsername,
} from "@/shared/utils/password"
import AppButton from "@/shared/ui/AppButton.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"

const router = useRouter()

const inviteCode = ref("")
const username = ref("")
const name = ref("")
const password = ref("")
const confirm = ref("")
const submitting = ref(false)
const errorText = ref("")
const errorTitle = ref("注册失败")
const fieldError = reactive({
  inviteCode: "",
  username: "",
  name: "",
  password: "",
  confirm: "",
})

const validate = (): boolean => {
  fieldError.inviteCode = inviteCode.value ? "" : "请输入教师邀请码"
  fieldError.username = checkUsername(username.value).error
  fieldError.name = checkName(name.value).error
  fieldError.password = checkPasswordPolicy(password.value).error
  fieldError.confirm = checkPasswordConfirm(password.value, confirm.value).error
  return !Object.values(fieldError).some(Boolean)
}

const submit = async (): Promise<void> => {
  if (submitting.value) return
  errorText.value = ""
  if (!validate()) return
  submitting.value = true
  const result = await teacherRegister({
    invite_code: inviteCode.value,
    username: username.value,
    name: name.value,
    password: password.value,
  })
  submitting.value = false
  if (result.problem) {
    errorTitle.value = result.problem.code === "INVALID_ARGUMENT" ? "邀请码无效" : "注册失败"
    errorText.value = problemMessage(result.problem)
    return
  }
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
