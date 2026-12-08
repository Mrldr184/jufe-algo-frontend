<template>
  <section class="auth-wrap">
    <div class="card">
      <div class="card-h">
        <div class="card-t">注册</div>
        <div class="card-s">学生认领名单账号 · 教师使用邀请码</div>
      </div>
      <div class="card-b">
        <div class="tabs" role="tablist" aria-label="注册方式">
          <AppButton
            :variant="mode === 'claim' ? 'primary' : 'default'"
            size="sm"
            role="tab"
            :aria-selected="mode === 'claim'"
            @click="selectMode('claim')"
            >学生认领</AppButton
          >
          <AppButton
            :variant="mode === 'teacher' ? 'primary' : 'default'"
            size="sm"
            role="tab"
            :aria-selected="mode === 'teacher'"
            @click="selectMode('teacher')"
            >教师邀请码</AppButton
          >
        </div>

        <ClaimForm v-if="mode === 'claim'" />
        <TeacherRegisterForm v-else />
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
/**
 * 注册页（W2-16）：学生认领 / 教师邀请码 两个 Tab。
 * 逻辑都在各自表单组件（features/auth）里，页面只做编排。
 *
 * Tab 以 ?tab= 为单一真相源（W6-01）：`?tab=teacher` 深链直接打开教师表单，
 * 其余（含无参）回落学生认领；切换时用 replace 同步 URL，避免历史堆叠。
 */
import { ref, watch } from "vue"
import { useRoute, useRouter } from "vue-router"
import { ClaimForm, TeacherRegisterForm } from "@/features/auth"
import AppButton from "@/shared/ui/AppButton.vue"

type RegisterTab = "claim" | "teacher"

const route = useRoute()
const router = useRouter()

const tabFromQuery = (tab: unknown): RegisterTab => (tab === "teacher" ? "teacher" : "claim")
const mode = ref<RegisterTab>(tabFromQuery(route.query.tab))

// 同一路由仅 query 变化时组件不会重建（如点击认领页里的深链），必须跟随 query 同步。
watch(
  () => route.query.tab,
  (tab) => {
    mode.value = tabFromQuery(tab)
  },
)

const selectMode = (next: RegisterTab): void => {
  if (mode.value === next) return
  mode.value = next
  void router.replace({ query: { ...route.query, tab: next } })
}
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
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.tabs {
  display: flex;
  gap: 8px;
}
</style>
