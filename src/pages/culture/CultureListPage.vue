<template>
  <section class="page">
    <PageHeader :crumbs="crumbs">
      <AppButton v-if="isStaff" size="sm" data-testid="culture-review-link" @click="goReview">
        审核台
      </AppButton>
      <AppButton size="sm" data-testid="culture-honors-link" @click="goHonors"> 荣誉墙 </AppButton>
      <AppButton size="sm" variant="primary" data-testid="culture-create-link" @click="goCreate">
        我要投稿
      </AppButton>
    </PageHeader>

    <div class="card">
      <div class="card-b tabs-bar">
        <div class="seg-tabs" role="group" aria-label="文化栏目筛选">
          <button
            type="button"
            class="t"
            :class="{ on: category === '' }"
            data-testid="culture-tab-all"
            @click="selectCategory('')"
          >
            全部
          </button>
          <button
            v-for="item in CULTURE_ARTICLE_CATEGORIES"
            :key="item.value"
            type="button"
            class="t"
            :class="{ on: category === item.value }"
            :title="item.description"
            :data-testid="'culture-tab-' + item.value"
            @click="selectCategory(item.value)"
          >
            {{ item.label }}
          </button>
        </div>
        <span class="muted note">荣誉长文（HONOR）只在荣誉墙展示，不进入普通列表</span>
      </div>
    </div>

    <NoPermission v-if="forbidden" description="当前账号无权查看这个栏目。" />
    <LoadingState v-else-if="loading && items.length === 0" title="正在读取文化文章" />
    <ErrorState
      v-else-if="errorText"
      title="文化文章加载失败"
      :message="errorText"
      @retry="refresh"
    />
    <div v-else-if="items.length === 0" class="card" data-testid="culture-empty">
      <EmptyState title="这个栏目还没有文章" description="换个栏目看看，或者成为第一个投稿的人">
        <AppButton size="sm" variant="primary" @click="goCreate">去投稿</AppButton>
      </EmptyState>
    </div>

    <template v-else>
      <div class="grid" data-testid="culture-list">
        <CultureArticleCard v-for="item in items" :key="item.id" :article="item" />
      </div>

      <p v-if="moreError" class="bad" data-testid="culture-more-error">{{ moreError }}</p>
      <div class="more">
        <AppButton
          v-if="hasMore"
          size="sm"
          :disabled="loadingMore"
          data-testid="culture-load-more"
          @click="loadMore"
        >
          {{ loadingMore ? "加载中…" : "加载更多" }}
        </AppButton>
        <span v-else class="muted">已经到底了</span>
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
/**
 * 文化列表页（W5-09，/culture）。
 *
 * - 4 个普通栏目 Tab（HONOR 不在列表，放荣誉墙入口）；
 * - 置顶优先由服务端排序（pinned DESC, published_at DESC），前端不二次排序；
 * - 游标「加载更多」，不显示/猜测 total；五态齐全。
 */
import { computed, onMounted } from "vue"
import { useRouter } from "vue-router"
import { useAuthStore } from "@/shared/stores/auth"
import AppButton from "@/shared/ui/AppButton.vue"
import LoadingState from "@/shared/ui/states/LoadingState.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import EmptyState from "@/shared/ui/states/EmptyState.vue"
import NoPermission from "@/shared/ui/states/NoPermission.vue"
import {
  CULTURE_ARTICLE_CATEGORIES,
  CultureArticleCard,
  useCultureArticles,
  type CultureArticleCategory,
} from "@/features/culture"
import PageHeader from "@/shared/ui/PageHeader.vue"
import { useActivationRefresh } from "@/shared/utils/activationRefresh"

const crumbs = [{ label: "文化天地" }]

const router = useRouter()
const auth = useAuthStore()
const isStaff = computed(() => auth.isStaff)

const {
  category,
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
  applyCategory,
} = useCultureArticles()

const selectCategory = (value: CultureArticleCategory | ""): void => {
  void applyCategory(value)
}

const goCreate = (): void => {
  void router.push("/culture/new")
}

const goHonors = (): void => {
  void router.push("/culture/honors")
}

const goReview = (): void => {
  void router.push("/culture/review")
}

onMounted(() => {
  void load()
})

// 页面被 KeepAlive 缓存后，返回本页时后台刷新列表；已有内容保留，首次激活不重复请求
useActivationRefresh(refresh)
</script>

<style scoped>
.tabs-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.note {
  font-size: 12px;
  color: var(--ink-3);
}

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
