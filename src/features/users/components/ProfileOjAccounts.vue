<template>
  <section class="card" data-testid="user-oj-card">
    <div class="card-h">
      <div class="card-t">OJ 账号</div>
      <div v-if="links.length" class="card-s">点击打开对应平台主页</div>
    </div>
    <div class="card-b">
      <ul v-if="links.length" class="oj-account-list">
        <li v-for="link in links" :key="link.platform">
          <a
            class="oj-account-link"
            :href="link.href"
            target="_blank"
            rel="noopener noreferrer"
            :title="titleOf(link)"
            :aria-label="ariaLabelOf(link)"
            :data-platform="link.platform"
          >
            <span class="pdot" :data-platform="link.platform" aria-hidden="true"></span>
            <span class="oj-account-platform">{{ link.label }}</span>
            <span class="oj-account-handle">@{{ link.username }}</span>
            <span class="oj-account-arrow" aria-hidden="true">↗</span>
          </a>
        </li>
      </ul>
      <EmptyState v-else title="暂无公开的 OJ 账号" compact>
        <RouterLink v-if="canManageOj" class="link" to="/me/oj">管理 OJ 账号 →</RouterLink>
      </EmptyState>
      <div v-if="links.length && canManageOj" class="oj-account-manage">
        <RouterLink class="link" to="/me/oj">管理 OJ 账号 →</RouterLink>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
/**
 * 用户主页的 OJ 账号卡：只渲染能由 platform + username 确定性生成的链接，
 * 空账号也保留卡与空态，不把「没有公开账号」解释成未绑定。
 */
import { computed } from "vue"
import { RouterLink } from "vue-router"
import EmptyState from "@/shared/ui/states/EmptyState.vue"
import type { UserOJAccount } from "../api"
import { buildOjProfileLinks, type OjProfileLink } from "../ojLinks"

const props = withDefaults(
  defineProps<{
    accounts: readonly UserOJAccount[]
    displayName: string
    canManageOj?: boolean
  }>(),
  { canManageOj: false },
)

const links = computed(() => buildOjProfileLinks(props.accounts))
const ariaLabelOf = (link: OjProfileLink): string =>
  `在 ${link.label} 打开 ${props.displayName || "该用户"} 的主页（新窗口）`
const titleOf = (link: OjProfileLink): string => `${link.label} · @${link.username}（新窗口）`
</script>

<style scoped>
.oj-account-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin: 0;
  padding: 0;
  list-style: none;
  min-width: 0;
}
.oj-account-link {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  min-height: 44px;
  padding: 0 8px;
  border-radius: 8px;
  color: var(--ink);
  text-decoration: none;
}
.oj-account-link:hover {
  background: var(--card-2);
}
.oj-account-link:focus-visible {
  outline: none;
  box-shadow: var(--focus-ring);
}
.oj-account-platform {
  flex: none;
  font-size: var(--fs-sm);
  line-height: var(--lh-sm);
  font-weight: var(--fw-medium);
}
.oj-account-handle {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--ink-2);
  font-family: var(--mono);
  font-size: var(--fs-xs);
  line-height: var(--lh-xs);
}
.oj-account-arrow {
  flex: none;
  color: var(--ink-3);
  font-size: var(--fs-xs);
}
.oj-account-manage {
  margin-top: 12px;
}
</style>
