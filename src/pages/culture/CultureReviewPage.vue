<template>
  <section class="page">
    <PageHeader :crumbs="crumbs">
      <AppButton size="sm" :disabled="loading" @click="refresh">刷新</AppButton>
      <AppButton size="sm" @click="goList">文化天地</AppButton>
    </PageHeader>

    <p v-if="notice" class="notice" data-testid="review-notice">{{ notice }}</p>

    <div v-if="adminMode" class="card">
      <div class="card-b toolbar">
        <div class="seg-tabs" role="tablist" aria-label="文章状态">
          <button
            v-for="tab in ADMIN_STATUS_TABS"
            :key="tab.value"
            class="t"
            :class="{ on: status === tab.value }"
            type="button"
            role="tab"
            :aria-selected="status === tab.value"
            :data-testid="'review-tab-' + tab.value.toLowerCase()"
            @click="setStatus(tab.value)"
          >
            {{ tab.label }}
          </button>
        </div>
        <span class="muted">任何状态的文章都可以删除（不可恢复，需输入标题确认）。</span>
      </div>
    </div>

    <NoPermission v-if="forbidden" description="只有助教 / 教师 / 管理员可以审核投稿。" />
    <LoadingState v-else-if="loading" :title="adminMode ? '正在读取文章' : '正在读取待审投稿'" />
    <ErrorState
      v-else-if="errorText"
      :title="adminMode ? '文章列表加载失败' : '待审列表加载失败'"
      :message="errorText"
      @retry="refresh"
    />
    <div v-else-if="items.length === 0" class="card" data-testid="review-empty">
      <EmptyState :title="emptyTitle" :description="emptyDescription">
        <AppButton size="sm" @click="refresh">刷新</AppButton>
      </EmptyState>
    </div>

    <template v-else>
      <div class="card">
        <div class="card-h">
          <div class="card-t">{{ listTitle }}</div>
          <div class="card-s">共 {{ items.length }} 篇</div>
        </div>
        <div class="list" data-testid="review-list">
          <article v-for="item in items" :key="item.id" class="review-row" data-testid="review-row">
            <div class="main">
              <div class="tops">
                <span class="st none">{{ cultureCategoryLabel(item.category) }}</span>
                <span
                  class="st"
                  :class="cultureStatusTone(item.status)"
                  data-testid="review-row-status"
                >
                  {{ cultureStatusLabel(item.status) }}
                </span>
              </div>
              <h3 class="title">
                <RouterLink class="title-link" :to="cultureArticlePath(item.id)">
                  {{ item.title }}
                </RouterLink>
              </h3>
              <p class="summary">{{ cultureArticleSummary(item.summary) }}</p>
              <p class="meta">
                <span class="author" :title="item.author_name">{{ item.author_name }}</span>
                <span>·</span>
                <span class="num">{{ updatedText(item) }}</span>
                <template v-if="item.tags.length > 0">
                  <span>·</span>
                  <span class="tags-text">{{ item.tags.join(" / ") }}</span>
                </template>
              </p>
            </div>
            <div class="row-acts">
              <template v-if="item.status === 'PENDING'">
                <AppButton
                  size="sm"
                  variant="primary"
                  :disabled="submittingId === item.id"
                  :data-testid="'review-approve-' + item.id"
                  @click="openReview(item, 'approve')"
                >
                  通过
                </AppButton>
                <AppButton
                  size="sm"
                  variant="danger"
                  :disabled="submittingId === item.id"
                  :data-testid="'review-reject-' + item.id"
                  @click="openReview(item, 'reject')"
                >
                  驳回
                </AppButton>
              </template>
              <AppButton
                size="sm"
                variant="danger"
                :disabled="deleting"
                :data-testid="'review-delete-' + item.id"
                @click="openDelete(item)"
              >
                删除
              </AppButton>
            </div>
          </article>
        </div>
      </div>

      <p v-if="moreError" class="bad" data-testid="review-more-error">{{ moreError }}</p>
      <div class="more">
        <AppButton
          v-if="hasMore"
          size="sm"
          :disabled="loadingMore"
          data-testid="review-load-more"
          @click="loadMore"
        >
          {{ loadingMore ? "加载中…" : "加载更多" }}
        </AppButton>
        <span v-else class="muted">已经到底了</span>
      </div>
    </template>

    <CultureReviewDialog
      :open="dialogOpen"
      :article-title="active?.title ?? ''"
      :mode="mode"
      :submitting="submitting"
      :server-error="dialogError"
      @close="closeDialog"
      @submit="submitReview"
    />

    <CultureDeleteDialog
      :open="deleteOpen"
      :article="deleteTarget"
      :submit-handler="submitDelete"
      @close="deleteOpen = false"
      @deleted="onDeleted"
    />
  </section>
</template>

<script setup lang="ts">
/**
 * 文化审核台 / 后台文章管理（/culture/review 与 /dashboard/culture，requiresRole=staff）。
 *
 * - 默认（审核台）只查 status=PENDING（学生传非 PUBLISHED 会 403，故本页仅 staff 可达）；
 * - adminMode（后台）额外给状态 Tab：待审核 / 已发布 / 已驳回，任一状态都能删除；
 * - 通过 → PATCH {status: PUBLISHED}；驳回 → PATCH {status: REJECTED, reject_reason}；
 * - 删除 → DELETE + confirm_title（硬删除，不可恢复；重复删 404 视作「已经没了」）；
 * - 操作成功后把条目从队列移除并给一条可见提示；403 走 NoPermission 五态。
 */
import { computed, onMounted, ref } from "vue"
import { RouterLink, useRouter } from "vue-router"
import { problemMessage } from "@/shared/api/problem"
import { toast } from "@/shared/utils/toast"
import AppButton from "@/shared/ui/AppButton.vue"
import LoadingState from "@/shared/ui/states/LoadingState.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import EmptyState from "@/shared/ui/states/EmptyState.vue"
import NoPermission from "@/shared/ui/states/NoPermission.vue"
import {
  CultureDeleteDialog,
  CultureReviewDialog,
  cultureArticlePath,
  cultureArticleSummary,
  cultureCategoryLabel,
  cultureStatusLabel,
  cultureStatusTone,
  deleteCultureArticle,
  formatCultureDateTime,
  updateCultureArticle,
  useCultureArticles,
  type CultureArticle,
  type CultureArticleListStatus,
  type CultureRemoveResult,
  type CultureReviewStatus,
} from "@/features/culture"
import PageHeader from "@/shared/ui/PageHeader.vue"

const props = withDefaults(
  defineProps<{
    /** 后台管理视图：给状态 Tab，并且任何状态的文章都能删 */
    adminMode?: boolean
  }>(),
  { adminMode: false },
)

const crumbs = computed(() => [{ label: props.adminMode ? "文化文章管理" : "文化审核台" }])

const router = useRouter()

const {
  status,
  items,
  loading,
  loadingMore,
  errorText,
  moreError,
  forbidden,
  hasMore,
  refresh,
  loadMore,
  removeItem,
} = useCultureArticles({ status: "PENDING" })

const dialogOpen = ref(false)
const mode = ref<"approve" | "reject">("approve")
const active = ref<CultureArticle | null>(null)
const submitting = ref(false)
const submittingId = ref("")
const dialogError = ref("")
const notice = ref("")

const updatedText = (item: CultureArticle): string => formatCultureDateTime(item.updated_at)

const openReview = (item: CultureArticle, nextMode: "approve" | "reject"): void => {
  active.value = item
  mode.value = nextMode
  dialogError.value = ""
  dialogOpen.value = true
}

const closeDialog = (): void => {
  if (submitting.value) return
  dialogOpen.value = false
}

const submitReview = async (payload: {
  status: CultureReviewStatus
  rejectReason: string
}): Promise<void> => {
  const current = active.value
  if (!current || submitting.value) return
  submitting.value = true
  submittingId.value = current.id
  dialogError.value = ""
  const body =
    payload.status === "REJECTED"
      ? { status: payload.status, reject_reason: payload.rejectReason.trim() }
      : { status: payload.status }
  const result = await updateCultureArticle(current.id, body)
  submitting.value = false
  submittingId.value = ""
  if (result.problem) {
    dialogError.value = problemMessage(result.problem)
    return
  }
  removeItem(current.id)
  dialogOpen.value = false
  notice.value =
    payload.status === "PUBLISHED"
      ? "已通过《" + current.title + "》并发布"
      : "已驳回《" + current.title + "》"
  toast.success(notice.value)
}

/* ---- 后台状态 Tab ---- */
const ADMIN_STATUS_TABS: Array<{ value: CultureArticleListStatus; label: string }> = [
  { value: "PENDING", label: "待审核" },
  { value: "PUBLISHED", label: "已发布" },
  { value: "REJECTED", label: "已驳回" },
]

const setStatus = async (next: CultureArticleListStatus): Promise<void> => {
  if (status.value === next) return
  status.value = next
  notice.value = ""
  await refresh()
}

const listTitle = computed(() => {
  if (!props.adminMode) return "待审核"
  return ADMIN_STATUS_TABS.find((tab) => tab.value === status.value)?.label ?? "文章"
})

const emptyTitle = computed(() => (props.adminMode ? "这个状态下没有文章" : "暂无待审核投稿"))

const emptyDescription = computed(() =>
  props.adminMode
    ? "换个状态看看；学生提交后，待审核的文章会出现在「待审核」里"
    : "学生提交后，这里会出现待审文章",
)

const goList = (): void => {
  void router.push("/culture")
}

/* ---- 删除（硬删除，二次确认输入标题） ---- */
const deleteOpen = ref(false)
const deleteTarget = ref<CultureArticle | null>(null)
const deleting = ref(false)

const openDelete = (item: CultureArticle): void => {
  deleteTarget.value = item
  deleteOpen.value = true
}

const submitDelete = async (confirmTitle: string): Promise<CultureRemoveResult> => {
  const target = deleteTarget.value
  if (!target) return { removed: false, alreadyDeleted: false, message: "文章不存在" }
  deleting.value = true
  const result = await deleteCultureArticle(target.id, confirmTitle)
  deleting.value = false
  if (result.problem) {
    // 重复删 / 别人先删：这篇已经不在库里了，按「已删除」处理，不报失败
    if (result.problem.status === 404) return { removed: true, alreadyDeleted: true, message: "" }
    return {
      removed: false,
      alreadyDeleted: false,
      message: problemMessage(result.problem),
    }
  }
  return { removed: true, alreadyDeleted: false, message: "" }
}

const onDeleted = (alreadyDeleted: boolean): void => {
  const target = deleteTarget.value
  deleteOpen.value = false
  if (target) removeItem(target.id)
  deleteTarget.value = null
  notice.value = alreadyDeleted ? "这篇文章已经被删除了" : "已删除《" + (target?.title ?? "") + "》"
  toast.success(notice.value)
}

onMounted(() => {
  void refresh()
})
</script>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: 16px;
  max-width: 1040px;
}

.notice {
  margin: 0;
  padding: 8px 12px;
  border: 1px solid var(--line);
  border-radius: var(--r-ctl);
  background: var(--card);
  color: var(--ok);
  font-size: 12px;
}

.toolbar {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  padding-top: 12px;
}

.list {
  display: flex;
  flex-direction: column;
}

.review-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding: 12px 16px;
  border-top: 1px solid var(--line-soft);
  min-width: 0;
}

.review-row:first-child {
  border-top: 0;
}

.main {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  flex: 1;
}

.tops {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.title {
  margin: 0;
  font-size: 14px;
  line-height: 20px;
  font-weight: var(--fw-bold);
  min-width: 0;
}

.title-link {
  color: var(--ink);
  text-decoration: none;
  overflow-wrap: anywhere;
}

.title-link:hover {
  color: var(--accent);
}

.summary {
  margin: 0;
  font-size: 12px;
  line-height: 18px;
  color: var(--ink-3);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  overflow-wrap: anywhere;
}

.meta {
  margin: 0;
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  font-size: 12px;
  color: var(--ink-3);
}

.author {
  max-width: 120px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--ink-2);
}

.tags-text {
  color: var(--ink-2);
  overflow-wrap: anywhere;
}

.row-acts {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: none;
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

@media (max-width: 640px) {
  .review-row {
    flex-direction: column;
    gap: 8px;
  }

  .row-acts {
    align-self: flex-end;
  }
}
</style>
