<template>
  <div class="admin-shell">
    <nav class="admin-crumb" aria-label="后台面包屑">
      <div class="admin-crumb-path">
        <router-link v-if="!isHome" class="link" to="/dashboard">后台管理</router-link>
        <b v-else>后台管理</b>
        <template v-if="!isHome">
          <span class="admin-crumb-sep" aria-hidden="true">/</span>
          <b class="admin-crumb-current" :title="pageTitle">{{ pageTitle }}</b>
        </template>
      </div>
      <div class="admin-crumb-actions">
        <router-link v-if="!isHome" class="link admin-crumb-back" to="/dashboard">
          ← 后台首页
        </router-link>
      </div>
    </nav>
    <router-view />
  </div>
</template>

<script setup lang="ts">
/**
 * 后台壳（11 F-5 / 5.3）：面包屑 + sticky「← 后台首页」。
 * - 任意滚动位置都能点回后台首页（sticky top = 顶栏 64 + 公告条 --ann + z-index 15）；
 * - 直接粘贴 URL / 刷新进入时没有站内上一页，因此返回入口用确定性链接 /dashboard，不用 router.back()；
 * - 标题仍取自 route.meta.title（App 顶栏共用同一份 meta，App.vue 不改）。
 */
import { computed } from "vue"
import { useRoute } from "vue-router"

defineOptions({ name: "DashboardLayout" })

const route = useRoute()
const isHome = computed(() => route.name === "Dashboard" || route.path === "/dashboard")
const pageTitle = computed(() => String(route.meta.title || route.name || "后台管理"))
</script>

<style scoped>
/* 只写布局；颜色字号走主题变量与公共类。 */
.admin-shell {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
}

.admin-crumb {
  position: sticky;
  top: calc(64px + var(--ann, 0px));
  z-index: 15;
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: nowrap;
  min-height: 40px;
  padding: 8px 0;
  background: var(--bg);
  border-bottom: 1px solid var(--line-soft);
  font-size: 13px;
}

.admin-crumb-path {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.admin-crumb-path b {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: var(--fw-medium);
  color: var(--ink);
}

.admin-crumb-sep {
  flex: none;
  color: var(--ink-3);
}

.admin-crumb-current {
  font-weight: var(--fw-medium);
}

.admin-crumb-actions {
  margin-left: auto;
  flex: none;
  display: flex;
  align-items: center;
  gap: 8px;
}

.admin-crumb-back {
  white-space: nowrap;
}

@media (max-width: 640px) {
  .admin-crumb {
    font-size: 12px;
    gap: 8px;
  }
}
</style>
