<template>
  <article class="card ct-card" data-testid="contest-card">
    <div class="ct-card-main">
      <div class="ct-card-top">
        <ContestPlatformTag :platform="contest.platform" />
        <span
          class="st"
          :class="contestPhaseTone(contest.phase)"
          data-testid="contest-phase"
          :data-phase="contest.phase"
        >
          {{ contestPhaseText(contest.phase) }}
        </span>
        <span v-if="totalText" class="ct-meta-chip" data-testid="contest-total">
          {{ totalText }}
        </span>
      </div>
      <h3 class="ct-card-title">
        <RouterLink
          class="ct-title-link"
          :to="'/contests/' + contest.id"
          :title="contest.name"
          data-testid="contest-title-link"
        >
          {{ contest.name }}
        </RouterLink>
      </h3>
      <div class="ct-card-meta">
        <span class="ct-meta-item">
          <span class="ct-meta-label">时间</span>
          <span class="num" data-testid="contest-time-text">{{ timeText }}</span>
        </span>
        <span v-if="participated" class="ct-personal" data-testid="contest-personal">
          <span
            >我的名次 <b class="num" data-testid="contest-rank">{{ rankText }}</b></span
          >
          <span
            >AC <b class="num" data-testid="contest-ac">{{ acText }}</b></span
          >
        </span>
      </div>
    </div>
    <div class="ct-card-side">
      <a
        v-if="contest.url"
        class="ct-oj-link"
        :href="contest.url"
        target="_blank"
        rel="noopener noreferrer"
        data-testid="contest-external"
      >
        前往 OJ <span aria-hidden="true">↗</span>
      </a>
    </div>
  </article>
</template>

<script setup lang="ts">
import { computed } from "vue"
import { RouterLink } from "vue-router"
import type { Contest } from "../api"
import {
  contestAcText,
  contestPhaseText,
  contestPhaseTone,
  contestRankText,
  contestTimeRangeText,
  contestTotalCountText,
  hasContestParticipation,
} from "../constants"
import ContestPlatformTag from "./ContestPlatformTag.vue"

const props = defineProps<{ contest: Contest }>()

const timeText = computed(() => contestTimeRangeText(props.contest.start_at, props.contest.end_at))
const totalText = computed(() => contestTotalCountText(props.contest.total_count))
const participated = computed(() => hasContestParticipation(props.contest))
const rankText = computed(() => contestRankText(props.contest.rank))
const acText = computed(() => contestAcText(props.contest.ac_count))
</script>
