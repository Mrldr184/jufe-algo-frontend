<template>
  <div class="stack">
    <div class="cd-top">
      <router-link class="link" to="/culture">← 文化</router-link>
    </div>
    <CultureReviewQueue />
  </div>
</template>

<script setup lang="ts">
/**
 * 文化审核页（spec §9.2 / §11.2；teacherGuard）：教师/助教/管理员待审队列。
 * 列表与审核交互抽到 CultureReviewQueue 组件，F6 后台 /dashboard/culture 复用同一套逻辑。
 */
import CultureReviewQueue from "@/components/culture/CultureReviewQueue.vue"

defineOptions({ name: "CultureReview" })
</script>
