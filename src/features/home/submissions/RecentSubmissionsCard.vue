<template>
  <section class="card" data-testid="home-submissions">
    <div class="card-h">
      <div class="card-t">我的提交</div>
      <div class="card-s">最近 5 条 · 按提交时间倒序</div>
    </div>
    <div class="card-b" :aria-busy="loading && hasSettled ? 'true' : undefined">
      <ErrorState v-if="errorText" title="提交记录加载失败" :message="errorText" @retry="load" />

      <LoadingState
        v-else-if="showInitialLoading"
        title="正在读取提交记录"
        subtitle=""
        :height="72"
      />

      <EmptyState
        v-else-if="isEmpty"
        title="还没有提交记录"
        description="绑定 OJ 账号并同步后，这里会显示最近 5 条提交"
        icon="inbox"
      />

      <template v-else>
        <div class="rows" data-testid="home-submissions-list">
          <div
            v-for="row in displayRows"
            :key="row.id"
            class="row sub"
            data-testid="home-submission-row"
          >
            <span class="pdot" :style="{ background: row.platformColor }" aria-hidden="true" />
            <div class="grow">
              <div class="r1" :title="row.problem">{{ row.problem }}</div>
              <div class="r2">
                <span>{{ row.platformLabel }}</span>
                <span class="num">{{ row.submittedAt }}</span>
              </div>
            </div>
            <span
              class="badge"
              :class="row.verdictTone"
              :title="row.verdictFull"
              data-testid="home-submission-verdict"
              >{{ row.verdictLabel }}</span
            >
          </div>
        </div>
        <p v-if="excludedNote" class="note" data-testid="home-submissions-availability">
          {{ excludedNote }}
        </p>
      </template>

      <div v-if="!errorText && (items.length > 0 || hasSettled)" class="foot">
        <RouterLink class="link" to="/me/submissions" data-testid="home-submissions-all">
          查看全部 →
        </RouterLink>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
/**
 * 首页「我的提交」卡：最近 5 条（后端提交时间倒序）+ 底部「查看全部」。
 * 判定徽章复用 stats 域的 normalizeVerdict；力扣无流水时显式说明而不是静默空列表。
 */
import { computed, onMounted } from "vue"
import { RouterLink } from "vue-router"
import { normalizeVerdict } from "@/features/stats"
import { useActivationRefresh } from "@/shared/utils/activationRefresh"
import { formatMonthDayTime } from "@/shared/utils/datetime"
import { platformColorVarOf, platformLabelOf } from "@/shared/utils/platform"
import EmptyState from "@/shared/ui/states/EmptyState.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import LoadingState from "@/shared/ui/states/LoadingState.vue"
import { useRecentSubmissions } from "./useRecentSubmissions"

interface SubmissionRow {
  id: string
  platformColor: string
  platformLabel: string
  problem: string
  submittedAt: string
  verdictLabel: string
  verdictTone: string
  verdictFull: string
}

const { items, availability, loading, errorText, hasSettled, showInitialLoading, isEmpty, load } =
  useRecentSubmissions()

const displayRows = computed<SubmissionRow[]>(() =>
  items.value.map((item) => {
    const verdict = normalizeVerdict(item.verdict)
    return {
      id: item.id,
      platformColor: platformColorVarOf(item.platform),
      platformLabel: platformLabelOf(item.platform),
      problem: item.problem_name ? item.problem_key + " · " + item.problem_name : item.problem_key,
      submittedAt: formatMonthDayTime(item.submitted_at),
      verdictLabel: verdict.label,
      verdictTone: verdict.tone,
      verdictFull: verdict.full,
    }
  }),
)

const excludedNote = computed(() => {
  const platforms = availability.value?.excluded_platforms ?? []
  if (!platforms.length) return ""
  return (
    platforms.map((platform) => platformLabelOf(platform)).join("、") +
    " 没有提交流水，不在最近提交列表里。"
  )
})

onMounted(() => {
  void load()
})

useActivationRefresh(load)
</script>

<style scoped>
.sub {
  gap: 12px;
}
.foot {
  display: flex;
  justify-content: flex-end;
  padding-top: 8px;
  min-height: 40px;
  align-items: center;
}
@media (max-width: 640px) {
  .sub {
    gap: 8px;
  }
}
</style>
