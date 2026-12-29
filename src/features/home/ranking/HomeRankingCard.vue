<template>
  <section class="card home-rank-card" data-testid="home-ranking">
    <div class="card-h">
      <div class="card-t">全站排行榜</div>
      <div class="card-s">生涯已解决题数 · 前 {{ HOME_RANKING_LIMIT }} 名</div>
    </div>
    <div class="card-b" :aria-busy="loading && hasSettled ? 'true' : undefined">
      <ErrorState v-if="errorText" title="排行榜加载失败" :message="errorText" @retry="load" />

      <LoadingState
        v-else-if="showInitialLoading"
        title="正在读取排行榜"
        subtitle=""
        :height="72"
      />

      <EmptyState
        v-else-if="isEmpty"
        title="暂无排行数据"
        description="等同学们提交后，这里会出现全站排行"
        icon="trophy"
      />

      <div
        v-else
        class="rows"
        data-testid="home-ranking-list"
        :aria-busy="loading ? 'true' : undefined"
      >
        <RouterLink
          v-for="row in viewRows"
          :key="row.key"
          class="rank-row home-rank-row row-link"
          :class="{ top: row.top }"
          :data-medal="row.medal ?? undefined"
          :to="row.href"
          data-testid="home-ranking-row"
        >
          <span class="rank-no num">{{ row.rankText }}</span>
          <UserAvatar :name="row.name" size="sm" />
          <span class="home-rank-who">
            <span class="rank-name" :title="row.name">{{ row.name }}</span>
            <MeBadge v-if="row.isMe" />
          </span>
          <span class="rank-ac num" data-testid="home-ranking-score">{{ row.scoreText }}</span>
        </RouterLink>
      </div>
      <div v-if="!errorText && rows.length > 0" class="home-rank-foot">
        <RouterLink class="link" to="/rank" data-testid="home-ranking-all">
          查看完整排行榜 →
        </RouterLink>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
/**
 * 首页全站排行榜简易窗口：全站 / 生涯前 10 名，点行或底部入口进 /rank。
 * 只展示后端公开字段（名次 / 姓名 / 已解决题数），并标出当前用户「我」。
 */
import { computed, onMounted } from "vue"
import { RouterLink } from "vue-router"
import { useAuthStore } from "@/shared/stores/auth"
import { useActivationRefresh } from "@/shared/utils/activationRefresh"
import { nullableCountText } from "@/shared/utils/nullable"
import MeBadge from "@/shared/ui/MeBadge.vue"
import UserAvatar from "@/shared/ui/UserAvatar.vue"
import EmptyState from "@/shared/ui/states/EmptyState.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import LoadingState from "@/shared/ui/states/LoadingState.vue"
import { HOME_RANKING_LIMIT } from "./api"
import { useHomeRanking } from "./useHomeRanking"

interface RankingViewRow {
  key: string
  rankText: string
  name: string
  href: string
  scoreText: string
  top: boolean
  medal: number | null
  isMe: boolean
}

const auth = useAuthStore()
const { rows, loading, errorText, hasSettled, showInitialLoading, isEmpty, load } = useHomeRanking()

const viewRows = computed<RankingViewRow[]>(() =>
  rows.value.map((row, index) => {
    const medal = row.rank !== null && row.rank >= 1 && row.rank <= 3 ? row.rank : null
    return {
      key: row.userId || "rank-" + String(row.rank ?? index),
      rankText: nullableCountText(row.rank),
      name: row.name,
      href: row.userId ? "/users/" + encodeURIComponent(row.userId) : "/rank",
      scoreText: nullableCountText(row.score),
      top: medal !== null,
      medal,
      isMe: Boolean(auth.user?.id) && row.userId === auth.user?.id,
    }
  }),
)

onMounted(() => {
  void load()
})

useActivationRefresh(load)
</script>
