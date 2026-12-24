<template>
  <RouterLink
    v-if="linked"
    class="user-link"
    :class="[`user-link-${mode}`, `user-link-${size}`]"
    :to="to"
    :aria-label="linkLabel"
  >
    <UserAvatar :name="name" :username="username" :src="avatarUrl" :size="size" />
    <span v-if="mode === 'avatar-name'" class="user-link-name">
      <LongText :text="displayName || '—'" />
    </span>
  </RouterLink>
  <span v-else class="user-link" :class="[`user-link-${mode}`, `user-link-${size}`]">
    <UserAvatar :name="name" :username="username" :src="avatarUrl" :size="size" />
    <span v-if="mode === 'avatar-name'" class="user-link-name">
      <LongText :text="displayName || '—'" />
    </span>
  </span>
</template>

<script setup lang="ts">
/**
 * 人员入口：有 user id 才生成站内主页链接，缺 id 时保留同样的头像/姓名展示。
 * 只能放在普通内容区，不可嵌进其它链接或按钮。
 */
import { computed } from "vue"
import { RouterLink } from "vue-router"
import LongText from "@/shared/ui/states/LongText.vue"
import UserAvatar from "@/shared/ui/UserAvatar.vue"

const props = withDefaults(
  defineProps<{
    userId?: string | null
    name?: string
    username?: string
    avatarUrl?: string
    mode?: "avatar" | "avatar-name"
    size?: "sm" | "md" | "lg"
  }>(),
  { userId: "", name: "", username: "", avatarUrl: "", mode: "avatar-name", size: "md" },
)

const cleanId = computed(() => (typeof props.userId === "string" ? props.userId.trim() : ""))
const linked = computed(() => cleanId.value.length > 0)
const to = computed(() => "/users/" + encodeURIComponent(cleanId.value))
const displayName = computed(() => props.name?.trim() || props.username?.trim() || "")
const linkLabel = computed(() => `查看 ${displayName.value || "该用户"} 的主页`)
</script>

<style scoped>
.user-link {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  max-width: 100%;
  color: inherit;
  text-decoration: none;
  vertical-align: middle;
}
.user-link-avatar {
  border-radius: 50%;
  flex: none;
}
.user-link-avatar-name {
  border-radius: 8px;
}
.user-link-name {
  min-width: 0;
}
a.user-link:hover .user-link-name {
  color: var(--accent);
}
a.user-link:focus-visible {
  outline: none;
  box-shadow: var(--focus-ring);
}
</style>
