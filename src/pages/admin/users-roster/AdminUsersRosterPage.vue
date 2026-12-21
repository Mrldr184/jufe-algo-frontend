<template>
  <section class="page">
    <NoPermission v-if="forbidden" description="当前账号不是管理员，无法进入用户与名单。" />

    <template v-else>
      <PageHeader :crumbs="crumbs" />

      <UsersRosterTabs :tab="tab" @switch-tab="switchTab" />

      <UsersRosterUsersPanel v-if="tab === 'users'" :ctx="users" />

      <UsersRosterImportPanel
        v-else-if="tab === 'import'"
        :ctx="imports"
        @create="openCreateFromImport"
      />

      <UsersRosterStudentsPanel v-else :ctx="students" />
    </template>
  </section>
</template>

<script setup lang="ts">
/**
 * 后台「用户与名单」（t10）：用户管理、导入名单、学生名单三个页签在同一路由页。
 *
 * - 仅进入对应页签才发起该域请求（用户 / 导入日志 / 名单学生+班级），单飞去重，刷新按钮走各卡片自己的刷新。
 * - 旧 /dashboard/users、/dashboard/roster（含 ?tab=students、?status=FAILED）、/dashboard/roster/:batchId
 *   与 /admin/* 兼容 redirect 由路由层转到本页的对应页签；本页 query 只读初始 tab/status 并响应外部 tab 变化。
 * - users/import/students 任一接口 403 统一整页无权限五态（不把隐藏当权限）；
 * - 重置密码一次性展示；删除用户、名单修改/删除/清空的二次确认流程沿用原页面与 feature 组件。
 */
import { computed, onMounted, ref, watch } from "vue"
import { useRoute, useRouter } from "vue-router"
import type { RosterQuery } from "@/features/admin-roster"
import PageHeader from "@/shared/ui/PageHeader.vue"
import NoPermission from "@/shared/ui/states/NoPermission.vue"
import UsersRosterImportPanel from "./components/UsersRosterImportPanel.vue"
import UsersRosterStudentsPanel from "./components/UsersRosterStudentsPanel.vue"
import UsersRosterTabs from "./components/UsersRosterTabs.vue"
import UsersRosterUsersPanel from "./components/UsersRosterUsersPanel.vue"
import { useUsersRosterImports } from "./useUsersRosterImports"
import { useUsersRosterStudents } from "./useUsersRosterStudents"
import { useUsersRosterUsers } from "./useUsersRosterUsers"
import type { UsersRosterTab } from "./usersRosterTypes"

const route = useRoute()
const router = useRouter()

const firstQueryValue = (value: unknown): string => {
  const raw = Array.isArray(value) ? value[0] : value
  return typeof raw === "string" ? raw : ""
}

/** ?status= 只认 FAILED/SUCCEEDED，其它值忽略 */
const statusFromQuery = (value: unknown): RosterQuery["status"] => {
  const raw = firstQueryValue(value)
  return raw === "FAILED" || raw === "SUCCEEDED" ? raw : undefined
}

const tabFromQuery = (value: unknown): UsersRosterTab => {
  const raw = firstQueryValue(value)
  return raw === "import" || raw === "students" ? raw : "users"
}

const initialStatus = statusFromQuery(route.query?.status)
const tab = ref<UsersRosterTab>(tabFromQuery(route.query?.tab))

const crumbs = [{ label: "后台", to: "/dashboard" }, { label: "用户与名单" }]

const users = useUsersRosterUsers()
const imports = useUsersRosterImports(initialStatus)
const students = useUsersRosterStudents()

const forbidden = computed(() => users.forbidden || imports.forbidden || students.forbidden)

const ensureTab = (next: UsersRosterTab): void => {
  if (next === "users") void users.ensure()
  else if (next === "import") void imports.ensure()
  else void students.ensure()
}

const switchTab = (next: UsersRosterTab): void => {
  if (tab.value === next) return
  tab.value = next
  void router.replace({ query: { ...route.query, tab: next } })
  ensureTab(next)
}

// 外部改 query（深链、前进后退、AdminHome 链接）：同步页签并按需加载
watch(
  () => route.query?.tab,
  (value) => {
    const next = tabFromQuery(value)
    if (next === tab.value) return
    tab.value = next
    ensureTab(next)
  },
)

/** 导入 tab 的 ghost 引导：切到学生名单再打开弹窗 */
const openCreateFromImport = async (): Promise<void> => {
  switchTab("students")
  await students.openCreate()
}

onMounted(() => {
  ensureTab(tab.value)
})
</script>
