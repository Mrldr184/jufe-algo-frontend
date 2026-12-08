<template>
  <section class="auth-wrap">
    <form class="card" @submit.prevent="submit">
      <div class="card-h">
        <div class="card-t">登录</div>
        <div class="card-s">JUFE Algo</div>
      </div>
      <div class="card-b">
        <ErrorState v-if="errorText" :title="errorTitle" :message="errorText" @retry="submit" />
        <label class="fld">
          <span>用户名</span>
          <input v-model.trim="username" autocomplete="username" required />
        </label>
        <label class="fld">
          <span>密码</span>
          <input v-model="password" type="password" autocomplete="current-password" required />
        </label>
        <AppButton variant="primary" type="submit" block :disabled="submitting">
          {{ submitting ? "登录中…" : "登录" }}
        </AppButton>
        <p class="hint">没有账号？<RouterLink to="/register">去注册 / 认领</RouterLink></p>
      </div>
    </form>
  </section>
</template>

<script setup lang="ts">
import { ref } from "vue"
import { useRoute, useRouter, RouterLink } from "vue-router"
import { useAuthStore, safeRedirect, landingPathFor } from "@/shared/stores/auth"
import { problemMessage } from "@/shared/api/problem"
import AppButton from "@/shared/ui/AppButton.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"

const auth = useAuthStore()
const route = useRoute()
const router = useRouter()

const username = ref("")
const password = ref("")
const submitting = ref(false)
const errorText = ref("")
const errorTitle = ref("登录失败")

const submit = async (): Promise<void> => {
  if (submitting.value) return
  submitting.value = true
  errorText.value = ""
  const problem = await auth.login(username.value, password.value)
  submitting.value = false
  if (problem) {
    errorText.value = problemMessage(problem)
    return
  }
  const redirect = safeRedirect(route.query.redirect, landingPathFor(auth.role))
  await router.replace(redirect)
}
</script>

<style scoped>
.auth-wrap {
  max-width: 420px;
  margin: 40px auto;
}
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
  font-size: 16px;
  font-weight: var(--fw-bold);
  color: var(--ink);
}
.card-s {
  font-size: 12px;
  color: var(--ink-3);
}
.card-b {
  padding: 16px;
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
.hint {
  margin: 0;
  font-size: 12px;
  color: var(--ink-3);
}
</style>
