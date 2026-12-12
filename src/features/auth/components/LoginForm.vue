<template>
  <form class="form" novalidate @submit.prevent="submit">
    <ErrorState v-if="errorText" :title="errorTitle" :message="errorText" @retry="submit" />

    <label class="fld">
      <span>用户名</span>
      <input
        v-model.trim="username"
        name="username"
        autocomplete="username"
        :disabled="submitting"
        :aria-invalid="fieldError.username ? 'true' : undefined"
      />
      <em v-if="fieldError.username" class="err">{{ fieldError.username }}</em>
    </label>

    <label class="fld">
      <span>密码</span>
      <input
        v-model="password"
        name="password"
        type="password"
        autocomplete="current-password"
        :disabled="submitting"
        :aria-invalid="fieldError.password ? 'true' : undefined"
      />
      <em v-if="fieldError.password" class="err">{{ fieldError.password }}</em>
    </label>

    <div class="remember">
      <label class="check">
        <input
          v-model="remember"
          name="remember"
          type="checkbox"
          autocomplete="off"
          :disabled="submitting"
        />
        <span>记住我（最长 30 天）</span>
      </label>
      <p class="hint">连续 7 天未使用会自动退出；公用电脑请取消勾选</p>
    </div>

    <AppButton variant="primary" type="submit" block :disabled="submitting">
      {{ submitting ? "登录中…" : "登录" }}
    </AppButton>

    <p class="hint">没有账号？<RouterLink to="/register">学生认领 / 教师注册</RouterLink></p>
  </form>
</template>

<script setup lang="ts">
/**
 * 登录表单（W2-16）。
 * - 失败提示优先用后端 problem.detail（08 §2.1 #5 统一 401 不区分原因）
 * - 成功后由页面按 safeRedirect 回跳
 * - 「记住我」默认勾选（ADR-030）：true 持久 Cookie，false 会话级 Cookie
 */
import { reactive, ref } from "vue"
import { RouterLink } from "vue-router"
import { useAuthStore } from "@/shared/stores/auth"
import { problemMessage } from "@/shared/api/problem"
import AppButton from "@/shared/ui/AppButton.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"

const emit = defineEmits<{ success: [] }>()

const auth = useAuthStore()
const username = ref("")
const password = ref("")
/** 默认勾选：常用设备免重复登录；公用电脑可取消（会话级 Cookie，关浏览器即失效）。 */
const remember = ref(true)
const submitting = ref(false)
const errorText = ref("")
const errorTitle = ref("登录失败")
const fieldError = reactive<{ username: string; password: string }>({ username: "", password: "" })

const validate = (): boolean => {
  fieldError.username = username.value ? "" : "请输入用户名"
  fieldError.password = password.value ? "" : "请输入密码"
  return !fieldError.username && !fieldError.password
}

const submit = async (): Promise<void> => {
  if (submitting.value) return
  errorText.value = ""
  if (!validate()) return
  submitting.value = true
  const problem = await auth.login(username.value, password.value, remember.value)
  submitting.value = false
  if (problem) {
    errorTitle.value = problem.code === "RATE_LIMITED" ? "登录过于频繁" : "登录失败"
    errorText.value = problemMessage(problem)
    return
  }
  emit("success")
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
.remember {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.check {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  font-size: 12px;
  color: var(--ink-2);
  cursor: pointer;
}
.check input {
  flex: none;
  margin: 0;
}
.err {
  color: var(--bad);
  font-size: 12px;
  font-style: normal;
}
.hint {
  margin: 0;
  font-size: 12px;
  color: var(--ink-3);
}
</style>
