<template>
  <article class="card culture-card">
    <router-link class="culture-card-link" :to="to || cultureArticlePath(article.id)">
      <div class="cc-cover" :class="{ empty: !article.coverUrl }">
        <img v-if="article.coverUrl" :src="article.coverUrl" :alt="article.title" loading="lazy" />
        <span v-else class="cc-cover-ph">
          <font-awesome-icon :icon="categoryIcon" aria-hidden="true" />
          <b>{{ categoryLabel }}</b>
        </span>
      </div>
      <div class="cc-main">
        <div class="cc-title-row">
          <span v-if="article.pinned" class="cc-pin">置顶</span>
          <span v-if="showStatus" class="st cc-status" :class="statusClass">{{ statusLabel }}</span>
          <h3 class="cc-title" :title="article.title">{{ article.title }}</h3>
        </div>
        <p class="cc-summary" :title="summaryText">{{ summaryText }}</p>
        <div class="cc-meta">
          <span class="badge other cc-cat">{{ categoryLabel }}</span>
          <span class="cc-meta-item" :title="authorTitle">
            <font-awesome-icon icon="fa-solid fa-user" aria-hidden="true" />{{ authorText }}
          </span>
          <span class="cc-meta-item" :title="'点赞 ' + article.likeCount">
            <font-awesome-icon icon="fa-solid fa-thumbs-up" aria-hidden="true" />{{
              formatCultureCount(article.likeCount)
            }}
          </span>
          <span class="cc-meta-item hide-480" :title="'阅读 ' + article.viewCount">
            <font-awesome-icon icon="fa-solid fa-eye" aria-hidden="true" />{{
              formatCultureCount(article.viewCount)
            }}
          </span>
          <span class="cc-meta-item cc-time num">{{ timeText }}</span>
        </div>
        <div v-if="article.tags.length > 0" class="cc-tags">
          <span v-for="tag in article.tags.slice(0, 6)" :key="tag" class="cc-tag" :title="tag">{{
            tag
          }}</span>
          <span v-if="article.tags.length > 6" class="muted num"
            >+{{ article.tags.length - 6 }}</span
          >
        </div>
        <p v-if="showReject && article.rejectReason" class="cc-reject">
          驳回理由：{{ article.rejectReason }}
        </p>
      </div>
    </router-link>
    <div v-if="$slots.actions" class="cc-actions">
      <slot name="actions" />
    </div>
  </article>
</template>

<script setup lang="ts">
/**
 * 文化文章卡片（列表 / 我的投稿 / 审核 / 收藏共用）：
 * 封面 / 标题 / 摘要 / 标签 / 点赞数 / 时间；可按需显示状态与驳回理由，操作按钮走 actions 插槽。
 */
import { computed } from "vue"
import type { CultureArticleItemInfo } from "@/utils/api"
import {
  cultureArticlePath,
  cultureArticleTime,
  cultureCategoryLabel,
  cultureStatusClass,
  cultureStatusLabel,
  formatCultureCount,
  formatCultureDate,
} from "@/utils/culture"
import { markdownToPlainText } from "@/utils/markdown"

const props = withDefaults(
  defineProps<{
    article: CultureArticleItemInfo
    to?: string
    showStatus?: boolean
    showReject?: boolean
  }>(),
  {
    to: "",
    showStatus: false,
    showReject: false,
  },
)

const ICON_MAP: Record<string, string> = {
  news: "fa-solid fa-newspaper",
  note: "fa-solid fa-book-open",
  gallery: "fa-solid fa-images",
  honor: "fa-solid fa-trophy",
  club: "fa-solid fa-users",
}

const categoryLabel = computed(() => cultureCategoryLabel(props.article.category))
const categoryIcon = computed(
  () => ICON_MAP[String(props.article.category || "")] || "fa-solid fa-newspaper",
)
const statusLabel = computed(() => cultureStatusLabel(props.article.status))
const statusClass = computed(() => cultureStatusClass(props.article.status))
const timeText = computed(() => formatCultureDate(cultureArticleTime(props.article)))
const authorText = computed(() => String(props.article.authorName || "").trim() || "匿名")
const authorTitle = computed(() =>
  props.article.authorId > 0 ? "作者 " + authorText.value : "作者未知",
)
const summaryText = computed(() => {
  const summary = String(props.article.summary || "").trim()
  if (summary) return summary
  return markdownToPlainText(String(props.article.contentMd || ""), 120) || "暂无摘要"
})
</script>

<style scoped>
/* 只写卡片布局；颜色/字号/字号权重走公共类与主题变量。 */
.culture-card {
  display: flex;
  flex-direction: column;
  min-width: 0;
  overflow: hidden;
}

.culture-card-link {
  display: flex;
  gap: 12px;
  padding: 12px;
  min-width: 0;
  color: inherit;
  text-decoration: none;
  flex: 1;
}

.cc-cover {
  width: 148px;
  height: 92px;
  border-radius: var(--r-ctl);
  overflow: hidden;
  flex: none;
  background: var(--card-2);
  border: 1px solid var(--line-soft);
}

.cc-cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.cc-cover.empty {
  border-style: dashed;
}

.cc-cover-ph {
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  color: var(--ink-3);
  font-size: 11px;
}

.cc-cover-ph :deep(.fa-solid) {
  font-size: 20px;
}

.cc-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.cc-title-row {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.cc-title {
  margin: 0;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 14px;
  font-weight: var(--fw-medium);
  color: var(--ink);
}

.culture-card-link:hover .cc-title {
  color: var(--accent);
}

.cc-pin {
  flex: none;
  height: 18px;
  line-height: 18px;
  padding: 0 6px;
  border-radius: var(--r-pill);
  background: var(--warn);
  color: #fff;
  font-size: 10px;
  font-weight: var(--fw-bold);
}

.cc-status {
  flex: none;
}

.cc-summary {
  margin: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12px;
  color: var(--ink-3);
}

.cc-meta {
  display: flex;
  align-items: center;
  gap: 8px 12px;
  flex-wrap: wrap;
  margin-top: auto;
  font-size: 11px;
  color: var(--ink-3);
}

.cc-meta-item {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  white-space: nowrap;
}

.cc-meta-item :deep(.fa-solid) {
  font-size: 10px;
}

.cc-cat {
  flex: none;
}

.cc-time {
  margin-left: auto;
}

.cc-tags {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-wrap: wrap;
  min-width: 0;
}

.cc-tag {
  max-width: 120px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 10px;
  color: var(--ink-3);
  border: 1px solid var(--line-soft);
  border-radius: var(--r-pill);
  padding: 0 6px;
  line-height: 16px;
}

.cc-reject {
  margin: 0;
  font-size: 11px;
  color: var(--bad);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.cc-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  padding: 0 12px 12px;
  flex-wrap: wrap;
}

@media (max-width: 640px) {
  .culture-card-link {
    gap: 8px;
    padding: 10px;
  }

  .cc-cover {
    width: 96px;
    height: 72px;
  }

  .cc-meta {
    gap: 4px 8px;
  }

  .cc-time {
    margin-left: 0;
  }
}
</style>
