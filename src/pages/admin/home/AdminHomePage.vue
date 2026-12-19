<template>
  <section class="page">
    <PageHeader :crumbs="crumbs">
      <AppButton size="sm" :disabled="loading" data-testid="admin-home-refresh" @click="reload">
        刷新
      </AppButton>
    </PageHeader>

    <NoPermission v-if="forbidden" description="只有管理员可以进入后台首页。" />

    <template v-else>
      <div class="grid-even3">
        <section class="card kpi-card" data-testid="admin-home-pending">
          <div class="card-h">
            <div class="card-t">文化待审</div>
            <div class="card-s">待审核</div>
          </div>
          <div class="card-b">
            <ErrorState
              v-if="cultureError"
              title="待审数量加载失败"
              :message="cultureError"
              @retry="loadCulture"
            />
            <LoadingState v-else-if="cultureLoading" title="正在统计" subtitle="" :height="80" />
            <template v-else>
              <div class="stat-value stat-value-lg num" data-testid="admin-home-pending-count">
                {{ pendingText }}
              </div>
              <p class="meta-text">
                {{ pendingCount === 0 ? "没有待审投稿" : "篇待审核，点进去通过或驳回" }}
              </p>
              <AppButton
                size="sm"
                data-testid="admin-home-pending-link"
                @click="go('/dashboard/culture')"
              >
                去审核
              </AppButton>
            </template>
          </div>
        </section>

        <section class="card kpi-card" data-testid="admin-home-failed">
          <div class="card-h">
            <div class="card-t">失败导入</div>
            <div class="card-s">失败</div>
          </div>
          <div class="card-b">
            <ErrorState
              v-if="rosterError"
              title="失败导入数量加载失败"
              :message="rosterError"
              @retry="loadRoster"
            />
            <LoadingState v-else-if="rosterLoading" title="正在统计" subtitle="" :height="80" />
            <template v-else>
              <div class="stat-value stat-value-lg num" data-testid="admin-home-failed-count">
                {{ failedText }}
              </div>
              <p class="meta-text">
                {{ failedCount === 0 ? "没有失败的导入" : "次导入失败，需重新上传" }}
              </p>
              <AppButton size="sm" data-testid="admin-home-failed-link" @click="goRoster">
                去名单导入
              </AppButton>
            </template>
          </div>
        </section>

        <section class="card kpi-card" data-testid="admin-home-system">
          <div class="card-h">
            <div class="card-t">运维与系统</div>
            <div class="card-s">服务状态 · 操作日志 · 系统配置</div>
          </div>
          <div class="card-b">
            <p class="meta-text">查看服务状态、操作日志与系统配置（敏感值不回显）。</p>
            <AppButton
              size="sm"
              data-testid="admin-home-system-link"
              @click="go('/dashboard/system')"
            >
              打开运维页
            </AppButton>
          </div>
        </section>
      </div>

      <section class="card" data-testid="admin-home-shortcuts">
        <div class="card-h">
          <div class="card-t">快捷入口</div>
        </div>
        <div class="card-b shortcuts">
          <AppButton size="sm" data-testid="admin-home-report-week" @click="goReport('WEEK')">
            本周周报
          </AppButton>
          <AppButton size="sm" data-testid="admin-home-report-month" @click="goReport('MONTH')">
            本月月报
          </AppButton>
          <AppButton
            size="sm"
            data-testid="admin-home-users-roster-link"
            @click="go('/dashboard/users-roster')"
          >
            用户与名单
          </AppButton>
          <AppButton size="sm" @click="go('/dashboard/teachers')">教师账号</AppButton>
          <AppButton size="sm" @click="go('/dashboard/classes')">班级管理</AppButton>
          <AppButton size="sm" @click="go('/dashboard/teams')">团队管理</AppButton>
          <AppButton size="sm" @click="go('/dashboard/tasks')">作业/任务管理</AppButton>
          <AppButton size="sm" @click="go('/dashboard/bulletins')">公告管理</AppButton>
          <AppButton size="sm" @click="go('/dashboard/sync-jobs')">同步作业</AppButton>
        </div>
      </section>
    </template>
  </section>
</template>

<script setup lang="ts">
/**
 * 后台首页（A01）：文化待审数 + 失败导入数。
 *
 * 口径（《页面与路由》 A01）：GET /api/culture/articles?status=PENDING 与
 * GET /api/roster-imports?status=FAILED；契约没有 total 字段，因此用 limit=100 取回后计数，
 * 超过 99 显示 99+（侧栏徽标同口径）。两块各自五态，一个失败不拖垮另一块。
 */
import { computed, onMounted, ref } from "vue"
import { useRouter } from "vue-router"
import { fetchCultureArticles } from "@/features/culture"
import { listRosterImports } from "@/features/admin-roster"
import { problemMessage } from "@/shared/api/problem"
import AppButton from "@/shared/ui/AppButton.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import LoadingState from "@/shared/ui/states/LoadingState.vue"
import NoPermission from "@/shared/ui/states/NoPermission.vue"
import PageHeader from "@/shared/ui/PageHeader.vue"

const crumbs = [{ label: "后台首页" }]

const router = useRouter()

const cultureLoading = ref(true)
const cultureError = ref("")
const pendingCount = ref(0)
const rosterLoading = ref(true)
const rosterError = ref("")
const failedCount = ref(0)
const forbidden = ref(false)

const loading = computed(() => cultureLoading.value || rosterLoading.value)
const countText = (value: number): string => (value > 99 ? "99+" : String(value))
const pendingText = computed(() => countText(pendingCount.value))
const failedText = computed(() => countText(failedCount.value))

const markForbidden = (status: number | undefined): boolean => {
  if (status !== 403) return false
  forbidden.value = true
  return true
}

const loadCulture = async (): Promise<void> => {
  cultureLoading.value = true
  cultureError.value = ""
  const result = await fetchCultureArticles({ status: "PENDING", limit: 100 })
  cultureLoading.value = false
  if (result.problem) {
    pendingCount.value = 0
    if (markForbidden(result.problem.status)) return
    cultureError.value = problemMessage(result.problem)
    return
  }
  pendingCount.value = result.data?.items?.length ?? 0
}

const loadRoster = async (): Promise<void> => {
  rosterLoading.value = true
  rosterError.value = ""
  const result = await listRosterImports({ status: "FAILED", limit: 100 })
  rosterLoading.value = false
  if (result.problem) {
    failedCount.value = 0
    if (markForbidden(result.problem.status)) return
    rosterError.value = problemMessage(result.problem)
    return
  }
  failedCount.value = result.data?.items?.length ?? 0
}

const reload = (): void => {
  forbidden.value = false
  void Promise.all([loadCulture(), loadRoster()])
}

const go = (path: string): void => {
  void router.push(path)
}
const goRoster = (): void => {
  void router.push({
    path: "/dashboard/users-roster",
    query: { tab: "import", status: "FAILED" },
  })
}
const goReport = (period: "WEEK" | "MONTH"): void => {
  void router.push({ path: "/dashboard/reports", query: { period } })
}

onMounted(() => {
  reload()
})
</script>

<style scoped>
.kpi-card {
  height: 100%;
}
.kpi-card .card-b {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
  height: calc(100% - var(--card-h-min));
}
.kpi-card :deep(.app-button) {
  margin-top: auto;
}
.shortcuts {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
}
.shortcuts :deep(.app-button) {
  width: 100%;
  justify-content: flex-start;
}
@media (max-width: 1024px) {
  .shortcuts {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
@media (max-width: 640px) {
  .shortcuts {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
