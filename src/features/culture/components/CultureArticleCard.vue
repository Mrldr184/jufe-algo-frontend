<template>
  <article class="culture-card" data-testid="culture-card">
    <RouterLink v-if="coverUrl" class="cover" :to="path" :aria-label="'查看文章：' + article.title">
      <img :src="coverUrl" :alt="article.title" loading="lazy" class="cover-img" />
    </RouterLink>

    <div class="body">
      <div class="tops">
        <span v-if="article.pinned" class="st wait" data-testid="card-pinned">置顶</span>
        <span class="st none">{{ categoryLabel }}</span>
        <span
          v-if="article.status !== 'PUBLISHED'"
          class="st"
          :class="statusTone"
          data-testid="card-status"
        >
          {{ statusLabel }}
        </span>
      </div>

      <h3 class="title">
        <RouterLink class="title-link" :to="path">{{ article.title }}</RouterLink>
      </h3>
      <p class="summary" :title="summaryText">{{ summaryText }}</p>

      <div v-if="article.tags.length > 0" class="tags">
        <span v-for="tag in article.tags.slice(0, 6)" :key="tag" class="tag" :title="tag">
          {{ tag }}
        </span>
      </div>

      <div class="meta">
        <span class="author" :title="article.author_name">{{ article.author_name }}</span>
        <span class="meta-time num">{{ timeText }}</span>
        <span class="count num" title="点赞数" data-testid="card-likes">点赞 {{ likeCount }}</span>
      </div>
    </div>
  </article>
</template>

<script setup lang="ts">
/**
 * 文化文章卡片（列表页）：标题 / 摘要 / 作者快照 / 发布时间 / 点赞数 / 标签 / 置顶。
 *
 * 不显示阅读数：契约留了 view_count，但服务端目前没有写入路径（GET 不改状态），
 * 每篇文章都会是 0——那不是在报告阅读量，是在编一个数字。
 */
import { computed } from "vue"
import { RouterLink } from "vue-router"
import type { CultureArticle } from "../api"
import { cultureCategoryLabel, cultureStatusLabel, cultureStatusTone } from "../constants"
import {
  cultureArticlePath,
  cultureArticleSummary,
  cultureAssetUrl,
  formatCultureDateTime,
} from "../format"
import { formatCount } from "@/shared/utils/datetime"

const props = defineProps<{ article: CultureArticle }>()

const path = computed(() => cultureArticlePath(props.article.id))
const coverUrl = computed(() => cultureAssetUrl(props.article.cover_asset_id))
const summaryText = computed(() => cultureArticleSummary(props.article.summary))
const categoryLabel = computed(() => cultureCategoryLabel(props.article.category))
const statusLabel = computed(() => cultureStatusLabel(props.article.status))
const statusTone = computed(() => cultureStatusTone(props.article.status))
const timeText = computed(() => formatCultureDateTime(props.article.published_at))
const likeCount = computed(() => formatCount(props.article.like_count))
</script>

<style scoped>
.culture-card {
  display: flex;
  flex-direction: column;
  min-width: 0;
  background: var(--card);
  border: 1px solid var(--line);
  border-radius: var(--r-card);
  box-shadow: var(--shadow);
  overflow: hidden;
}

.cover {
  display: block;
  aspect-ratio: 16 / 9;
  background: var(--bg-2);
}

.cover-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.body {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px 16px 16px;
  min-width: 0;
}

.tops {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.title {
  margin: 0;
  font-size: 15px;
  line-height: 22px;
  font-weight: var(--fw-bold);
  min-width: 0;
}

.title-link {
  color: var(--ink);
  text-decoration: none;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  overflow-wrap: anywhere;
}

.title-link:hover {
  color: var(--accent);
}

.summary {
  margin: 0;
  font-size: var(--fs-xs);
  line-height: var(--lh-xs);
  color: var(--ink-2);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  overflow-wrap: anywhere;
}

.tags {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.tag {
  max-width: 140px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  padding: 0 8px;
  line-height: 20px;
  border-radius: var(--r-pill);
  background: var(--card-2);
  color: var(--ink-2);
  font-size: var(--fs-2xs);
}

.meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: nowrap;
  min-width: 0;
  font-size: var(--fs-xs);
  line-height: var(--lh-xs);
  color: var(--ink-2);
  white-space: nowrap;
}
.meta-time {
  color: var(--ink-2);
  font-size: var(--fs-xs);
  white-space: nowrap;
}

.author {
  max-width: 120px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--ink-2);
}

.time,
.count {
  font-variant-numeric: tabular-nums;
}
</style>
