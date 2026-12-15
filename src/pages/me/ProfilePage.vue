<template>
  <section class="page">
    <!--
      强制改密引导（P0 防锁死）：must_change_password=true 时后端网关会让除
      「查会话 / 改密 / 登出」外的私有接口返回 403 FAILED_PRECONDITION，
      资料接口必然失败。改密只需要旧密码 + 新密码，不依赖资料数据，
      所以它必须在本页任何加载态下都可见可用。
    -->
    <p v-if="mustChange" class="guide-banner" data-testid="must-change-guide">
      首次登录或密码被重置，请先修改密码后再使用其它功能。
    </p>

    <div v-if="showProfileSection" class="profile-section">
      <LoadingState v-if="loading" title="正在读取资料" subtitle="会话与学籍信息" />

      <ErrorState v-else-if="loadError" title="资料加载失败" :message="loadError" @retry="load" />

      <template v-else>
        <ProfileAccountCard :user="profile" @saved="onSaved" />
        <StatsSummaryCard
          :statistics="statistics"
          :loading="statisticsLoading"
          :error-text="statisticsError"
          @retry="loadStatistics"
        />
        <ProfileEnrollmentCard
          :admin-class="profile?.admin_class ?? null"
          :elective-class="profile?.elective_class ?? null"
          :student-id="profile?.student_id ?? null"
          :status="profile?.status ?? null"
        />
      </template>
    </div>

    <!-- 改密与退出不依赖资料接口：永远渲染 -->
    <ChangePasswordCard @changed="onPasswordChanged" />
    <ProfileActionsCard @logout="onLogout" />
  </section>
</template>

<script setup lang="ts">
/**
 * 我的资料（W2-17）：账号信息 / 学籍信息 / 改密 / 退出。
 *
 * 数据来源：GET /api/users/{id}（本人，UserDetail）：无邮箱；班级为 ClassRef | null。
 * 用户名可改、姓名只读；保存用户名后同步 auth store。
 *
 * **P0（防锁死）**：must_change_password=true 时后端只放行「查会话/改密/登出」，
 * 资料接口 403 FAILED_PRECONDITION 是设计行为（《用户与登录》 #6）。本页因此：
 * - 改密卡 + 退出卡渲染在资料区之外，加载中/失败都不影响；
 * - 资料失败且 code=FAILED_PRECONDITION 时，顶部给明确引导，并隐藏依赖资料的卡片。
 */
import { computed, onMounted, ref } from "vue"
import { useRouter } from "vue-router"
import { useAuthStore } from "@/shared/stores/auth"
import { problemMessage, type Problem } from "@/shared/api/problem"
import {
  fetchUser,
  ProfileAccountCard,
  ProfileEnrollmentCard,
  ProfileActionsCard,
  type UserDetail,
} from "@/features/users"
import { ChangePasswordCard } from "@/features/auth"
import { StatsSummaryCard, useUserStats } from "@/features/stats"
import { toast } from "@/shared/utils/toast"
import LoadingState from "@/shared/ui/states/LoadingState.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"

const auth = useAuthStore()
const router = useRouter()
const { statistics, statisticsLoading, statisticsError, loadStatistics } = useUserStats(
  () => auth.user?.id ?? null,
)

const profile = ref<UserDetail | null>(null)
const loading = ref(true)
const loadError = ref("")
const loadProblem = ref<Problem | null>(null)

/** 改密态：会话标记 or 后端明确返回 FAILED_PRECONDITION（两者取或，避免漏判） */
const mustChange = computed(
  () =>
    auth.mustChangePassword ||
    (loadProblem.value?.status === 403 && loadProblem.value?.code === "FAILED_PRECONDITION"),
)

/** 资料区：改密态下不渲染（后端不会给数据，渲染空卡只会误导） */
const showProfileSection = computed(() => {
  if (mustChange.value) return false
  return true
})

const load = async (): Promise<void> => {
  const id = auth.user?.id
  loadProblem.value = null
  if (!id) {
    loading.value = false
    loadError.value = "会话缺少用户标识，请重新登录。"
    return
  }
  loading.value = true
  loadError.value = ""
  const result = await fetchUser(id)
  loading.value = false
  if (result.problem) {
    loadProblem.value = result.problem
    loadError.value = problemMessage(result.problem)
    return
  }
  profile.value = result.data
}

const onSaved = (next: UserDetail): void => {
  profile.value = next
  auth.updateUsername(next.username)
  toast.success("用户名已更新，下次登录请用新用户名")
}

const onPasswordChanged = async (): Promise<void> => {
  auth.markPasswordChanged()
  toast.success("密码已修改，请重新登录")
  await auth.logout()
  await router.replace({ path: "/login", query: { changed: "1" } })
}

const onLogout = async (): Promise<void> => {
  await auth.logout()
  await router.replace("/login")
}

onMounted(async () => {
  // 资料与统计互不依赖：并行拉取（统计块仍独立出错误态，资料接口失败
  // 例如强制改密态 403 也不影响它），避免串行等待多一个来回。
  await Promise.all([load(), loadStatistics()])
})
</script>

<style scoped>
.page {
  max-width: 860px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.guide-banner {
  margin: 0;
  padding: 12px 16px;
  border: 1px solid var(--warn);
  border-radius: var(--r-card);
  background: var(--card);
  color: var(--warn);
  font-size: 13px;
  font-weight: var(--fw-medium);
}
.profile-section {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
</style>
