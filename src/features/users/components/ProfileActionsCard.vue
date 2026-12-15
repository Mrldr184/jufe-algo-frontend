<template>
  <section class="card">
    <div class="card-h">
      <div class="card-t">退出登录</div>
      <div class="card-s">退出后需要重新登录；公共设备上请务必退出</div>
    </div>
    <div class="card-b">
      <AppButton variant="ghost" class="text-danger" @click="$emit('logout')">退出登录</AppButton>
    </div>
  </section>
</template>

<script setup lang="ts">
/** 退出登录卡（W2-17）；实际登出动作由页面调用 auth.logout 完成 */
import AppButton from "@/shared/ui/AppButton.vue"

defineEmits<{ logout: [] }>()
</script>

<style scoped>
.card-b {
  display: flex;
  justify-content: flex-end;
}
</style>
