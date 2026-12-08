<template>
  <section class="page">
    <NoPermission title="403 · 无权限" :description="description">
      <AppButton size="sm" @click="goHome">回首页</AppButton>
      <AppButton size="sm" variant="primary" @click="goLogin">换个账号登录</AppButton>
    </NoPermission>
  </section>
</template>

<script setup lang="ts">
import { computed } from "vue"
import { useRoute, useRouter } from "vue-router"
import AppButton from "@/shared/ui/AppButton.vue"
import NoPermission from "@/shared/ui/states/NoPermission.vue"

const route = useRoute()
const router = useRouter()
const description = computed(() => {
  const from = typeof route.query.from === "string" ? route.query.from : ""
  return from ? `当前角色不能访问 ${from}。` : "你当前的角色无权查看这个页面。"
})
const goHome = (): void => {
  void router.push("/")
}
const goLogin = (): void => {
  void router.push({ path: "/login", query: { redirect: "/" } })
}
</script>

<style scoped>
.page {
  max-width: 720px;
  margin: 40px auto;
}
</style>
