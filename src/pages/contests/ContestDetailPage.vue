<template>
  <section class="page page-mid">
    <NoPermission v-if="forbidden" description="当前账号无权查看这场比赛。" />

    <template v-else>
      <PageHeader :crumbs="crumbs">
        <AppButton size="sm" :disabled="loading" data-testid="matrix-refresh" @click="load"
          >刷新</AppButton
        >
      </PageHeader>

      <ErrorState v-if="errorText" title="排行榜加载失败" :message="errorText" @retry="load" />

      <div v-else class="card">
        <div class="card-b">
          <LoadingState v-if="loading" title="正在读取排行榜" subtitle="" :height="120" />
          <EmptyState
            v-else-if="!matrix"
            title="还没有排行榜数据"
            description="这场比赛可能还没有本站用户提交"
            icon="inbox"
          />
          <ContestMatrixTable v-else :matrix="matrix" />
        </div>
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
/**
 * 比赛排行榜（/contests/:id）。
 *
 * 契约要点：official_rank_available=false 时 official_rank 为 **null**；
 * 本页经 ContestMatrixTable 统一渲染成「—」，绝不 fallback 成 0。
 */
import { computed, ref, watch } from "vue"
import { useRoute } from "vue-router"
import { ContestMatrixTable, fetchContestMatrix, type ContestMatrix } from "@/features/contest"
import AppButton from "@/shared/ui/AppButton.vue"
import LoadingState from "@/shared/ui/states/LoadingState.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import EmptyState from "@/shared/ui/states/EmptyState.vue"
import NoPermission from "@/shared/ui/states/NoPermission.vue"
import { useRequest } from "@/shared/composables/useRequest"
import PageHeader from "@/shared/ui/PageHeader.vue"

const crumbs = [{ label: "比赛", to: "/contests" }, { label: "比赛排行榜" }]

const route = useRoute()
const contestId = computed(() => String(route.params.id ?? ""))
const forbidden = ref(false)
// 请求序号由 useRequest 统一维护：切换/重试后旧响应晚到也不能覆盖当前比赛
const {
  data: matrix,
  loading,
  errorText,
  run,
  fail,
} = useRequest<ContestMatrix>({
  initialLoading: true,
  onError: (problem) => {
    if (problem.status === 403) forbidden.value = true
  },
})

const load = async (): Promise<void> => {
  const id = contestId.value
  forbidden.value = false
  if (!id) {
    fail("缺少比赛 ID")
    return
  }
  await run(() => fetchContestMatrix(id))
}

// 同路由参数切换（/contests/A → /contests/B）复用组件实例：按新 id 重新取数
watch(
  contestId,
  () => {
    void load()
  },
  { immediate: true },
)
</script>

<style scoped></style>
