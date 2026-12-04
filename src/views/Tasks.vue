<template>
  <div class="stack">
    <div class="card">
      <EmptyState
        icon="search"
        title="任务系统建设中"
        description="教练布置题单、周目标打卡将在下一阶段上线，本轮仅占位。"
      >
        <div class="plan">
          <span>教练发组任务</span>
          <span>学生自建目标</span>
          <span>自动判定 + 教练补确认</span>
        </div>
      </EmptyState>
    </div>
  </div>
</template>

<script setup lang="ts">
import EmptyState from "@/components/states/EmptyState.vue"

// PR7：KeepAlive 白名单页需要显式组件名（纯静态占位页，无加载逻辑）。
defineOptions({ name: "Tasks" })
</script>
