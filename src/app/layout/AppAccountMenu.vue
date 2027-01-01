<template>
  <div class="sb-foot">
    <div class="sb-user" data-popover>
      <span class="avatar" aria-hidden="true">
        <img v-if="auth.user?.avatar_url" :src="auth.user.avatar_url" alt="" />
        <template v-else>{{ avatarInitial }}</template>
      </span>
      <span class="sb-user-name" :title="displayName">{{ displayName }}</span>
      <button
        class="sb-toggle acct-trigger"
        type="button"
        aria-label="账号菜单"
        aria-haspopup="menu"
        :aria-expanded="accountOpen"
        data-testid="account-trigger"
        @click="emit('toggleAccount')"
      >
        …
      </button>

      <div v-if="accountOpen" class="acct-menu" role="menu" data-testid="account-menu">
        <template v-if="auth.isLogin">
          <div class="acct-username" data-testid="account-username">@{{ auth.user?.username }}</div>
          <RouterLink
            class="acct-item"
            role="menuitem"
            to="/me/profile"
            data-testid="account-profile"
            @click="emit('closeAccount')"
            >我的资料</RouterLink
          >
          <button
            class="acct-item"
            type="button"
            role="menuitem"
            data-testid="account-theme"
            @click="emit('cycleTheme')"
          >
            切换主题<span class="acct-extra">{{ themeLabel }}</span>
          </button>
          <button
            class="acct-item"
            type="button"
            role="menuitem"
            data-testid="account-logout"
            @click="emit('logout')"
          >
            退出登录
          </button>
        </template>
        <template v-else>
          <RouterLink
            class="acct-item"
            role="menuitem"
            to="/login"
            data-testid="account-login"
            @click="emit('closeAccount')"
            >登录</RouterLink
          >
          <button
            class="acct-item"
            type="button"
            role="menuitem"
            data-testid="account-theme"
            @click="emit('cycleTheme')"
          >
            切换主题<span class="acct-extra">{{ themeLabel }}</span>
          </button>
        </template>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { RouterLink } from "vue-router"
import { useAuthStore } from "@/shared/stores/auth"

defineProps<{
  accountOpen: boolean
  themeLabel: string
  displayName: string
  avatarInitial: string
}>()
const emit = defineEmits<{ toggleAccount: []; closeAccount: []; cycleTheme: []; logout: [] }>()
const auth = useAuthStore()
</script>

<style scoped>
.sb-toggle {
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  flex: none;
  padding: 0;
  border: 0;
  border-radius: var(--r-ctl);
  background: transparent;
  color: var(--ink-3);
  font-size: 14px;
  line-height: 1;
  cursor: pointer;
}
.sb-toggle:hover {
  background: var(--card-2);
  color: var(--ink);
}
.sb-toggle:focus-visible {
  outline: none;
  box-shadow: var(--focus-ring);
}

/* ---------------- 底部账号区 ---------------- */
.sb-foot {
  flex: none;
  margin-top: auto;
  padding-top: 8px;
  border-top: 1px solid var(--line-soft);
}
.sb-user {
  position: relative;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 8px;
  border-radius: var(--r-ctl);
}
.sb-user .avatar {
  width: 32px;
  height: 32px;
}
.sb-user-name {
  flex: 1;
  min-width: 0;
  font-size: var(--fs-sm);
  line-height: var(--lh-sm);
  font-weight: var(--fw-medium);
  color: var(--ink);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.acct-trigger {
  margin-left: auto;
}
.acct-username {
  padding: 6px 10px 4px;
  font-size: var(--fs-xs);
  line-height: 18px;
  color: var(--ink-3);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.acct-menu {
  position: absolute;
  bottom: calc(100% + 8px);
  left: 0;
  right: 0;
  z-index: 30;
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 4px;
  border: 1px solid var(--line);
  border-radius: var(--r-ctl);
  background: var(--card);
  box-shadow: var(--shadow);
  transform-origin: bottom;
  animation: acct-pop 120ms var(--ds-ease);
}
.acct-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  width: 100%;
  min-height: 36px;
  padding: 0 8px;
  border: 0;
  border-radius: var(--r-ctl);
  background: transparent;
  color: var(--ink-2);
  font-family: var(--font);
  font-size: var(--fs-sm);
  line-height: var(--lh-sm);
  font-weight: var(--fw-body);
  text-align: left;
  text-decoration: none;
  cursor: pointer;
}
.acct-item:hover {
  background: var(--card-2);
  color: var(--ink);
}
.acct-item:focus-visible {
  outline: none;
  box-shadow: var(--focus-ring);
}
.acct-extra {
  flex: none;
  color: var(--ink-3);
  font-size: var(--fs-xs);
}
@keyframes acct-pop {
  from {
    opacity: 0;
    transform: translateY(4px);
  }
}
</style>
