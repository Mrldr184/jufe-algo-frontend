<template>
  <div class="auth">
    <div class="auth-box">
      <AuthBrand />

      <div class="card auth-card">
        <div class="seg-tabs auth-seg" role="tablist" aria-label="登录 / 注册">
          <RouterLink class="t" role="tab" :to="{ path: '/login', query: route.query }">
            登录
          </RouterLink>
          <button type="button" class="t on" role="tab" aria-selected="true" aria-current="page">
            注册
          </button>
        </div>

        <form class="auth-form" @submit.prevent="handleRegister">
          <label class="fld" for="register-username">
            <span>用户名</span>
            <input
              id="register-username"
              v-model.trim="formData.username"
              class="inp"
              name="username"
              type="text"
              placeholder="请输入用户名"
              autocomplete="username"
            />
          </label>
          <label class="fld" for="register-password">
            <span>密码</span>
            <input
              id="register-password"
              v-model="formData.password"
              class="inp"
              name="password"
              type="password"
              placeholder="至少 8 位"
              autocomplete="new-password"
            />
          </label>
          <label class="fld" for="register-password-confirm">
            <span>确认密码</span>
            <input
              id="register-password-confirm"
              v-model="formData.passwordConfirm"
              class="inp"
              name="passwordConfirm"
              type="password"
              placeholder="请再次输入密码"
              autocomplete="new-password"
            />
          </label>
          <label class="fld" for="register-name">
            <span>姓名</span>
            <input
              id="register-name"
              v-model.trim="formData.name"
              class="inp"
              name="name"
              type="text"
              placeholder="请输入您的真实姓名"
              autocomplete="name"
            />
          </label>
          <label class="fld" for="register-email">
            <span>邮箱</span>
            <input
              id="register-email"
              v-model.trim="formData.email"
              class="inp"
              name="email"
              type="email"
              placeholder="请输入邮箱"
              autocomplete="email"
            />
          </label>
          <label class="fld" for="register-invite-code">
            <span>邀请码</span>
            <input
              id="register-invite-code"
              v-model.trim="formData.inviteCode"
              class="inp"
              name="inviteCode"
              type="text"
              placeholder="请输入邀请码"
              autocomplete="off"
            />
          </label>
          <AppButton type="submit" variant="primary" size="lg" block :disabled="wait">
            注册
          </AppButton>
        </form>

        <div class="hint">注册需邀请码 · 忘记密码请联系管理员</div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from "vue"
import { useRoute, useRouter } from "vue-router"
import Toast from "@/utils/toast"
import API from "@/utils/api"
import AppButton from "@/components/ui/AppButton.vue"
import AuthBrand from "@/components/auth/AuthBrand.vue"
import Validate, { MIN_PASSWORD_LENGTH } from "@/utils/validate"
import type { UserAuthRegisterRequest as FormData } from "@/utils/api"

/**
 * 注册页（v11 demo data-screen="login"，结构级）。
 *
 * 布局：壳外整页居中 .auth/.auth-box；卡内 登录/注册 分段 tab（切换 = 路由跳 /login，保留 ?redirect）。
 * 字段：demo 只画 4 个字段，但后端/现有注册链路（UserAuthRegisterRequest）要 6 个字段，
 *   按 Lead 拍板保留 用户名 / 密码 / 确认密码 / 姓名 / 邮箱 / 邀请码，只按 demo 样式排版，
 *   不为了对齐 demo 破坏注册链路（PR 描述已标注该取舍）。
 */
const route = useRoute()
const router = useRouter()

// 如果 wait 为 true，则禁用按钮
const wait = ref<boolean>(false)

const formData = ref<FormData>({
  email: "",
  groupId: 0,
  inviteCode: "",
  username: "",
  password: "",
  passwordConfirm: "",
  name: "",
})

// 处理注册
const handleRegister = async () => {
  if (wait.value) return

  // SEC-15：表单先校验原始密码长度（与后端 >=8 位一致），不通过不发请求。
  if (!Validate.checkPassword(formData.value.password)) {
    Toast.error(`密码长度至少为 ${MIN_PASSWORD_LENGTH} 位`)
    return
  }
  if (formData.value.password !== formData.value.passwordConfirm) {
    Toast.error("两次输入的密码不一致")
    return
  }

  wait.value = true
  try {
    const response = await API.user.auth.register(formData.value)
    Toast.stdResponse(response)
    if (!response.success) return

    setTimeout(() => {
      const redirect = typeof route.query.redirect === "string" ? route.query.redirect : ""
      void router.push(redirect ? { path: "/login", query: { redirect } } : "/login")
    }, 1000)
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
