<template>
  <section class="page">
    <CultureReviewPage admin-mode />
  </section>
</template>

<script setup lang="ts">
/**
 * 文化文章管理（后台 A08，/dashboard/culture）：复用审核台并打开 adminMode。
 *
 * 后台需要的不只是「待审核」队列：PENDING / REJECTED / PUBLISHED 都要能清掉，
 * 所以这里开 adminMode（状态 Tab + 任一状态可删），不在后台重写一套队列/审批逻辑。
 */
import CultureReviewPage from "@/pages/culture/CultureReviewPage.vue"
</script>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
</style>
