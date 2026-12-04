<template>
  <div class="stack">
    <div class="cd-top">
      <router-link class="link" to="/culture">← 文化</router-link>
    </div>

    <div class="strip review-toolbar">
      <div class="seg-tabs" role="tablist" aria-label="审核状态">
        <button
          v-for="tab in STATUS_TABS"
          :key="tab.key"
          type="button"
          class="t"
          :class="{ on: status === tab.key }"
          @click="switchStatus(tab.key)"
        >
          {{ tab.label }}
        </button>
      </div>
      <div class="review-summary">
        <span v-if="pendingBadge > 0" class="badge wait">{{ pendingBadge }} 篇待审</span>
        <span class="muted num">共 {{ total }} 篇</span>
      </div>
    </div>

    <LoadingState
      v-if="loading && articles.length === 0"
      title="文化审核"
      subtitle="正在加载待审内容"
    />

    <section v-else class="card">
      <div class="card-h">
        <div class="card-t">文化审核</div>
        <div class="card-s hide-640">通过 / 驳回（驳回必填理由） · 仅教师/助教/管理员可见</div>
        <div class="r">
          <span class="muted num">{{ statusLabel }}</span>
        </div>
      </div>
      <div class="card-b">
        <ErrorState v-if="error" title="审核列表加载失败" :message="error" @retry="loadList" />
        <EmptyState
          v-else-if="!loading && articles.length === 0"
          icon="trophy"
          :title="status === 'pending' ? '没有待审核内容' : '这个状态下没有文章'"
          description="学生投稿后会出现在「待审」；通过/驳回后可切换其他状态查看。"
        >
          <AppButton size="sm" @click="switchStatus('all')">查看全部</AppButton>
        </EmptyState>
        <div v-else class="culture-grid">
          <CultureCard v-for="article in articles" :key="article.id" :article="article" show-status>
            <template #actions>
              <AppButton size="sm" @click="openDetail(article)">查看</AppButton>
              <template v-if="article.status === 'pending'">
                <AppButton size="sm" variant="primary" @click="openReview(article, true)">
                  通过
                </AppButton>
                <AppButton size="sm" variant="danger" @click="openReview(article, false)">
                  驳回
                </AppButton>
              </template>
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

    <!-- 审核对话框 -->
    <AppModal
      :open="reviewOpen"
      :title="reviewApprove ? '通过审核？' : '驳回文章'"
      :subtitle="reviewTarget?.title || ''"
      @close="closeReview"
    >
      <div class="dlg-form">
        <p v-if="reviewApprove" class="dlg-hint">
          通过后文章立即公开；如需置顶，请文章作者或教师/管理员到编辑页设置（最多 3 篇）。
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
 * 文化审核队列（spec §9.2 / §11.2）：仅教师/助教/管理员（路由 teacherGuard + 后端 403）。
 * 默认看待审；支持通过 / 驳回（驳回必填理由），审核后广播 CULTURE_UPDATED_EVENT 刷新侧栏红点。
 */
import { computed, onBeforeUnmount, onMounted, ref } from "vue"
import { useRouter } from "vue-router"
import API, { type CultureArticleItemInfo, type CultureStatus } from "@/utils/api"
import Toast from "@/utils/toast"
import AppButton from "@/components/ui/AppButton.vue"
import AppModal from "@/components/ui/AppModal.vue"
import EmptyState from "@/components/states/EmptyState.vue"
import ErrorState from "@/components/states/ErrorState.vue"
import LoadingState from "@/components/states/LoadingState.vue"
import CultureCard from "@/components/culture/CultureCard.vue"
import { cultureStatusLabel, emitCultureUpdated, onCultureUpdated } from "@/utils/culture"

defineOptions({ name: "CultureReview" })

type ReviewStatus = CultureStatus | "all"

const PAGE_SIZE = 8
const STATUS_TABS: Array<{ key: ReviewStatus; label: string }> = [
  { key: "pending", label: "待审核" },
  { key: "published", label: "已通过" },
  { key: "rejected", label: "已驳回" },
  { key: "all", label: "全部" },
]

const router = useRouter()

const status = ref<ReviewStatus>("pending")
const articles = ref<CultureArticleItemInfo[]>([])
const total = ref(0)
const page = ref(1)
const loading = ref(false)
const error = ref("")
const pendingBadge = ref(0)

const totalPages = computed(() => Math.max(1, Math.ceil(total.value / PAGE_SIZE)))
const statusLabel = computed(
  () => STATUS_TABS.find((tab) => tab.key === status.value)?.label || "全部",
)

const reviewOpen = ref(false)
const reviewApprove = ref(true)
const reviewReason = ref("")
const reviewTarget = ref<CultureArticleItemInfo | null>(null)
const reviewing = ref(false)
const reviewError = ref("")

const loadList = async () => {
  loading.value = true
  error.value = ""
  try {
    const response = await API.core.culture.reviewList({
      status: status.value,
      page: page.value,
      pageSize: PAGE_SIZE,
    })
    if (!response.success) {
      error.value = response.message || "获取审核列表失败"
      return
    }
    articles.value = response.data.list
    total.value = response.data.total
    page.value = response.data.page
  } finally {
    loading.value = false
  }
}

const loadBadge = async () => {
  const response = await API.core.culture.badge()
  if (response.success) pendingBadge.value = Math.max(0, Number(response.data.count) || 0)
}

const switchStatus = (next: ReviewStatus) => {
  if (status.value === next) return
  status.value = next
  page.value = 1
  void loadList()
}

const changePage = (next: number) => {
  if (loading.value) return
  const target = Math.min(Math.max(1, next), totalPages.value)
  if (target === page.value) return
  page.value = target
  void loadList()
}

const openDetail = (article: CultureArticleItemInfo) => {
  void router.push("/culture/" + article.id)
}

const openReview = (article: CultureArticleItemInfo, approve: boolean) => {
  reviewTarget.value = article
  reviewApprove.value = approve
  reviewReason.value = ""
  reviewError.value = ""
  reviewOpen.value = true
}

const closeReview = () => {
  if (reviewing.value) return
  reviewOpen.value = false
  reviewTarget.value = null
}

const submitReview = async () => {
  if (!reviewTarget.value || reviewing.value) return
  if (!reviewApprove.value && !reviewReason.value.trim()) {
    reviewError.value = "驳回必须填写理由"
    return
  }
  reviewing.value = true
  reviewError.value = ""
  try {
    const response = await API.core.culture.review({
      id: reviewTarget.value.id,
      approve: reviewApprove.value,
      reason: reviewApprove.value ? "" : reviewReason.value.trim(),
    })
    if (!response.success) {
      reviewError.value = response.message || "审核失败"
      return
    }
    Toast.success(reviewApprove.value ? "已通过并发布" : "已驳回")
    reviewOpen.value = false
    reviewTarget.value = null
    emitCultureUpdated()
    await Promise.all([loadList(), loadBadge()])
  } finally {
    reviewing.value = false
  }
}

let stopCultureUpdatedListener: (() => void) | null = null

onMounted(async () => {
  await Promise.all([loadList(), loadBadge()])
  stopCultureUpdatedListener = onCultureUpdated(() => {
    void loadBadge()
  })
})

onBeforeUnmount(() => {
  stopCultureUpdatedListener?.()
  stopCultureUpdatedListener = null
})
</script>

<style scoped>
/* 只写布局；颜色字号走公共类。 */
.review-toolbar {
  gap: 8px 16px;
  align-items: center;
}

.review-summary {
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

@media (max-width: 1024px) {
  .culture-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 640px) {
  .review-summary {
    margin-left: 0;
  }
}
</style>
