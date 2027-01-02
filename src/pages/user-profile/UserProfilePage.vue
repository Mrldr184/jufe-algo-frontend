<template>
  <section class="page">
    <PageHeader :crumbs="crumbs">
      <AppButton
        size="sm"
        :disabled="userLoading"
        data-testid="user-profile-refresh"
        @click="reload"
      >
        刷新
      </AppButton>
      <AppButton v-if="isSelf" size="sm" @click="goMyProfile">我的资料</AppButton>
    </PageHeader>

    <NoPermission v-if="forbidden" description="你没有权限查看这个用户的主页。" />

    <ErrorState
      v-else-if="userError"
      title="用户资料加载失败"
      :message="userError"
      @retry="reload"
    />

    <LoadingState v-else-if="userLoading && !user" title="正在读取用户资料" />

    <template v-else-if="user">
      <UserProfileHeaderCard :user="user" :show-student-id="showStudentId" />

      <div class="grid-even2">
        <ProfileOjAccounts
          :accounts="user.oj_accounts ?? []"
          :display-name="identityName"
          :can-manage-oj="canManageOj"
        />

        <StatsSummaryCard
          :statistics="statistics"
          :loading="statisticsLoading"
          :error-text="statisticsError"
          @retry="loadStatistics"
        />
      </div>

      <StatsHeatmapCard
        :heatmap="heatmap"
        :mode="heatmapMode"
        :loading="heatmapLoading"
        :error-text="heatmapError"
        @retry="loadHeatmap(heatmapMode)"
        @mode="loadHeatmap"
      />

      <section class="card" data-testid="user-class-card">
        <div class="card-h">
          <div class="card-t">班级统计</div>
          <div class="card-s">班级不存在或已归档时，仍可查看历史统计</div>
        </div>
        <div class="card-b">
          <p v-if="!user.admin_class" class="muted" data-testid="user-class-empty">暂无信息</p>
          <ErrorState
            v-else-if="classError"
            title="班级统计加载失败"
            :message="classError"
            @retry="loadClass"
          />
          <LoadingState
            v-else-if="classLoading"
            title="正在读取班级统计"
            subtitle=""
            :height="90"
          />
          <dl v-else-if="classStats" class="kpis">
            <div class="kpi stat-tile">
              <dt class="stat-label">成员</dt>
              <dd class="stat-value stat-value-lg num">{{ classStats.member_count }}</dd>
            </div>
            <div class="kpi stat-tile">
              <dt class="stat-label">已解决题数</dt>
              <dd class="stat-value stat-value-lg num">{{ classStats.total_ac }}</dd>
            </div>
            <div class="kpi stat-tile">
              <dt class="stat-label">本周已解决</dt>
              <dd class="stat-value stat-value-lg num">{{ classStats.week_ac }}</dd>
            </div>
            <div class="kpi stat-tile">
              <dt class="stat-label">人均已解决</dt>
              <dd class="stat-value stat-value-lg num">{{ classAvgText }}</dd>
            </div>
            <div class="kpi stat-tile">
              <dt class="stat-label">本周活跃</dt>
              <dd class="stat-value stat-value-lg num">{{ classStats.active_members ?? "—" }}</dd>
            </div>
          </dl>
          <RouterLink
            v-if="user.admin_class"
            class="link more-link"
            :to="'/classes/' + user.admin_class.id"
          >
            查看班级成员榜与每日 AC →
          </RouterLink>
        </div>
      </section>

      <UserTeamCard :user-id="user.id" />
    </template>
  </section>
</template>

<script setup lang="ts">
/**
 * 个人主页（/users/:id）：身份头 + OJ 账号 + 统计 / 热力图 + 班级 / 团队（只读）。
 *
 * - 资料：GET /api/users/{id}（UserDetail；student_id 仅本人/staff 返回，无邮箱）；
 * - OJ 账号：只消费 UserDetail.oj_accounts，由 features/users 的固定模板生成外链；
 * - 统计/热力图：OJD 的 /statistics 与 /statistics/heatmap（同首页口径）；
 * - 班级：GET /api/classes/{id}/statistics（用 UserDetail 的 admin_class），只展示汇总；空值不请求；
 * - 团队：UserTeamCard（有队/无队/错误重试）。
 */
import { computed, onMounted, ref, watch } from "vue"
import { RouterLink, useRoute, useRouter } from "vue-router"
import { useAuthStore } from "@/shared/stores/auth"
import { useUserStats } from "@/features/stats"
import {
  fetchClassStatistics,
  StatsHeatmapCard,
  StatsSummaryCard,
  type ClassStatistics,
} from "@/features/stats"
import {
  fetchUser,
  ProfileOjAccounts,
  UserProfileHeaderCard,
  UserTeamCard,
  type UserDetail,
} from "@/features/users"
import { problemMessage } from "@/shared/api/problem"
import AppButton from "@/shared/ui/AppButton.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import LoadingState from "@/shared/ui/states/LoadingState.vue"
import NoPermission from "@/shared/ui/states/NoPermission.vue"
import PageHeader from "@/shared/ui/PageHeader.vue"

const crumbs = computed(() => [{ label: displayName.value }])

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()

const userId = computed(() => String(route.params.id ?? ""))
const user = ref<UserDetail | null>(null)
const userLoading = ref(true)
const userError = ref("")
const forbidden = ref(false)

const classStats = ref<ClassStatistics | null>(null)
const classLoading = ref(false)
const classError = ref("")

let userRequestSeq = 0
let classRequestSeq = 0

const {
  statistics,
  statisticsLoading,
  statisticsError,
  heatmap,
  heatmapLoading,
  heatmapError,
  heatmapMode,
  loadStatistics,
  loadHeatmap,
  resetUserStats,
} = useUserStats(() => user.value?.id ?? null)

const isSelf = computed(() => Boolean(user.value) && user.value?.id === auth.user?.id)
const identityName = computed(() => user.value?.name?.trim() || user.value?.username?.trim() || "")
const displayName = computed(() => identityName.value || "用户主页")
const showStudentId = computed(() => isSelf.value || auth.isStaff)
const canManageOj = computed(() => isSelf.value && user.value?.role !== "TEACHER")
const classAvgText = computed(() => (classStats.value ? classStats.value.avg_ac.toFixed(1) : "—"))

/** 丢弃依赖当前用户的在途响应与旧实体（换路由 / 资料失败时用）。 */
const clearDerived = (): void => {
  classRequestSeq += 1
  classStats.value = null
  classLoading.value = false
  classError.value = ""
  resetUserStats()
}

const clearProfile = (): void => {
  userRequestSeq += 1
  user.value = null
  userLoading.value = false
  userError.value = ""
  forbidden.value = false
  clearDerived()
}

const loadUser = async (): Promise<void> => {
  const seq = ++userRequestSeq
  const id = userId.value
  if (!id) {
    userLoading.value = false
    userError.value = "缺少用户标识"
    clearDerived()
    return
  }
  userLoading.value = true
  userError.value = ""
  forbidden.value = false
  const result = await fetchUser(id)
  if (seq !== userRequestSeq) return
  userLoading.value = false
  if (result.problem) {
    user.value = null
    clearDerived()
    if (result.problem.status === 403) {
      forbidden.value = true
      return
    }
    userError.value = problemMessage(result.problem)
    return
  }
  user.value = result.data
  await Promise.all([loadClass(), loadStatistics(), loadHeatmap(heatmapMode.value)])
}

const loadClass = async (): Promise<void> => {
  const seq = ++classRequestSeq
  const classId = user.value?.admin_class?.id
  if (!classId) {
    classLoading.value = false
    classError.value = ""
    classStats.value = null
    return
  }
  classLoading.value = true
  classError.value = ""
  const result = await fetchClassStatistics(classId)
  if (seq !== classRequestSeq) return
  classLoading.value = false
  if (result.problem) {
    classStats.value = null
    classError.value = problemMessage(result.problem)
    return
  }
  classStats.value = result.data
}

const reload = (): void => {
  void loadUser()
}

const goMyProfile = (): void => {
  void router.push("/me/profile")
}

watch(
  () => userId.value,
  () => {
    // 参数切换复用组件实例：先清掉上一个用户，晚到的旧响应由请求序号丢弃。
    clearProfile()
    void loadUser()
  },
)

onMounted(() => {
  reload()
})
</script>

<style scoped>
.kpis {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 12px;
  margin: 0;
}
.kpi {
  margin: 0;
}
.kpi dd {
  margin: 4px 0 0;
}
.more-link {
  display: inline-block;
  margin-top: 12px;
}
@media (max-width: 1024px) {
  .kpis {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
@media (max-width: 640px) {
  .kpis {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
