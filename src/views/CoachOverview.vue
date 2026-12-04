<template>
  <div class="stack">
    <div class="card">
      <EmptyState
        title="全组状态施工中"
        description="汇总条与成员表将接入 /api/core/statistic/ranking 的真实数据。"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import EmptyState from "@/components/states/EmptyState.vue"
</script>
