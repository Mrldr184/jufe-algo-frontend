<template>
  <section class="card" data-testid="home-contests">
    <div class="card-h">
      <div class="card-t">平台最近比赛</div>
      <div class="card-s">最近 3 场</div>
    </div>
    <div class="card-b" :aria-busy="loading && hasSettled ? 'true' : undefined">
      <ErrorState v-if="errorText" title="赛程加载失败" :message="errorText" @retry="load" />

      <LoadingState v-else-if="showInitialLoading" title="正在读取赛程" subtitle="" :height="72" />

      <EmptyState
        v-else-if="isEmpty"
        title="暂无平台赛程"
        description="近 30 天没有即将开始的比赛，去赛历看看更远的场次"
        icon="trophy"
      >
        <AppButton
          variant="primary"
          size="sm"
          data-testid="home-contests-calendar"
          @click="goCalendar"
        >
          查看赛历
        </AppButton>
      </EmptyState>

      <div v-else class="rows" data-testid="home-contests-list">
        <component
          :is="item.url ? 'a' : 'div'"
          v-for="item in items"
          :key="item.id"
          class="row row-link"
          data-testid="home-contest-row"
          :href="item.url || undefined"
          :target="item.url ? '_blank' : undefined"
          :rel="item.url ? 'noopener noreferrer' : undefined"
        >
          <span
            class="pdot"
            :style="{ background: platformColorVarOf(item.platform) }"
            aria-hidden="true"
          />
          <div class="grow">
            <div class="r1" :title="item.title">{{ item.title }}</div>
            <div class="r2">
              <span>{{ platformLabelOf(item.platform) }}</span>
              <span class="num">{{ formatContestRelativeTime(item.start_at) }}</span>
            </div>
          </div>
          <span
            class="st"
            :class="contestPhaseTone(item.phase)"
            data-testid="home-contest-phase"
            :data-phase="item.phase"
            >{{ contestPhaseText(item.phase) }}</span
          >
        </component>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
/**
 * 首页「平台最近比赛」卡：平台赛历最近 3 场（来自 GET /api/contest-calendar）。
 *
 * 赛历条目没有站内比赛 id，行改为外链到平台（新窗口）；没有 url 的条目只展示不可点。
 * 空态给「查看赛历」出口。
 */
import { onMounted } from "vue"
import { useRouter } from "vue-router"
import { contestPhaseText, contestPhaseTone } from "@/features/contest"
import { useActivationRefresh } from "@/shared/utils/activationRefresh"
import { formatContestRelativeTime } from "@/shared/utils/datetime"
import { platformColorVarOf, platformLabelOf } from "@/shared/utils/platform"
import AppButton from "@/shared/ui/AppButton.vue"
import EmptyState from "@/shared/ui/states/EmptyState.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import LoadingState from "@/shared/ui/states/LoadingState.vue"
import { useRecentContests } from "./useRecentContests"

const router = useRouter()
const { items, loading, errorText, hasSettled, showInitialLoading, isEmpty, load } =
  useRecentContests()

const goCalendar = (): void => {
  void router.push("/contest-calendar")
}

onMounted(() => {
  void load()
})

useActivationRefresh(load)
</script>
