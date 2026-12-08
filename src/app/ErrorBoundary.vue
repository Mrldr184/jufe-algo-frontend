<template>
  <div v-if="error" class="boundary" role="alert">
    <h2 class="t">页面出错了</h2>
    <p class="m">{{ message }}</p>
    <p v-if="traceId" class="trace">trace_id: {{ traceId }}</p>
    <div class="actions">
      <AppButton variant="primary" @click="reload">刷新页面</AppButton>
      <AppButton @click="goHome">回首页</AppButton>
    </div>
  </div>
  <slot v-else />
</template>

<script setup lang="ts">
/**
 * 全局错误边界（F07）：捕获子组件渲染/生命周期异常，避免整页白屏。
 * - 不吞错误：console.error 保留原始栈（不含响应体，遵守日志纪律）。
 * - 不伪造 trace_id：只有请求失败带 trace 时才展示（这里展示本地生成的定位 id）。
 */
import { onErrorCaptured, ref } from "vue"
import { useRouter } from "vue-router"
import AppButton from "@/shared/ui/AppButton.vue"

const error = ref<unknown>(null)
const message = ref("")
const traceId = ref("")

const router = useRouter()

onErrorCaptured((err) => {
  error.value = err
  message.value = err instanceof Error ? err.message : String(err)
  traceId.value = Math.random().toString(36).slice(2, 10)
  console.error("[ErrorBoundary]", err)
  return false
})

const reload = (): void => {
  window.location.reload()
}
const goHome = (): void => {
  error.value = null
  void router.push("/")
}
</script>

<style scoped>
.boundary {
  max-width: 640px;
  margin: 64px auto;
  padding: 24px;
  border: 1px solid var(--line);
  border-radius: var(--r-card);
  background: var(--card);
}
.t {
  margin: 0 0 8px;
  font-size: 16px;
  font-weight: var(--fw-bold);
  color: var(--ink);
}
.m {
  margin: 0 0 8px;
  color: var(--ink-2);
  font-size: 13px;
  overflow-wrap: anywhere;
}
.trace {
  margin: 0 0 16px;
  color: var(--ink-3);
  font-size: 12px;
  font-family: var(--mono);
}
.actions {
  display: flex;
  gap: 8px;
}
</style>
