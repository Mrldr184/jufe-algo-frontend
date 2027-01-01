<template>
  <section class="card" data-testid="home-announcements">
    <div class="card-h">
      <div class="card-t">公告</div>
      <div class="card-s">最新 3 条 · 置顶优先</div>
    </div>
    <div class="card-b" :aria-busy="loading && hasSettled ? 'true' : undefined">
      <ErrorState v-if="errorText" title="公告加载失败" :message="errorText" @retry="load" />

      <LoadingState v-else-if="showInitialLoading" title="正在读取公告" subtitle="" :height="72" />

      <EmptyState
        v-else-if="isEmpty"
        title="还没有公告"
        description="有公告发布后会显示在这里"
        icon="inbox"
      />

      <div v-else class="rows" data-testid="home-announcements-list">
        <RouterLink
          v-for="item in items"
          :key="item.id"
          class="row row-link"
          :to="'/bulletins/' + item.id"
          data-testid="home-announcement-row"
        >
          <span v-if="item.is_pinned" class="badge other" data-testid="pinned-badge">置顶</span>
          <LongText class="grow r1" :text="item.title" />
          <span class="muted num hide-480">{{ formatShortDateTime(item.created_at) }}</span>
        </RouterLink>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
/**
 * 首页公告卡：最新 3 条（后端 is_pinned DESC, created_at DESC），点击进详情。
 * 排序完全沿用后端返回顺序，前端不重排。
 */
import { onMounted } from "vue"
import { RouterLink } from "vue-router"
import { formatShortDateTime } from "@/features/content"
import { useActivationRefresh } from "@/shared/utils/activationRefresh"
import LongText from "@/shared/ui/states/LongText.vue"
import EmptyState from "@/shared/ui/states/EmptyState.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import LoadingState from "@/shared/ui/states/LoadingState.vue"
import { useAnnouncements } from "./useAnnouncements"

const { items, loading, errorText, hasSettled, showInitialLoading, isEmpty, load } =
  useAnnouncements()

onMounted(() => {
  void load()
})

useActivationRefresh(load)
</script>
