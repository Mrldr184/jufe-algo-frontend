<template>
  <section class="page">
    <PageHeader :crumbs="crumbs">
      <AppButton
        size="sm"
        :disabled="loading || loadingMore"
        data-testid="favorites-refresh"
        @click="refresh"
      >
        刷新
      </AppButton>
      <AppButton size="sm" @click="goCulture">去文化天地</AppButton>
    </PageHeader>

    <NoPermission v-if="!auth.isLogin || forbidden" description="登录后才能查看自己的收藏。" />

    <ErrorState
      v-else-if="errorText"
      title="收藏列表加载失败"
      :message="errorText"
      @retry="refresh"
    />

    <LoadingState v-else-if="loading" title="正在读取我的收藏" />

    <div v-else-if="items.length === 0" class="card" data-testid="favorites-empty">
      <EmptyState
        title="还没有收藏任何文章"
        description="在文化详情页点「收藏」，文章就会出现在这里"
        icon="inbox"
      >
        <AppButton
          size="sm"
          variant="primary"
          data-testid="favorites-empty-action"
          @click="goCulture"
        >
          去看看文化文章
        </AppButton>
      </EmptyState>
    </div>

    <template v-else>
      <div class="grid" data-testid="favorites-list">
        <CultureArticleCard v-for="item in items" :key="item.id" :article="item" />
      </div>

      <p v-if="moreError" class="bad" data-testid="favorites-more-error">{{ moreError }}</p>
      <div class="more">
        <AppButton
          v-if="hasMore"
          size="sm"
          :disabled="loadingMore"
          data-testid="favorites-load-more"
          @click="loadMore"
        >
          {{ loadingMore ? "加载中…" : "加载更多" }}
        </AppButton>
        <span v-else class="muted" data-testid="favorites-end">已经到底了</span>
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
/**
 * 我的收藏（P12 / W7-R35）。
 *
 * 数据源：GET /api/culture/articles?favorited=me（服务端过滤 + 游标分页；排序仍按
 * pinned/published_at，不按收藏时间）。页面不再读取/展示本机快照 —— 换设备后收藏仍在。
 * favoriteCache 仅保留为详情页写入的离线快照（见 features/culture/favoriteCache.ts），
 * 不是列表的数据来源，也不再影响本页任何状态。
 *
 * 五态：加载（LoadingState）、错误（ErrorState + 重试）、无权限（未登录 / 403）、
 * 空（EmptyState + 去文化天地）、列表（长文本由 CultureArticleCard 的 title/省略承担）。
 */
import { onMounted } from "vue"
import { useRouter } from "vue-router"
import { useAuthStore } from "@/shared/stores/auth"
import { CultureArticleCard, useFavoriteArticles } from "@/features/culture"
import AppButton from "@/shared/ui/AppButton.vue"
import EmptyState from "@/shared/ui/states/EmptyState.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import LoadingState from "@/shared/ui/states/LoadingState.vue"
import NoPermission from "@/shared/ui/states/NoPermission.vue"
import PageHeader from "@/shared/ui/PageHeader.vue"

const crumbs = [{ label: "我的收藏" }]

const router = useRouter()
const auth = useAuthStore()

const {
  items,
  loading,
  loadingMore,
  errorText,
  moreError,
  forbidden,
  hasMore,
  load,
  refresh,
  loadMore,
} = useFavoriteArticles()

const goCulture = (): void => {
  void router.push("/culture")
}

onMounted(() => {
  if (!auth.isLogin) return
  void load()
})
</script>

<style scoped>
.grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}
.more {
  display: flex;
  justify-content: center;
  align-items: center;
  min-height: 40px;
}
.bad {
  margin: 0;
  color: var(--bad);
  font-size: 12px;
}
.muted {
  color: var(--ink-3);
  font-size: 12px;
}
@media (max-width: 1024px) {
  .grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
