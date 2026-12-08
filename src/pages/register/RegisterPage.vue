<template>
  <section class="auth-wrap">
    <div class="card">
      <div class="card-h">
        <div class="card-t">注册 / 认领</div>
        <div class="card-s">学生认领账号 · 教师邀请码注册（W2 接入具体表单）</div>
      </div>
      <div class="card-b">
        <EmptyState
          title="注册流程待 W2 接入"
          description="W1 只提供路由与页面骨架；W2-04/W2-13 落地认领与教师注册。"
          icon="inbox"
        >
          <RouterLink to="/login"><AppButton size="sm">返回登录</AppButton></RouterLink>
        </EmptyState>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { RouterLink } from "vue-router"
import AppButton from "@/shared/ui/AppButton.vue"
import EmptyState from "@/shared/ui/states/EmptyState.vue"
</script>

<style scoped>
.auth-wrap {
  max-width: 520px;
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
}
</style>
