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
 * 比赛排行榜（P21 /contests/:id）。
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
import { problemMessage } from "@/shared/api/problem"
import PageHeader from "@/shared/ui/PageHeader.vue"

const crumbs = [{ label: "比赛", to: "/contests" }, { label: "比赛排行榜" }]

const route = useRoute()
const contestId = computed(() => String(route.params.id ?? ""))
const matrix = ref<ContestMatrix | null>(null)
const loading = ref(true)
const errorText = ref("")
const forbidden = ref(false)

// 每次取数带序号：切换/重试立即清空上一排行榜，旧响应晚到也不能覆盖当前比赛
let requestSeq = 0

const load = async (): Promise<void> => {
  const id = contestId.value
  const seq = ++requestSeq
  matrix.value = null
  errorText.value = ""
  forbidden.value = false
  if (!id) {
    loading.value = false
    errorText.value = "缺少比赛 ID"
    return
  }
  loading.value = true
  const result = await fetchContestMatrix(id)
  if (seq !== requestSeq || id !== contestId.value) return
  loading.value = false
  if (result.problem) {
    if (result.problem.status === 403) forbidden.value = true
    errorText.value = problemMessage(result.problem)
    return
  }
  matrix.value = result.data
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
