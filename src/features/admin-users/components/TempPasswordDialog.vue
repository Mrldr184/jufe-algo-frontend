<template>
  <AppModal
    :open="open"
    title="临时密码（只显示一次）"
    subtitle="关闭后无法再查看；请立即复制并通过安全渠道转告本人"
    :close-on-backdrop="false"
    @close="close"
  >
    <div class="body">
      <p class="warn" data-testid="temp-password-warning">
        该密码仅本次展示。用户首次登录后必须立即修改。
      </p>
      <div class="pwd-row">
        <code class="pwd" data-testid="temp-password">{{ password }}</code>
      </div>
      <p v-if="copyHint" class="hint" data-testid="copy-hint" :data-copy-status="copyStatus">
        {{ copyHint }}
      </p>
    </div>
    <template #footer>
      <AppButton size="sm" data-testid="copy-password" @click="copy">复制密码</AppButton>
      <AppButton size="sm" variant="primary" data-testid="temp-password-close" @click="close"
        >我已保存</AppButton
      >
    </template>
  </AppModal>
</template>

<script setup lang="ts">
/**
 * 一次性临时密码弹窗。
 *
 * 密码只在 props 里存活：关闭时 emit close，父组件立即把密码置空（不写 store/URL/日志）。
 * 点遮罩不关闭，避免误触丢失。
 */
import { ref } from "vue"
import AppButton from "@/shared/ui/AppButton.vue"
import AppModal from "@/shared/ui/AppModal.vue"

const props = defineProps<{ open: boolean; password: string }>()
const emit = defineEmits<{ close: [] }>()

const copyHint = ref("")
const copyStatus = ref<"" | "ok" | "failed">("")

const close = (): void => {
  copyHint.value = ""
  copyStatus.value = ""
  emit("close")
}

const copy = async (): Promise<void> => {
  if (!props.password) return
  try {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(props.password)
      copyHint.value = "已复制到剪贴板"
      copyStatus.value = "ok"
      return
    }
  } catch {
    // 忽略：降级到下面的提示
  }
  copyHint.value = "复制失败，请手动选中密码复制"
  copyStatus.value = "failed"
}
</script>

<style scoped>
.body {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.warn {
  margin: 0;
  color: var(--warn);
  font-size: 12px;
}
.pwd-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  border: 1px dashed var(--line);
  border-radius: var(--r-ctl);
  background: var(--card-2);
}
.pwd {
  font-family: var(--mono);
  font-size: 13px;
  color: var(--ink);
  word-break: break-all;
}
.hint {
  margin: 0;
  font-size: 12px;
  color: var(--ink-3);
}
</style>
