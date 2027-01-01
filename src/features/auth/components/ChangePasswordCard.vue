<template>
  <section class="card" data-testid="change-password">
    <div class="card-h">
      <div class="card-t">修改密码</div>
      <div class="card-s">修改成功后其它设备上的旧会话立即失效，本机会要求重新登录</div>
    </div>
    <div class="card-b">
      <ErrorState v-if="errorText" :title="errorTitle" :message="errorText" @retry="submit" />

      <form class="form" data-testid="change-password-form" novalidate @submit.prevent="submit">
        <label class="fld">
          <span>当前密码</span>
          <input
            v-model="currentPassword"
            class="inp"
            name="current_password"
            type="password"
            autocomplete="current-password"
            data-testid="password-current"
            :disabled="submitting"
          />
          <span v-if="fieldError.currentPassword" class="note-bad">{{
            fieldError.currentPassword
          }}</span>
        </label>
        <label class="fld">
          <span>新密码（10..128 位）</span>
          <input
            v-model="newPassword"
            class="inp"
            name="new_password"
            type="password"
            autocomplete="new-password"
            data-testid="password-new"
            :disabled="submitting"
          />
          <span v-if="fieldError.newPassword" class="note-bad" data-testid="password-new-error">{{
            fieldError.newPassword
          }}</span>
        </label>
        <label class="fld">
          <span>确认新密码</span>
          <input
            v-model="confirm"
            class="inp"
            name="confirm_password"
            type="password"
            autocomplete="new-password"
            data-testid="password-confirm"
            :disabled="submitting"
          />
          <span v-if="fieldError.confirm" class="note-bad" data-testid="password-confirm-error">{{
            fieldError.confirm
          }}</span>
        </label>
        <div class="actions">
          <AppButton variant="primary" type="submit" :disabled="submitting">
            {{ submitting ? "修改中…" : "修改密码" }}
          </AppButton>
        </div>
      </form>
    </div>
  </section>
</template>

<script setup lang="ts">
/**
 * 改密卡（《用户与登录》 #6 / ADR-017）。
 * 契约：PATCH /api/auth/password → 204；当前密码错统一 422（不区分账号状态）。
 * 成功后由父页面登出并跳登录页（其它设备旧会话已失效）。
 */
import { reactive, ref } from "vue"
import { changePassword } from "../api"
import { problemMessage } from "@/shared/api/problem"
import { checkPasswordConfirm, checkPasswordPolicy } from "@/shared/utils/password"
import AppButton from "@/shared/ui/AppButton.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"

const emit = defineEmits<{ changed: [] }>()

const currentPassword = ref("")
const newPassword = ref("")
const confirm = ref("")
const submitting = ref(false)
const errorText = ref("")
const errorTitle = ref("修改失败")
const fieldError = reactive({ currentPassword: "", newPassword: "", confirm: "" })

const validate = (): boolean => {
  fieldError.currentPassword = currentPassword.value ? "" : "请输入当前密码"
  const policy = checkPasswordPolicy(newPassword.value)
  fieldError.newPassword =
    policy.error || (newPassword.value === currentPassword.value ? "新密码不能与当前密码相同" : "")
  fieldError.confirm = checkPasswordConfirm(newPassword.value, confirm.value).error
  return !Object.values(fieldError).some(Boolean)
}

const submit = async (): Promise<void> => {
  if (submitting.value) return
  errorText.value = ""
  if (!validate()) return
  submitting.value = true
  const result = await changePassword({
    current_password: currentPassword.value,
    new_password: newPassword.value,
  })
  submitting.value = false
  if (result.problem) {
    errorTitle.value = result.problem.status === 422 ? "当前密码不正确" : "修改失败"
    errorText.value = problemMessage(result.problem)
    return
  }
  currentPassword.value = ""
  newPassword.value = ""
  confirm.value = ""
  emit("changed")
}
</script>

<style scoped>
.form {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 16px;
}
.form .fld {
  flex: 1 1 240px;
  max-width: 320px;
  min-width: 0;
}
.actions {
  display: flex;
  justify-content: flex-end;
}
</style>
