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
            name="current_password"
            type="password"
            autocomplete="current-password"
            data-testid="password-current"
            :disabled="submitting"
          />
          <em v-if="fieldError.currentPassword" class="err">{{ fieldError.currentPassword }}</em>
        </label>
        <label class="fld">
          <span>新密码（10..128 位）</span>
          <input
            v-model="newPassword"
            name="new_password"
            type="password"
            autocomplete="new-password"
            data-testid="password-new"
            :disabled="submitting"
          />
          <em v-if="fieldError.newPassword" class="err">{{ fieldError.newPassword }}</em>
        </label>
        <label class="fld">
          <span>确认新密码</span>
          <input
            v-model="confirm"
            name="confirm_password"
            type="password"
            autocomplete="new-password"
            data-testid="password-confirm"
            :disabled="submitting"
          />
          <em v-if="fieldError.confirm" class="err">{{ fieldError.confirm }}</em>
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
 * 改密卡（W2-17 / 08 §2.1 #6 + ADR-017）。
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
.card {
  border: 1px solid var(--line);
  border-radius: var(--r-card);
  background: var(--card);
}
.card-h {
  padding: 14px 16px;
  border-bottom: 1px solid var(--line);
}
.card-t {
  font-size: 14px;
  font-weight: var(--fw-bold);
  color: var(--ink);
}
.card-s {
  font-size: 12px;
  color: var(--ink-3);
}
.card-b {
  padding: 16px;
}
.form {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 12px;
  align-items: end;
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
.err {
  color: var(--bad);
  font-size: 12px;
  font-style: normal;
}
.actions {
  display: flex;
  justify-content: flex-end;
}
</style>
