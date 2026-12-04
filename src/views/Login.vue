<template>
  <div class="auth">
    <div class="auth-box">
      <AuthBrand />

      <div class="card auth-card">
        <div class="seg-tabs auth-seg" role="tablist" aria-label="登录 / 注册">
          <button type="button" class="t on" role="tab" aria-selected="true" aria-current="page">
            登录
          </button>
          <RouterLink class="t" role="tab" :to="{ path: '/register', query: route.query }">
            注册
          </RouterLink>
        </div>

        <form class="auth-form" @submit.prevent="handleLogin">
          <label class="fld" for="login-username">
            <span>用户名</span>
            <input
              id="login-username"
              v-model.trim="formData.username"
              class="inp"
              name="username"
              type="text"
              placeholder="请输入用户名"
              autocomplete="username"
            />
          </label>
          <label class="fld" for="login-password">
            <span>密码</span>
            <input
              id="login-password"
              v-model="formData.password"
              class="inp"
              name="password"
              type="password"
              placeholder="请输入密码"
              autocomplete="current-password"
            />
          </label>
          <AppButton type="submit" variant="primary" size="lg" block :disabled="wait"
            >登录</AppButton
          >
        </form>

        <div class="hint">学生用学号认领账号 · 教师用邀请码注册 · 忘记密码请联系管理员</div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from "vue"
import { useRoute } from "vue-router"
import { useUserStore } from "@/stores/user"
import Toast from "@/utils/toast"
import API from "@/utils/api"
import AppButton from "@/components/ui/AppButton.vue"
import AuthBrand from "@/components/auth/AuthBrand.vue"
import { hashPassword } from "@/utils/hash"
import { roleLandingPath } from "@/utils/role"
import { browserCookieAvailability, redirectToSecurePage, safeRedirectPath } from "@/utils/cookie"
import type { UserAuthLoginRequest as FormData } from "@/utils/api"

/**
 * 登录页（v11 demo data-screen="login"，结构级）。
 *
 * 布局：壳外整页居中 .auth/.auth-box；卡内 登录/注册 分段 tab（切换 = 路由跳 /register，保留 ?redirect）。
 * 逻辑：原样保留 PR5 的登录链路（Cookie 可用性检测 → hash → 登录 → /auth/me 二次确认 →
 *   safeRedirectPath(route.query.redirect, roleHome) 整页跳转），只换排版，不重写跳转。
 */
const route = useRoute()

// 如果 wait 为 true，则禁用按钮
const wait = ref<boolean>(false)

const formData = ref<FormData>({
  username: "",
  password: "",
})

// 少数环境下页面可能停在 HTTP（未经过 Nginx 跳转），登录前先整页切到 HTTPS。
onMounted(() => {
  redirectToSecurePage()
})

// 处理登录
const handleLogin = async () => {
  if (wait.value) return
  wait.value = true
  try {
    // 登录前先确认浏览器真的能保存本站 Cookie：navigator.cookieEnabled 只反映总体开关，
    // 无痕/隐私模式、HTTP 页面、Cell Cookie 策略等都会导致「登录成功但立刻被弹回登录页」。
    const availability = browserCookieAvailability()
    if (!availability.ok) {
      if (availability.reason === "insecure") {
        redirectToSecurePage()
        Toast.error(
          "当前页面不是 HTTPS，正在跳转到安全地址；如未跳转请手动访问 https://" +
            window.location.host,
        )
      } else if (availability.reason === "disabled") {
        Toast.error(
          "浏览器已禁用 Cookie，无法保持登录状态；请在浏览器设置中允许本站 Cookie 后重试。",
        )
      } else {
        Toast.error("浏览器阻止了本站 Cookie（请关闭无痕/隐私模式、允许 Cookie 后重试）。")
      }
      return
    }

    const hashedFormData = {
      ...formData.value,
      password: hashPassword(formData.value.password),
    }

    const response = await API.user.auth.login(hashedFormData)
    Toast.stdResponse(response)
    if (!response.success) return

    // 登录接口成功不代表浏览器保存了 HttpOnly 会话 Cookie；立即请求 /auth/me 做二次确认。
    const userStore = useUserStore()
    const sessionReady = await userStore.ensureInitialized(true)
    if (!sessionReady) {
      Toast.error(
        "登录成功，但浏览器没有保存登录 Cookie：请允许本站 Cookie、关闭无痕模式，并确认通过 https 访问后重试。",
      )
      return
    }

    // 整页跳转（而非 SPA 路由跳转）：保证会话 Cookie 在进入业务页面前已提交给浏览器。
    // 有站内 redirect 优先；否则按角色落地：教师/助教 → 全组状态，管理员 → 后台首页，学生 → 首页。
    const roleHome = roleLandingPath(userStore.roleId)
    window.location.replace(safeRedirectPath(route.query.redirect, roleHome))
  } finally {
    wait.value = false
  }
}
</script>

<style scoped>
/* public 页不渲染壳（.main padding = 0），这里补整页高度与窄屏左右留白（只改布局） */
.auth {
  min-height: 100vh;
  padding: 24px 16px;
}
</style>
