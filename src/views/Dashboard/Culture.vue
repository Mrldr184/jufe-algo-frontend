<template>
  <div class="stack">
    <div class="strip admin-toolbar">
      <div class="admin-title">
        <b>文化审核</b>
        <span class="muted">学生投稿待审队列 · 通过 / 驳回（驳回必填理由）</span>
      </div>
      <div class="admin-actions">
        <router-link class="link" to="/culture/review">打开完整审核页 →</router-link>
        <router-link class="link" to="/dashboard">← 后台首页</router-link>
      </div>
    </div>
    <CultureReviewQueue />
  </div>
</template>

<script setup lang="ts">
/** 后台文化审核页（spec §11.2；复用 F4 CultureReviewQueue，与 /culture/review 同一套逻辑）。 */
import CultureReviewQueue from "@/components/culture/CultureReviewQueue.vue"

defineOptions({ name: "DashboardCulture" })
</script>

<style scoped>
.culture-toolbar,
.admin-toolbar {
  gap: 8px 16px;
  align-items: center;
}

.admin-title {
  display: flex;
  align-items: baseline;
  gap: 8px;
  flex-wrap: wrap;
}

.admin-title b {
  font-size: 15px;
  font-weight: var(--fw-bold);
  color: var(--ink);
}

.admin-actions {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}

@media (max-width: 640px) {
  .admin-actions {
    margin-left: 0;
  }
}
</style>
