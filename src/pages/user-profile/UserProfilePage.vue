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
      <div class="grid-even2">
        <section class="card" data-testid="user-profile-card">
          <div class="card-h">
            <div class="card-t">资料</div>
            <div class="card-s">公开资料</div>
          </div>
          <div class="card-b">
            <dl class="frows">
              <div class="frow">
                <dt class="lb">用户名</dt>
                <dd class="val"><LongText :text="user.username" /></dd>
              </div>
              <div class="frow">
                <dt class="lb">姓名</dt>
                <dd class="val"><LongText :text="user.name" /></dd>
              </div>
              <div class="frow">
                <dt class="lb">角色</dt>
                <dd class="val">{{ roleText }}</dd>
              </div>
              <div class="frow">
                <dt class="lb">状态</dt>
                <dd class="val">{{ statusText }}</dd>
              </div>
              <div class="frow">
                <dt class="lb">行政班</dt>
                <dd class="val">
                  <RouterLink v-if="user.admin_class" :to="'/classes/' + user.admin_class.id">
                    {{ user.admin_class.name }}
                  </RouterLink>
                  <span v-else class="muted">暂无信息</span>
                </dd>
              </div>
              <div class="frow">
                <dt class="lb">选课班</dt>
                <dd class="val">
                  <RouterLink v-if="user.elective_class" :to="'/classes/' + user.elective_class.id">
                    {{ user.elective_class.name }}
                  </RouterLink>
                  <span v-else class="muted">暂无信息</span>
                </dd>
              </div>
              <div v-if="showStudentId" class="frow">
                <dt class="lb">学号</dt>
                <dd class="val num">{{ user.student_id || "—" }}</dd>
              </div>
              <div class="frow">
                <dt class="lb">加入时间</dt>
                <dd class="val num">{{ createdText }}</dd>
              </div>
              <ProfileOjLinks :accounts="user.oj_accounts ?? []" :display-name="displayName" />
            </dl>
          </div>
        </section>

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
 * 他人主页（P06）：资料 + 统计 + 班级（只读）。
 *
 * - 资料：GET /api/users/{id}（UserDetail；student_id 仅本人/staff 返回，无邮箱）；
 * - 统计/热力图：OJD 的 /statistics 与 /statistics/heatmap（同首页口径）；
 * - 班级：GET /api/classes/{id}/statistics（用 UserDetail 的 admin_class），只展示汇总，不逐人拉取；空值不请求；
 * - 团队：GET /api/users/{id}/team（UserTeamCard；有队/无队/错误重试）。
 * - 403 走 NoPermission，404/500 走错误态 + 重试；标题用 LongText 防长姓名破版。
 */
import { computed, onMounted, ref, watch } from "vue"
import { useRoute, useRouter } from "vue-router"
import { useAuthStore } from "@/shared/stores/auth"
import { useUserStats } from "@/features/stats"
import {
  fetchClassStatistics,
  StatsHeatmapCard,
  StatsSummaryCard,
  type ClassStatistics,
} from "@/features/stats"
import { fetchUser, ProfileOjLinks, UserTeamCard, type UserDetail } from "@/features/users"
import { problemMessage } from "@/shared/api/problem"
import { formatMonthDayTime } from "@/shared/utils/datetime"
import { userRoleLabel, userStatusLabel } from "@/shared/utils/role"
import AppButton from "@/shared/ui/AppButton.vue"
import LongText from "@/shared/ui/states/LongText.vue"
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
} = useUserStats(() => user.value?.id ?? null)

const isSelf = computed(() => Boolean(user.value) && user.value?.id === auth.user?.id)
const displayName = computed(() => user.value?.name || "用户主页")
const roleText = computed(() => userRoleLabel(user.value?.role ?? ""))
const statusText = computed(() => userStatusLabel(user.value?.status ?? ""))
const createdText = computed(() => formatMonthDayTime(user.value?.created_at))
const showStudentId = computed(() => isSelf.value || auth.isStaff)
const classAvgText = computed(() => (classStats.value ? classStats.value.avg_ac.toFixed(1) : "—"))

const loadUser = async (): Promise<void> => {
  if (!userId.value) {
    userLoading.value = false
    userError.value = "缺少用户标识"
    return
  }
  userLoading.value = true
  userError.value = ""
  forbidden.value = false
  const result = await fetchUser(userId.value)
  userLoading.value = false
  if (result.problem) {
    user.value = null
    if (result.problem.status === 403) {
      forbidden.value = true
      return
    }
    userError.value = problemMessage(result.problem)
    return
  }
  user.value = result.data
}

const loadClass = async (): Promise<void> => {
  const classId = user.value?.admin_class?.id
  if (!classId) {
    classStats.value = null
    classError.value = ""
    return
  }
  classLoading.value = true
  classError.value = ""
  const result = await fetchClassStatistics(classId)
  classLoading.value = false
  if (result.problem) {
    classStats.value = null
    classError.value = problemMessage(result.problem)
    return
  }
  classStats.value = result.data
}

const reload = (): void => {
  void loadUser().then(async () => {
    if (user.value) {
      await Promise.all([loadClass(), loadStatistics(), loadHeatmap(heatmapMode.value)])
    }
  })
}

const goMyProfile = (): void => {
  void router.push("/me/profile")
}
watch(
  () => userId.value,
  () => {
    reload()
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
