<template>
  <div class="stack">
    <div class="strip admin-hero">
      <div class="admin-hero-main">
        <b>后台管理</b>
        <span class="muted">管理员后台 · 二期教学组织与任务系统</span>
      </div>
      <div class="admin-hero-side">
        <span class="muted">待办</span>
        <span class="badge" :class="todoTotal > 0 ? 'wa' : 'other'">{{
          loadingTodo ? "…" : todoTotal
        }}</span>
        <span v-if="culturePending > 0" class="muted num">文化待审 {{ culturePending }}</span>
        <span v-if="rosterFailed > 0" class="muted num">失败导入 {{ rosterFailed }}</span>
      </div>
    </div>

    <div class="admin-grid">
      <router-link v-for="card in cards" :key="card.to" :to="card.to" class="card admin-card">
        <span class="admin-icon">
          <font-awesome-icon :icon="card.icon" aria-hidden="true" />
        </span>
        <span class="admin-card-main">
          <span class="admin-card-title">
            {{ card.title }}
            <span v-if="card.badge > 0" class="badge wa admin-card-badge">{{ card.badge }}</span>
          </span>
          <span class="admin-card-desc">{{ card.description }}</span>
        </span>
        <span class="link admin-card-go">进入 →</span>
      </router-link>
    </div>

    <section class="card">
      <div class="card-h">
        <div class="card-t">其它后台工具</div>
        <div class="card-s">沿用旧版后台页（v11 壳内仍可访问）</div>
      </div>
      <div class="card-b">
        <div class="admin-legacy">
          <router-link class="link" to="/dashboard/statistics">数据统计（旧版）</router-link>
          <router-link class="link" to="/dashboard/system">运维与系统设置（旧版）</router-link>
          <router-link class="link" to="/dashboard/bulletin">公告管理（旧版）</router-link>
        </div>
        <p class="note">
          二期后台已把名单、班级、用户、团队、文化、任务、教师账号拆成 7 个 v11
          页面；旧版页保留用于过渡， F6 收尾后可整体下线。
        </p>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
/**
 * 后台首页（spec §11.2 / F6 / 11 §5.2）：7 张卡片入口 + 待办数 = 文化待审数 + 失败导入批次数（B6 口径）。
 * 旧版数据统计 / 系统设置 / 公告管理页保留为次级入口，便于过渡。
 * 壳（面包屑 + sticky 返回入口）在 Dashboard/Layout.vue；本文件由旧 Dashboard.vue 迁移。
 */
import { computed, onBeforeUnmount, onMounted, ref } from "vue"
import API from "@/utils/api"
import { onAdminTodoUpdated } from "@/utils/admin"
import { onCultureUpdated } from "@/utils/culture"

defineOptions({ name: "Dashboard" })

const loadingTodo = ref(true)
const culturePending = ref(0)
const rosterFailed = ref(0)
const todoTotal = computed(() => culturePending.value + rosterFailed.value)

const cards = computed(() => [
  {
    to: "/dashboard/roster",
    title: "名单导入",
    icon: "fa-solid fa-file-import",
    description: "上传教务/选班名单，预览差异后确认导入",
    badge: rosterFailed.value,
  },
  {
    to: "/dashboard/classes",
    title: "班级管理",
    icon: "fa-solid fa-school",
    description: "行政班 / 选班班、当前学期、建班改名合并删除",
    badge: 0,
  },
  {
    to: "/dashboard/users",
    title: "用户管理",
    icon: "fa-solid fa-users",
    description: "学号 / 班级 / 角色 / 状态 / 测试号 / 重置密码",
    badge: 0,
  },
  {
    to: "/dashboard/teams",
    title: "团队管理",
    icon: "fa-solid fa-people-group",
    description: "全站团队、强制解散与移出成员",
    badge: 0,
  },
  {
    to: "/dashboard/culture",
    title: "文化审核",
    icon: "fa-solid fa-book-open",
    description: "学生投稿审核：通过 / 驳回（必填理由）",
    badge: culturePending.value,
  },
  {
    to: "/dashboard/tasks",
    title: "任务管理",
    icon: "fa-solid fa-clipboard-list",
    description: "全站任务 / 归档 / 状态筛选",
    badge: 0,
  },
  {
    to: "/dashboard/teachers",
    title: "教师账号",
    icon: "fa-solid fa-chalkboard-user",
    description: "教师列表、禁用、重置密码",
    badge: 0,
  },
])

const loadTodo = async () => {
  loadingTodo.value = true
  try {
    const [cultureResponse, rosterResponse] = await Promise.all([
      API.core.culture.badge(),
      API.admin.roster.batches({ status: "failed", page: 1, pageSize: 1 }),
    ])
    if (cultureResponse.success) culturePending.value = Number(cultureResponse.data.count) || 0
    if (rosterResponse.success) rosterFailed.value = Number(rosterResponse.data.total) || 0
  } finally {
    loadingTodo.value = false
  }
}

let stopCultureListener: (() => void) | null = null
let stopAdminTodoListener: (() => void) | null = null

onMounted(() => {
  void loadTodo()
  stopCultureListener = onCultureUpdated(() => {
    void loadTodo()
  })
  stopAdminTodoListener = onAdminTodoUpdated(() => {
    void loadTodo()
  })
})

onBeforeUnmount(() => {
  stopCultureListener?.()
  stopCultureListener = null
  stopAdminTodoListener?.()
  stopAdminTodoListener = null
})
</script>

<style scoped>
/* 只写后台首页布局；颜色字号走公共类与主题变量。 */
.admin-hero {
  gap: 8px 16px;
  align-items: center;
}

.admin-hero-main {
  display: flex;
  align-items: baseline;
  gap: 8px;
  flex-wrap: wrap;
}

.admin-hero-main b {
  font-size: 15px;
  font-weight: var(--fw-bold);
  color: var(--ink);
}

.admin-hero-side {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.admin-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 16px;
}

.admin-card {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 16px;
  color: inherit;
  text-decoration: none;
  transition:
    border-color 0.16s ease,
    background-color 0.16s ease;
}

.admin-card:hover {
  border-color: var(--accent);
  background: var(--card-2);
}

.admin-icon {
  width: 40px;
  height: 40px;
  border-radius: 10px;
  background: var(--accent-soft);
  color: var(--accent);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  font-size: 18px;
}

.admin-card-main {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  flex: 1;
}

.admin-card-title {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 14px;
  font-weight: var(--fw-medium);
  color: var(--ink);
}

.admin-card-badge {
  flex: none;
}

.admin-card-desc {
  font-size: 12px;
  line-height: 1.6;
  color: var(--ink-3);
  overflow: hidden;
  text-overflow: ellipsis;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  line-clamp: 2;
}

.admin-card-go {
  flex: none;
  align-self: center;
}

.admin-legacy {
  display: flex;
  align-items: center;
  gap: 16px;
  flex-wrap: wrap;
  padding: 4px 0;
}

@media (max-width: 1200px) {
  .admin-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 640px) {
  .admin-grid {
    grid-template-columns: minmax(0, 1fr);
    gap: 12px;
  }

  .admin-hero-side {
    margin-left: 0;
  }

  .admin-card {
    padding: 12px;
  }
}
</style>
