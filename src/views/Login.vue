<template>
  <BaseLayout>
    <div class="login-box">
      <div class="login-title">登录</div>
      <div class="login-form">
        <div class="form-item">
          <label>账号</label>
          <input type="text" v-model="formData.username" placeholder="请输入账号" />
        </div>
        <div class="form-item">
          <label>密码</label>
          <input type="password" v-model="formData.password" placeholder="请输入密码" />
        </div>
        <div class="form-actions">
          <div class="to-register">
            没有账号？<router-link to="/register">立即注册</router-link>
          </div>
          <button class="login-btn" @click="handleLogin()" :disabled="wait">登录</button>
        </div>
      </div>
    </div>
  </BaseLayout>
</template>

<script setup lang="ts">
import { onMounted, ref } from "vue"
import { useRoute } from "vue-router"
import { useUserStore } from "@/stores/user"
import Toast from "@/utils/toast"
import API from "@/utils/api"
import BaseLayout from "@/components/BaseLayout.vue"
import { hashPassword } from "@/utils/hash"
import { browserCookieAvailability, redirectToSecurePage, safeRedirectPath } from "@/utils/cookie"
import type { UserAuthLoginRequest as FormData } from "@/utils/api"

const route = useRoute()

// 如果wait为true，则禁用按钮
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
    // 有站内 redirect 优先；否则教练 / 管理员落到全组状态，学生回首页。
    const roleHome = userStore.isAdmin || userStore.isCoach ? "/coach/overview" : "/"
    window.location.replace(safeRedirectPath(route.query.redirect, roleHome))
  } finally {
    wait.value = false
  }
}
</script>

<style scoped>
.login-box {
  width: 350px;
  margin: 0 auto;
  border: 1px solid var(--divider-color);
  border-radius: 5px;
  color: var(--text-default-color);
}

.login-title {
  font-size: var(--text-2xl);
  padding: 20px;
  border-bottom: 1px solid var(--divider-color);
}

.login-form {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 20px;
}

.form-item {
  display: flex;
  flex-direction: row;
  justify-content: space-between;
}

.form-item input {
  outline: none;
  color: var(--text-default-color);
  border: 1px solid var(--divider-color);
  /* 如果用户使用自动填充，会显示input:-internal-autofill-selected伪元素，
    默认白色背景样式，在深色模式下极其不美观，该伪元素又无法自定义，故使用内阴影填充覆盖。
    另外该伪元素文字样式为黑色，深色模式下观察困难，暂无解决方案（你奶奶滴）。  */
  box-shadow: 0 0 0px 100px var(--background-color-1) inset;
  padding: 10px 20px;
  background-color: var(--background-color-1);
  border-radius: 6px;
}

.form-item input:focus {
  border: 1px solid var(--input-active-color);
}

.form-actions {
  display: flex;
  flex-direction: row;
  justify-content: space-between;
  align-items: center;
}

.form-actions a {
  color: var(--text-link-color);
}

.login-btn {
  width: 100px;
  height: 40px;
  color: var(--text-secondary-color);
  border: 1px solid var(--divider-color);
  background-color: var(--background-color-2);
  border-radius: var(--control-radius);
  cursor: pointer;
  font-family: inherit;
  font-size: var(--text-sm);
  font-weight: 800;
  line-height: 1;
  transition:
    background-color 0.2s ease,
    border-color 0.2s ease,
    color 0.2s ease,
    opacity 0.2s ease;
}

.login-btn:hover {
  color: white;
  border-color: var(--neon-cyan);
  background-color: var(--neon-cyan);
}

.login-btn:disabled {
  opacity: 0.55;
  background-color: var(--background-color-2);
  cursor: not-allowed;
}

.login-btn:disabled:hover {
  color: var(--text-secondary-color);
  border-color: var(--divider-color);
  background-color: var(--background-color-2);
}
</style>
