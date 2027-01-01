<template>
  <AppModal :open="open" :title="title" :width="420" :close-on-backdrop="!busy" @close="cancel">
    <p class="msg" data-testid="confirm-message">{{ message }}</p>
    <template #footer>
      <AppButton size="sm" :disabled="busy" data-testid="confirm-cancel" @click="cancel"
        >取消</AppButton
      >
      <AppButton
        size="sm"
        :variant="danger ? 'danger' : 'primary'"
        :disabled="busy"
        data-testid="confirm-ok"
        @click="$emit('confirm')"
      >
        {{ busy ? "处理中…" : confirmText }}
      </AppButton>
    </template>
  </AppModal>
</template>

<script setup lang="ts">
/**
 * 通用二次确认弹窗（危险操作统一走这里，例如解绑 OJ、撤销授权）。
 * 比 window.confirm 可控：可用键盘关闭、可测、可走主题变量。
 */
import AppButton from "@/shared/ui/AppButton.vue"
import AppModal from "@/shared/ui/AppModal.vue"

withDefaults(
  defineProps<{
    open: boolean
    title: string
    message: string
    confirmText?: string
    danger?: boolean
    busy?: boolean
  }>(),
  { confirmText: "确认", danger: false, busy: false },
)

const emit = defineEmits<{ confirm: []; cancel: [] }>()

const cancel = (): void => emit("cancel")
</script>

<style scoped>
.msg {
  margin: 0;
  font-size: 13px;
  line-height: 1.6;
  color: var(--ink-2);
  white-space: pre-line;
}
</style>
