<template>
  <section class="page">
    <h1 class="h1">JUFE Algo</h1>
    <p class="p">绿色重建中的 W1 前端基础骨架：登录、守卫、五态、三主题已就位。</p>
    <div class="grid">
      <article class="card">
        <div class="card-t">会话状态</div>
        <div class="card-b">
          <p v-if="auth.isLogin">已登录：{{ auth.user?.name }}（{{ auth.role }}）</p>
          <p v-else>未登录（守卫会把需要登录的页面重定向到 /login）</p>
          <AppButton size="sm" @click="refresh">重新探测会话</AppButton>
        </div>
      </article>
      <article class="card">
        <div class="card-t">骨架范围</div>
        <div class="card-b">
          <ul class="list">
            <li>F02 生成客户端 + problem 解析</li>
            <li>F03 auth store + 路由守卫 + /403</li>
            <li>F05 五态组件 / F06 表格分页弹窗</li>
            <li>F08 shared/utils 纯函数迁移</li>
          </ul>
        </div>
      </article>
    </div>
  </section>
</template>

<script setup lang="ts">
import { useAuthStore } from "@/shared/stores/auth"
import AppButton from "@/shared/ui/AppButton.vue"

const auth = useAuthStore()

const refresh = async (): Promise<void> => {
  await auth.ensureInitialized(true)
}
</script>

<style scoped>
.page {
  max-width: 980px;
}
.h1 {
  margin: 0 0 8px;
  font-size: 20px;
  font-weight: var(--fw-bold);
  color: var(--ink);
}
.p {
  margin: 0 0 16px;
  color: var(--ink-2);
  font-size: 13px;
}
.grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
  gap: 16px;
}
.card {
  border: 1px solid var(--line);
  border-radius: var(--r-card);
  background: var(--card);
}
.card-t {
  height: 40px;
  display: flex;
  align-items: center;
  padding: 0 16px;
  border-bottom: 1px solid var(--line);
  font-size: 13px;
  font-weight: var(--fw-medium);
  color: var(--ink);
}
.card-b {
  padding: 14px 16px;
  color: var(--ink-2);
  font-size: 13px;
}
.list {
  margin: 0;
  padding-left: 18px;
}
</style>
