<template>
  <div class="ct-list" :aria-busy="loading ? 'true' : undefined" data-testid="calendar-list">
    <article v-for="entry in rows" :key="entry.id" class="card ct-card" data-testid="calendar-card">
      <div class="ct-card-main">
        <div class="ct-card-top">
          <ContestPlatformTag :platform="entry.platform" />
          <span
            class="st"
            :class="contestPhaseTone(entry.phase)"
            data-testid="calendar-card-phase"
            :data-phase="entry.phase"
          >
            {{ contestPhaseText(entry.phase) }}
          </span>
          <span class="ct-meta-chip" data-testid="calendar-duration">
            时长 {{ durationText(entry) }}
          </span>
        </div>
        <h3 class="ct-card-title">
          <a
            v-if="entry.url"
            class="ct-title-link"
            :href="entry.url"
            target="_blank"
            rel="noopener noreferrer"
            :title="entry.title"
            data-testid="calendar-title-link"
          >
            {{ entry.title }}
          </a>
          <span v-else>{{ entry.title }}</span>
        </h3>
        <div class="ct-card-meta">
          <span class="ct-meta-item">
            <span class="ct-meta-label">时间</span>
            <span class="num" data-testid="calendar-time-text">
              {{ contestTimeRangeText(entry.start_at, entry.end_at) }}
            </span>
          </span>
        </div>
      </div>
      <div class="ct-card-side">
        <a
          v-if="entry.url"
          class="ct-oj-link"
          :href="entry.url"
          target="_blank"
          rel="noopener noreferrer"
          data-testid="calendar-external"
        >
          查看赛程 <span aria-hidden="true">↗</span>
        </a>
      </div>
    </article>
  </div>
</template>

<script setup lang="ts">
import type { CalendarEntry } from "../api"
import {
  contestDurationText,
  contestPhaseText,
  contestPhaseTone,
  contestTimeRangeText,
} from "../constants"
import ContestPlatformTag from "./ContestPlatformTag.vue"

withDefaults(defineProps<{ rows: CalendarEntry[]; loading?: boolean }>(), { loading: false })

const durationText = (entry: CalendarEntry): string =>
  contestDurationText(entry.start_at, entry.end_at)
</script>
