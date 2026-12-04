<template>
  <AppModal
    :open="open"
    title="重置密码"
    :subtitle="user ? user.name || user.username || '用户 #' + user.userId : ''"
    @close="close"
  >
    <div class="reset-body">
      <template v-if="!tempPassword">
        <p class="dlg-hint">
          将生成一次性临时密码并强制该用户重新登录；旧密码立即失效。临时密码只在本次弹窗显示，
          关闭后不再可见。
        </p>
        <p v-if="error" class="dlg-error">{{ error }}</p>
      </template>
      <template v-else>
        <p class="dlg-hint">密码已重置，请把临时密码线下告知用户（关闭后不再显示）：</p>
        <div class="temp-row">
          <code class="temp-password">{{ tempPassword }}</code>
          <AppButton size="sm" variant="primary" @click="copyTempPassword">复制</AppButton>
        </div>
        <p class="note">用户使用临时密码登录后，建议尽快在「我的资料 → 安全」里改密。</p>
      </template>
    </div>
    <template #footer>
      <AppButton v-if="!tempPassword" size="sm" :disabled="resetting" @click="close"
        >取消</AppButton
      >
      <AppButton
        v-if="!tempPassword"
        size="sm"
        variant="danger"
        :disabled="resetting"
        @click="submit"
      >
        {{ resetting ? "重置中…" : "确认重置" }}
      </AppButton>
      <AppButton v-else size="sm" variant="primary" @click="close">完成</AppButton>
    </template>
  </AppModal>
</template>

<script setup lang="ts">
/**
 * 后台重置密码弹窗（用户管理 / 教师账号共用）：确认 → 展示一次性临时密码 → 复制。
 * 关闭即销毁临时密码（不再可通过任何接口取回）。
 */
import { ref, watch } from "vue"
import API from "@/utils/api"
import Toast from "@/utils/toast"
import AppButton from "@/components/ui/AppButton.vue"
import AppModal from "@/components/ui/AppModal.vue"

interface ResetUser {
  userId: number
  name?: string
  username?: string
}

const props = defineProps<{
  open: boolean
  user: ResetUser | null
}>()

const emit = defineEmits<{ close: [] }>()

const resetting = ref(false)
const error = ref("")
const tempPassword = ref("")

watch(
  () => props.open,
  (open) => {
    if (open) {
      error.value = ""
      tempPassword.value = ""
      resetting.value = false
    }
  },
)

const close = () => {
  if (resetting.value) return
  tempPassword.value = ""
  emit("close")
}

const submit = async () => {
  if (!props.user || resetting.value) return
  resetting.value = true
  error.value = ""
  try {
    const response = await API.admin.user.resetPassword(props.user.userId)
    if (!response.success) {
      error.value = response.message || "重置密码失败"
      return
    }
    tempPassword.value = response.data.tempPassword
    Toast.success("密码已重置")
  } finally {
    resetting.value = false
  }
}

const copyTempPassword = async () => {
  if (!tempPassword.value) return
  try {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(tempPassword.value)
    } else if (typeof document !== "undefined") {
      const textarea = document.createElement("textarea")
      textarea.value = tempPassword.value
      textarea.style.position = "fixed"
      textarea.style.opacity = "0"
      document.body.appendChild(textarea)
      textarea.select()
      document.execCommand("copy")
      document.body.removeChild(textarea)
    } else {
      throw new Error("no clipboard")
    }
    Toast.success("临时密码已复制")
  } catch {
    Toast.error("复制失败，请手动选中复制")
  }
}
</script>

<style scoped>
/* 只写布局；颜色字号走公共类。 */
.reset-body {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.dlg-hint {
  margin: 0;
  line-height: 1.7;
}

.temp-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.temp-password {
  flex: 1 1 200px;
  min-width: 0;
  padding: 10px 12px;
  border-radius: var(--r-ctl);
  border: 1px dashed var(--line);
  background: var(--card-2);
  color: var(--ink);
  font-family: var(--mono);
  font-size: 14px;
  overflow-wrap: anywhere;
}

.dlg-error {
  margin: 0;
  color: var(--bad);
  font-size: 12px;
}
</style>
