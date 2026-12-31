<template>
  <AppModal :open="open" title="设置用户" :subtitle="user?.username ?? ''" @close="close">
    <div class="body">
      <ErrorState v-if="errorText" title="保存失败" :message="errorText" @retry="save" />

      <p class="who">
        {{ user?.name ?? "—" }} · 当前：{{ userRoleLabel(user?.role) }} /
        {{ statusText(user?.status) }}
      </p>

      <label class="fld">
        <span>角色</span>
        <select v-model="role" data-testid="role-select">
          <option value="STUDENT">学生</option>
          <option value="ASSISTANT">助教</option>
          <option value="TEACHER">教师</option>
          <option value="ADMIN">管理员</option>
        </select>
      </label>

      <label class="fld">
        <span>账号状态</span>
        <select v-model="status" data-testid="status-select">
          <option value="ACTIVE">正常</option>
          <option value="LEFT">离校</option>
          <option value="GRADUATED">毕业</option>
          <option value="DISABLED">已禁用</option>
        </select>
      </label>

      <p class="tips">学号不可修改；姓名由名单导入决定，不能在此修改。</p>
    </div>
    <template #footer>
      <AppButton size="sm" @click="close">取消</AppButton>
      <AppButton
        size="sm"
        variant="primary"
        :disabled="saving"
        data-testid="save-user"
        @click="save"
      >
        {{ saving ? "保存中…" : "保存" }}
      </AppButton>
    </template>
  </AppModal>
</template>

<script setup lang="ts">
/**
 * 用户设置弹窗：只改角色与状态。
 * 后端拒绝改自己 / 改其他管理员（403）与改学号（422），失败按 problem.detail 展示。
 */
import { ref, watch } from "vue"
import AppButton from "@/shared/ui/AppButton.vue"
import AppModal from "@/shared/ui/AppModal.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import { statusText } from "@/shared/utils/adminLabels"
import { userRoleLabel } from "@/shared/utils/role"
import { patchUser, type AdminUser, type UserRole, type UserStatus } from "../api"
import { problemMessage } from "@/shared/api/problem"

const props = defineProps<{ open: boolean; user: AdminUser | null }>()
const emit = defineEmits<{ close: []; saved: [user: AdminUser] }>()

const role = ref<UserRole>("STUDENT")
const status = ref<UserStatus>("ACTIVE")
const saving = ref(false)
const errorText = ref("")

watch(
  () => props.user,
  (user) => {
    if (!user) return
    role.value = user.role
    status.value = user.status
    errorText.value = ""
  },
  { immediate: true },
)

const close = (): void => emit("close")

const save = async (): Promise<void> => {
  if (!props.user || saving.value) return
  saving.value = true
  errorText.value = ""
  const result = await patchUser(props.user.id, { role: role.value, status: status.value })
  saving.value = false
  if (result.problem) {
    errorText.value = problemMessage(result.problem)
    return
  }
  if (result.data) emit("saved", result.data)
}
</script>

<style scoped>
.body {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.who {
  margin: 0;
  font-size: 13px;
  color: var(--ink-2);
}
.fld {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 12px;
  color: var(--ink-2);
}
select {
  height: 34px;
  padding: 0 10px;
  border: 1px solid var(--line);
  border-radius: var(--r-ctl);
  background: var(--card);
  color: var(--ink);
  font-family: var(--font);
  font-size: 13px;
}
.tips {
  margin: 0;
  font-size: 12px;
  color: var(--ink-3);
}
</style>
