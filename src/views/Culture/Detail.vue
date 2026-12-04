<template>
  <div class="stack">
    <div class="cd-top">
      <router-link class="link" to="/culture">← 文化</router-link>
    </div>

    <LoadingState v-if="loading" title="文化文章" subtitle="正在加载正文" />

    <div v-else-if="loadError" class="card">
      <div class="card-b">
        <ErrorState title="文章加载失败" :message="loadError" @retry="loadArticle" />
      </div>
    </div>

    <template v-else-if="article">
      <!-- 标题区：栏目 / 置顶 / 状态 / 标题 / 作者时间阅读 + 操作 -->
      <div class="cd-head culture-head">
        <div class="cd-info">
          <div class="cd-title">
            <span class="badge other category-badge">{{ categoryLabel }}</span>
            <span v-if="article.pinned" class="pin-badge">置顶</span>
            <span v-if="article.status !== 'published'" class="st" :class="statusClass">{{
              statusLabel
            }}</span>
            <span class="cd-name" :title="article.title">{{ article.title }}</span>
          </div>
          <div class="cd-meta">
            <span class="author">
              <span class="avatar author-avatar">
                <img v-if="article.authorAvatar" :src="article.authorAvatar" alt="" />
                <template v-else>{{ (authorName || "?").slice(0, 1) }}</template>
              </span>
              {{ authorName }}
            </span>
            <span>·</span>
            <span class="num">{{ publishedText }}</span>
            <span>·</span>
            <span class="num">{{ formatCultureCount(article.viewCount) }} 阅读</span>
            <span v-if="article.tags.length > 0" class="hide-640">·</span>
            <span v-for="tag in article.tags.slice(0, 4)" :key="tag" class="head-tag hide-640">{{
              tag
            }}</span>
          </div>
        </div>
        <div class="cd-right head-actions">
          <template v-if="article.canReview">
            <AppButton size="sm" variant="primary" @click="openReview(true)">通过</AppButton>
            <AppButton size="sm" variant="danger" @click="openReview(false)">驳回</AppButton>
          </template>
          <AppButton v-if="article.canEdit" size="sm" @click="goEdit">编辑</AppButton>
          <AppButton v-if="article.canDelete" size="sm" variant="danger" @click="deleteOpen = true">
            删除
          </AppButton>
        </div>
      </div>

      <div v-if="article.status === 'pending'" class="status-bar wait-bar">
        本文正在等待教师/助教/管理员审核，审核通过后才会公开显示。
      </div>
      <div v-else-if="article.status === 'rejected'" class="status-bar reject-bar">
        本文已被驳回{{
          article.rejectReason ? "：" + article.rejectReason : ""
        }}。修改后可重新提交审核。
        <router-link v-if="article.canEdit" class="link" :to="'/culture/' + article.id + '/edit'"
          >去修改 →</router-link
        >
      </div>
      <div v-else-if="isHonorArticle(article.category)" class="status-bar honor-bar">
        本篇是荣誉墙关联长文，可到
        <router-link class="link" to="/culture/honors">荣誉墙</router-link>
        查看对应获奖记录。
      </div>

      <div class="grid2">
        <!-- 正文 -->
        <div class="col">
          <section class="card article-card">
            <div v-if="article.coverUrl" class="article-cover">
              <img :src="article.coverUrl" :alt="article.title" />
            </div>
            <div class="card-b article-body">
              <MarkdownView
                :markdown="article.contentMd || ''"
                empty-text="这篇文章没有正文内容（可在编辑页补充 Markdown 正文）。"
              />
            </div>
          </section>
        </div>

        <!-- 右列：互动 + 文章信息 -->
        <div class="col">
          <section class="card">
            <div class="card-h">
              <div class="card-t">互动</div>
              <div class="card-s">点赞 / 收藏 / 分享</div>
            </div>
            <div class="card-b">
              <div class="action-row">
                <AppButton
                  v-if="article.status === 'published'"
                  size="sm"
                  :variant="article.liked ? 'primary' : 'default'"
                  :disabled="likeBusy"
                  @click="toggleLike"
                >
                  <font-awesome-icon icon="fa-solid fa-thumbs-up" aria-hidden="true" />
                  {{ article.liked ? "已赞" : "点赞" }}
                  <span class="num">{{ formatCultureCount(article.likeCount) }}</span>
                </AppButton>
                <AppButton
                  v-if="article.status === 'published'"
                  size="sm"
                  :variant="article.favorited ? 'primary' : 'default'"
                  :disabled="favoriteBusy"
                  @click="toggleFavorite"
                >
                  <font-awesome-icon icon="fa-solid fa-star" aria-hidden="true" />
                  {{ article.favorited ? "已收藏" : "收藏" }}
                  <span class="num">{{ formatCultureCount(article.favoriteCount) }}</span>
                </AppButton>
                <AppButton size="sm" :disabled="shareBusy" @click="copyShareLink">
                  {{ shareBusy ? "复制中…" : "复制链接" }}
                </AppButton>
              </div>
              <p v-if="article.status !== 'published'" class="note">
                未发布文章不支持点赞/收藏；审核通过并公开后互动才会生效。
              </p>
            </div>
          </section>

          <section class="card">
            <div class="card-h">
              <div class="card-t">文章信息</div>
            </div>
            <div class="card-b">
              <dl class="info-list">
                <div class="info-row">
                  <dt>栏目</dt>
                  <dd>{{ categoryLabel }}</dd>
                </div>
                <div class="info-row">
                  <dt>作者</dt>
                  <dd>{{ authorName }}</dd>
                </div>
                <div class="info-row">
                  <dt>发布时间</dt>
                  <dd class="num">{{ publishedText }}</dd>
                </div>
                <div v-if="article.updatedAt > 0" class="info-row">
                  <dt>更新时间</dt>
                  <dd class="num">{{ formatCultureDateTime(article.updatedAt) }}</dd>
                </div>
                <div class="info-row">
                  <dt>阅读 / 点赞</dt>
                  <dd class="num">
                    {{ formatCultureCount(article.viewCount) }} /
                    {{ formatCultureCount(article.likeCount) }}
                  </dd>
                </div>
                <div class="info-row">
                  <dt>收藏</dt>
                  <dd class="num">{{ formatCultureCount(article.favoriteCount) }}</dd>
                </div>
                <div class="info-row">
                  <dt>状态</dt>
                  <dd>
                    <span class="st" :class="statusClass">{{ statusLabel }}</span>
                  </dd>
                </div>
              </dl>
              <template v-if="article.tags.length > 0">
                <div class="sub-h">标签</div>
                <div class="tag-chips">
                  <span v-for="tag in article.tags" :key="tag" class="tag-chip" :title="tag">{{
                    tag
                  }}</span>
                </div>
              </template>
            </div>
          </section>
        </div>
      </div>
    </template>

    <!-- 删除确认 -->
    <AppModal
      :open="deleteOpen"
      title="删除文章？"
      subtitle="删除后不可恢复"
      @close="deleteOpen = false"
    >
      <p class="dlg-hint">
        将删除《{{ article?.title || "" }}》，同时清空该文章的点赞与收藏记录；此操作不可恢复。
      </p>
      <p v-if="deleteError" class="dlg-error">{{ deleteError }}</p>
      <template #footer>
        <AppButton size="sm" :disabled="deleting" @click="deleteOpen = false">取消</AppButton>
        <AppButton size="sm" variant="danger" :disabled="deleting" @click="submitDelete">
          {{ deleting ? "删除中…" : "确认删除" }}
        </AppButton>
      </template>
    </AppModal>

    <!-- 审核对话框 -->
    <AppModal
      :open="reviewOpen"
      :title="reviewApprove ? '通过审核？' : '驳回文章'"
      :subtitle="article ? article.title : ''"
      @close="closeReview"
    >
      <div class="dlg-form">
        <p v-if="reviewApprove" class="dlg-hint">
          通过后文章立即公开，作者会看到「已发布」状态；置顶需到编辑页由教师/管理员单独设置。
        </p>
        <label v-else class="fld">
          <span>驳回理由 <em class="req">*</em>（≤500 字，会展示给作者）</span>
          <textarea
            v-model="reviewReason"
            class="inp dlg-textarea"
            rows="3"
            maxlength="500"
            placeholder="例如：内容与栏目不符 / 请补充题解思路后重新提交"
          ></textarea>
        </label>
        <p v-if="reviewError" class="dlg-error">{{ reviewError }}</p>
      </div>
      <template #footer>
        <AppButton size="sm" :disabled="reviewing" @click="closeReview">取消</AppButton>
        <AppButton
          size="sm"
          :variant="reviewApprove ? 'primary' : 'danger'"
          :disabled="reviewing"
          @click="submitReview"
        >
          {{ reviewing ? "提交中…" : reviewApprove ? "确认通过" : "确认驳回" }}
        </AppButton>
      </template>
    </AppModal>
  </div>
</template>

<script setup lang="ts">
/**
 * 文化文章详情（spec §9）：Markdown 安全渲染、点赞/收藏 toggle、复制链接分享、阅读数，
 * 作者/教师/管理员可编辑删除，教师/助教/管理员可在详情页直接审核待审文章；
 * 荣誉长文（category=honor）提示到荣誉墙查看关联记录。
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue"
import { useRoute, useRouter } from "vue-router"
import API, { type CultureArticleDetailInfo } from "@/utils/api"
import Toast from "@/utils/toast"
import AppButton from "@/components/ui/AppButton.vue"
import AppModal from "@/components/ui/AppModal.vue"
import ErrorState from "@/components/states/ErrorState.vue"
import LoadingState from "@/components/states/LoadingState.vue"
import MarkdownView from "@/components/culture/MarkdownView.vue"
import {
  cultureCategoryLabel,
  cultureShareUrl,
  cultureStatusClass,
  cultureStatusLabel,
  emitCultureUpdated,
  formatCultureCount,
  formatCultureDateTime,
  isHonorArticle,
} from "@/utils/culture"

defineOptions({ name: "CultureDetail" })

const route = useRoute()
const router = useRouter()

const articleId = computed(() => Number(route.params.id) || 0)
const loading = ref(true)
const loadError = ref("")
const article = ref<CultureArticleDetailInfo | null>(null)

const likeBusy = ref(false)
const favoriteBusy = ref(false)
const shareBusy = ref(false)

const deleteOpen = ref(false)
const deleting = ref(false)
const deleteError = ref("")

const reviewOpen = ref(false)
const reviewApprove = ref(true)
const reviewReason = ref("")
const reviewing = ref(false)
const reviewError = ref("")

const categoryLabel = computed(() => cultureCategoryLabel(article.value?.category))
const statusLabel = computed(() => cultureStatusLabel(article.value?.status))
const statusClass = computed(() => cultureStatusClass(article.value?.status))
const authorName = computed(() => String(article.value?.authorName || "").trim() || "匿名作者")
const publishedText = computed(() =>
  formatCultureDateTime(article.value?.publishedAt || article.value?.createdAt),
)
const loadArticle = async () => {
  if (!articleId.value) {
    loadError.value = "文章 ID 无效"
    loading.value = false
    return
  }
  loading.value = true
  loadError.value = ""
  try {
    const response = await API.core.culture.article(articleId.value)
    if (!response.success) {
      article.value = null
      loadError.value = response.message || "获取文章失败"
      return
    }
    article.value = response.data
  } finally {
    loading.value = false
  }
}

const toggleLike = async () => {
  if (likeBusy.value || !article.value || article.value.status !== "published") return
  likeBusy.value = true
  try {
    const response = await API.core.culture.like(article.value.id)
    if (!response.success) {
      Toast.error(response.message || "点赞失败")
      return
    }
    article.value = {
      ...article.value,
      liked: response.data.liked,
      likeCount: response.data.likeCount,
    }
  } finally {
    likeBusy.value = false
  }
}

const toggleFavorite = async () => {
  if (favoriteBusy.value || !article.value || article.value.status !== "published") return
  favoriteBusy.value = true
  try {
    const response = await API.core.culture.favorite(article.value.id)
    if (!response.success) {
      Toast.error(response.message || "收藏失败")
      return
    }
    article.value = {
      ...article.value,
      favorited: response.data.favorited,
      favoriteCount: response.data.favoriteCount,
    }
    emitCultureUpdated()
    Toast.success(response.data.favorited ? "已加入我的收藏" : "已取消收藏")
  } finally {
    favoriteBusy.value = false
  }
}

/** 复制分享链接（navigator.clipboard 不可用时回退 execCommand） */
const copyShareLink = async () => {
  if (!article.value || shareBusy.value) return
  shareBusy.value = true
  const url = cultureShareUrl(article.value.id)
  try {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(url)
    } else if (typeof document !== "undefined") {
      const textarea = document.createElement("textarea")
      textarea.value = url
      textarea.style.position = "fixed"
      textarea.style.opacity = "0"
      document.body.appendChild(textarea)
      textarea.select()
      document.execCommand("copy")
      document.body.removeChild(textarea)
    } else {
      throw new Error("当前环境不支持复制")
    }
    Toast.success("文章链接已复制")
  } catch {
    Toast.error("复制失败，请手动复制地址栏链接")
  } finally {
    shareBusy.value = false
  }
}

const goEdit = () => {
  if (!article.value) return
  void router.push("/culture/" + article.value.id + "/edit")
}

const submitDelete = async () => {
  if (!article.value || deleting.value) return
  deleting.value = true
  deleteError.value = ""
  try {
    const response = await API.core.culture.remove(article.value.id)
    if (!response.success) {
      deleteError.value = response.message || "删除文章失败"
      return
    }
    Toast.success("文章已删除")
    deleteOpen.value = false
    emitCultureUpdated()
    void router.replace("/culture")
  } finally {
    deleting.value = false
  }
}

const openReview = (approve: boolean) => {
  reviewApprove.value = approve
  reviewReason.value = ""
  reviewError.value = ""
  reviewOpen.value = true
}

const closeReview = () => {
  if (reviewing.value) return
  reviewOpen.value = false
}

const submitReview = async () => {
  if (!article.value || reviewing.value) return
  if (!reviewApprove.value && !reviewReason.value.trim()) {
    reviewError.value = "驳回必须填写理由"
    return
  }
  reviewing.value = true
  reviewError.value = ""
  try {
    const response = await API.core.culture.review({
      id: article.value.id,
      approve: reviewApprove.value,
      reason: reviewApprove.value ? "" : reviewReason.value.trim(),
    })
    if (!response.success) {
      reviewError.value = response.message || "审核失败"
      return
    }
    Toast.success(reviewApprove.value ? "已通过并发布" : "已驳回")
    reviewOpen.value = false
    emitCultureUpdated()
    await loadArticle()
  } finally {
    reviewing.value = false
  }
}

onMounted(() => {
  void loadArticle()
})

watch(
  () => route.params.id,
  () => {
    article.value = null
    void loadArticle()
  },
)
</script>

<style scoped>
/* 只写布局：标题区 / 正文卡 / 互动与信息；颜色字号走公共类。 */
.culture-head {
  flex-wrap: wrap;
  gap: 12px;
}

.category-badge {
  flex: none;
}

.pin-badge {
  flex: none;
  height: 20px;
  line-height: 20px;
  padding: 0 8px;
  border-radius: var(--r-pill);
  background: var(--warn);
  color: #fff;
  font-size: 10px;
  font-weight: var(--fw-bold);
}

.head-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  justify-content: flex-end;
}

.author {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.author-avatar {
  width: 22px;
  height: 22px;
  font-size: 10px;
}

.head-tag {
  font-size: 11px;
  color: var(--ink-3);
  border: 1px solid var(--line-soft);
  border-radius: var(--r-pill);
  padding: 0 6px;
  line-height: 16px;
}

.status-bar {
  padding: 8px 16px;
  border: 1px solid var(--line);
  border-radius: var(--r-card);
  font-size: 12px;
  line-height: 1.7;
  background: var(--card-2);
  color: var(--ink-2);
}

.wait-bar {
  border-left: 2px solid var(--warn);
}

.reject-bar {
  border-left: 2px solid var(--bad);
}

.honor-bar {
  border-left: 2px solid var(--warn);
}

.article-card {
  overflow: hidden;
}

.article-cover {
  height: 320px;
  overflow: hidden;
  background: var(--card-2);
}

.article-cover img {
  display: block;
  width: 100%;
  height: 320px;
  object-fit: cover;
}

.article-body {
  padding: 16px;
}

.action-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.info-list {
  margin: 0;
  padding: 4px 0;
}

.info-row {
  display: flex;
  align-items: baseline;
  gap: 12px;
  padding: 4px 0;
  font-size: 12px;
  line-height: 18px;
}

.info-row dt {
  width: 72px;
  flex: none;
  color: var(--ink-3);
}

.info-row dd {
  margin: 0;
  min-width: 0;
  color: var(--ink-2);
  overflow-wrap: anywhere;
}

.sub-h {
  font-size: 12px;
  font-weight: var(--fw-medium);
  color: var(--ink-2);
  padding: 12px 0 4px;
}

.tag-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.tag-chip {
  max-width: 180px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 11px;
  color: var(--ink-3);
  border: 1px solid var(--line-soft);
  border-radius: var(--r-pill);
  padding: 0 8px;
  line-height: 18px;
}

.dlg-form {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.dlg-hint {
  margin: 0;
  line-height: 1.7;
}

.dlg-textarea {
  height: auto;
  min-height: 72px;
  padding: 8px 12px;
  resize: vertical;
  line-height: 1.6;
}

.dlg-error {
  margin: 0;
  color: var(--bad);
  font-size: 12px;
  line-height: 18px;
}

.req {
  color: var(--bad);
  font-style: normal;
}

@media (max-width: 640px) {
  .head-actions {
    width: 100%;
    justify-content: flex-start;
  }

  .article-cover,
  .article-cover img {
    height: 200px;
  }
}
</style>
