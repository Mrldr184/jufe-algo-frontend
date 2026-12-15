<template>
  <section class="page">
    <BulletinListPage />
  </section>
</template>

<script setup lang="ts">
/**
 * 公告管理（后台 A10）：复用 P28 的公告列表页（列表行已内置 staff 的新建/编辑/删除）。
 * 契约没有「后台专属」公告接口，A10 的差异只在入口位置与权限守卫。
 */
import BulletinListPage from "@/pages/content/bulletins/BulletinListPage.vue"
</script>

<style scoped></style>
