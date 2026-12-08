<template>
  <div class="auth-brand">
    <img class="auth-logo" src="/jufe-logo-banner.png" alt="JUFE Algo" />
  </div>
</template>

<script setup lang="ts">
/**
 * 登录 / 注册页品牌头。
 *
 * 官方横版校名 Logo 为白色透明底（public/jufe-logo.png）；这里按官方红底合成
 * public/jufe-logo-banner.png 使用（三套主题下白字红底都清晰）。壳的 App.vue
 * 侧栏用校徽（public/jufe-emblem.png）+ 文字。
 */
</script>

<style scoped>
.auth-brand {
  display: flex;
  align-items: center;
  justify-content: center;
  margin-bottom: 16px;
}

.auth-logo {
  width: 168px;
  height: auto;
  max-width: 100%;
  display: block;
  border-radius: 8px;
}
</style>
