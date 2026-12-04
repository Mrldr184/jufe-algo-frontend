<template>
  <div class="auth-brand">
    <span class="brand-mark" aria-hidden="true">J</span>
    <span class="brand-txt">JUXFE Algo</span>
  </div>
</template>

<script setup lang="ts">
/**
 * 登录 / 注册页品牌头。
 *
 * 壳的 App.vue 里有同款 .brand-mark/.brand-txt，但那是 scoped 的页面拿不到，
 * 这里按同一套主题 token 复刻，供 /login 与 /register 复用。
 * 颜色 / 圆角 / 字体全部走主题变量，页面不写死色值；PR7 清理时可再提成 design-system 公共类。
 */
</script>

<style scoped>
.auth-brand {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  margin-bottom: 16px;
}

.brand-mark {
  width: 30px;
  height: 30px;
  border-radius: 9px;
  background: var(--primary);
  color: var(--primary-ink);
  display: grid;
  place-items: center;
  font-weight: 800;
  font-size: 14px;
  flex: none;
}

.brand-txt {
  font-weight: 700;
  font-size: 15px;
  letter-spacing: 0.2px;
  line-height: 18px;
  white-space: nowrap;
}
</style>
