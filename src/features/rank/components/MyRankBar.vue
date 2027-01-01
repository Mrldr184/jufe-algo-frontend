<template>
  <section class="my-rank-bar" aria-label="我的排名" data-testid="my-rank-bar">
    <div class="my-rank-lead">
      <span class="my-rank-title">我的排名</span>
      <span class="my-rank-pos" data-testid="my-rank-pos" :data-rank="String(myRank.rank ?? '')"
        >第 {{ nullableCountText(myRank.rank) }} 名</span
      >
    </div>
    <div class="my-rank-person">
      <UserLink
        :user-id="myRank.user_id"
        :name="myRank.name"
        :username="myRank.username"
        size="md"
      />
      <MeBadge />
    </div>
    <button
      v-if="canLocate"
      type="button"
      class="my-rank-locate"
      data-testid="my-rank-locate"
      @click="emit('locate')"
    >
      <LocateFixed :size="16" :stroke-width="1.75" aria-hidden="true" />
      <span>定位到我</span>
    </button>
    <dl class="my-rank-stats">
      <div class="my-rank-stat">
        <dt>{{ RANK_SCORE_TITLE }}</dt>
        <dd class="num">{{ nullableCountText(myRank.score) }}</dd>
        <span v-if="hasCount(myRank.score)" class="my-rank-unit" aria-hidden="true">题</span>
      </div>
      <div class="my-rank-stat">
        <dt>本周</dt>
        <dd class="num">{{ nullableCountText(myRank.week_score) }}</dd>
      </div>
    </dl>
  </section>
</template>

<script setup lang="ts">
/**
 * 当前登录者在同一份榜单快照里的排名摘要。
 * 数值口径与表内一致：null 显示「—」，不拿 0 冒充；头像也复用 UserLink，不额外拉用户详情。
 */
import { LocateFixed } from "@lucide/vue"
import MeBadge from "@/shared/ui/MeBadge.vue"
import UserLink from "@/shared/ui/UserLink.vue"
import { nullableCountText } from "@/shared/utils/nullable"
import type { RankingRow } from "../api"
import { RANK_SCORE_TITLE } from "../constants"

withDefaults(defineProps<{ myRank: RankingRow; canLocate?: boolean }>(), { canLocate: false })
const emit = defineEmits<{ locate: [] }>()

const hasCount = (value: unknown): boolean => typeof value === "number" && Number.isFinite(value)
</script>
