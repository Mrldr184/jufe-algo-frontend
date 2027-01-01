<template>
  <section class="auth-wrap">
    <div class="card">
      <div class="card-h">
        <div class="card-t">{{ title }}</div>
        <div class="card-s">JUFE Algo</div>
      </div>
      <div class="card-b">
        <p v-if="registered" class="note tone-ok">注册成功，请登录。</p>
        <p v-if="changed" class="ok">密码已修改，请用新密码登录。</p>
        <p v-if="redirectNotice" class="note">{{ redirectNotice }}</p>
        <LoginForm @success="onSuccess" />
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
/**
 * 登录页。
 * - 失败提示由 LoginForm 用 problem.detail 呈现
 * - 成功后按 safeRedirect 回跳；must_change_password=true 时强制去 /me/profile（《用户与登录》 #6）
 */
import { computed } from "vue"
import { useRoute, useRouter } from "vue-router"
import { LoginForm } from "@/features/auth"
import { landingPathFor, PROFILE_PATH, safeRedirect, useAuthStore } from "@/shared/stores/auth"

const auth = useAuthStore()
const route = useRoute()
const router = useRouter()

const registered = computed(() => route.query.registered === "1")
const changed = computed(() => route.query.changed === "1")
const redirectNotice = computed(() =>
  typeof route.query.redirect === "string" && route.query.redirect
    ? "登录后将返回：" + route.query.redirect
    : "",
)
const title = "登录"

const onSuccess = async (): Promise<void> => {
  if (auth.mustChangePassword) {
    await router.replace(PROFILE_PATH)
    return
  }
  const target = safeRedirect(route.query.redirect, landingPathFor(auth.role))
  await router.replace(target)
}
</script>

<style scoped>
.auth-wrap {
  width: 100%;
  max-width: var(--w-auth);
  min-height: calc(100dvh - 200px);
  margin: 0 auto;
  padding: 24px 0;
  display: grid;
  place-items: center;
}
.card {
  width: 100%;
}
.card-b {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
</style>
