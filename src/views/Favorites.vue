<template>
  <div class="stack">
    <div class="strip favorites-toolbar">
      <div class="favorites-title">
        <b>我的收藏</b>
        <span class="muted">文化文章 · 收藏后在这里快速找回</span>
      </div>
      <div class="favorites-actions">
        <span class="muted num">共 {{ total }} 篇</span>
        <AppButton size="sm" @click="goCulture">去文化页</AppButton>
      </div>
    </div>

    <LoadingState
      v-if="loading && articles.length === 0"
      title="我的收藏"
      subtitle="正在加载收藏的文章"
    />

    <section v-else class="card">
      <div class="card-h">
        <div class="card-t">收藏的文章</div>
        <div class="card-s hide-640">按收藏时间倒序</div>
        <div class="r">
          <span v-if="loading" class="muted">加载中…</span>
        </div>
      </div>
      <div class="card-b">
        <ErrorState v-if="error" title="我的收藏加载失败" :message="error" @retry="loadFavorites" />
        <EmptyState
          v-else-if="!loading && articles.length === 0"
          icon="inbox"
          title="还没有收藏文化文章"
          description="在文化文章详情页点「收藏」，之后会出现在这里。"
        >
          <AppButton size="sm" variant="primary" @click="goCulture">去文化页看看</AppButton>
        </EmptyState>
        <div v-else class="culture-grid">
          <CultureCard v-for="article in articles" :key="article.id" :article="article">
            <template #actions>
              <AppButton
                size="sm"
                :disabled="removingId === article.id"
                @click="removeFavorite(article)"
              >
                {{ removingId === article.id ? "取消中…" : "取消收藏" }}
              </AppButton>
            </template>
          </CultureCard>
        </div>
        <div v-if="totalPages > 1" class="pager">
          <AppButton size="sm" :disabled="loading || page <= 1" @click="changePage(page - 1)">
            上一页
          </AppButton>
          <span class="muted num">第 {{ page }} / {{ totalPages }} 页</span>
          <AppButton
            size="sm"
            :disabled="loading || page >= totalPages"
            @click="changePage(page + 1)"
          >
            下一页
          </AppButton>
        </div>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
/** 我的收藏（文化文章，spec §9.4 / §11.2）：只列当前用户收藏的已发布文章，按收藏时间倒序。 */
import { computed, onMounted, ref } from "vue"
import { useRouter } from "vue-router"
import API, { type CultureArticleItemInfo } from "@/utils/api"
import Toast from "@/utils/toast"
import AppButton from "@/components/ui/AppButton.vue"
import EmptyState from "@/components/states/EmptyState.vue"
import ErrorState from "@/components/states/ErrorState.vue"
import LoadingState from "@/components/states/LoadingState.vue"
import CultureCard from "@/components/culture/CultureCard.vue"
import { emitCultureUpdated } from "@/utils/culture"

defineOptions({ name: "Favorites" })

const PAGE_SIZE = 8

const router = useRouter()
const articles = ref<CultureArticleItemInfo[]>([])
const total = ref(0)
const page = ref(1)
const loading = ref(false)
const error = ref("")
const removingId = ref(0)
const totalPages = computed(() => Math.max(1, Math.ceil(total.value / PAGE_SIZE)))

const loadFavorites = async () => {
  loading.value = true
  error.value = ""
  try {
    const response = await API.core.culture.favorites({ page: page.value, pageSize: PAGE_SIZE })
    if (!response.success) {
      error.value = response.message || "获取我的收藏失败"
      return
    }
    articles.value = response.data.list
    total.value = response.data.total
    page.value = response.data.page
  } finally {
    loading.value = false
  }
}

const changePage = (next: number) => {
  if (loading.value) return
  const target = Math.min(Math.max(1, next), totalPages.value)
  if (target === page.value) return
  page.value = target
  void loadFavorites()
}

const removeFavorite = async (article: CultureArticleItemInfo) => {
  if (removingId.value) return
  removingId.value = article.id
  try {
    const response = await API.core.culture.favorite(article.id)
    if (!response.success) {
      Toast.error(response.message || "取消收藏失败")
      return
    }
    Toast.success("已取消收藏")
    emitCultureUpdated()
    await loadFavorites()
  } finally {
    removingId.value = 0
  }
}

const goCulture = () => {
  void router.push("/culture")
}

onMounted(() => {
  void loadFavorites()
})
</script>

<style scoped>
/* 只写布局；颜色字号走公共类。 */
.favorites-toolbar {
  gap: 8px 16px;
  align-items: center;
}

.favorites-title {
  display: flex;
  align-items: baseline;
  gap: 8px;
  flex-wrap: wrap;
}

.favorites-title b {
  font-size: 14px;
  font-weight: var(--fw-bold);
  color: var(--ink);
}

.favorites-actions {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 8px;
}

.culture-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.pager {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 12px;
  padding-top: 12px;
}

@media (max-width: 1024px) {
  .culture-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 640px) {
  .favorites-actions {
    margin-left: 0;
  }
}
</style>
