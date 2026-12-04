<template>
  <div class="stack">
    <!-- 顶部工具条：5 栏目 Tab + 审核 / 我的投稿 / 投稿发布 -->
    <div class="strip culture-toolbar">
      <div class="seg-tabs culture-tabs" role="tablist" aria-label="文化栏目">
        <button
          v-for="category in CULTURE_CATEGORIES"
          :key="category.key"
          type="button"
          class="t"
          :class="{ on: activeTab === category.key }"
          @click="switchTab(category.key)"
        >
          {{ category.label }}
        </button>
      </div>
      <div class="culture-toolbar-actions">
        <template v-if="isStaff">
          <span v-if="reviewBadge > 0" class="badge wait culture-badge">{{ reviewBadge }}</span>
          <AppButton size="sm" @click="goReview">审核</AppButton>
        </template>
        <AppButton size="sm" :disabled="loadingMine && mineMode" @click="toggleMine">
          {{ mineMode ? "返回栏目" : "我的投稿" }}
        </AppButton>
        <AppButton size="sm" variant="primary" @click="goCreate">
          {{ isStaff ? "发布内容" : "投稿" }}
        </AppButton>
      </div>
    </div>

    <!-- 普通栏目列表 -->
    <section v-if="!honorTab && !mineMode" class="card">
      <div class="card-h">
        <div class="card-t">{{ currentCategory.label }}</div>
        <div class="card-s hide-640">{{ currentCategory.description }}</div>
        <div class="r">
          <span v-if="listLoading" class="muted">加载中…</span>
          <span v-else class="muted num">共 {{ total }} 篇</span>
        </div>
      </div>
      <div class="card-b">
        <ErrorState
          v-if="listError"
          title="文化栏目加载失败"
          :message="listError"
          @retry="loadCategory"
        />
        <EmptyState
          v-else-if="!listLoading && articles.length === 0"
          icon="inbox"
          :title="'还没有' + currentCategory.label + '内容'"
          :description="
            isStaff
              ? '发布第一篇文章，或等待同学们投稿审核通过后显示在这里。'
              : '可以投稿分享你的题解/心得，审核通过后会显示在这里。'
          "
        >
          <AppButton size="sm" variant="primary" @click="goCreate">{{
            isStaff ? "发布内容" : "去投稿"
          }}</AppButton>
        </EmptyState>
        <div v-else class="culture-grid" :class="{ 'is-loading': listLoading }">
          <CultureCard v-for="article in articles" :key="article.id" :article="article" />
        </div>
        <div v-if="totalPages > 1" class="pager">
          <AppButton size="sm" :disabled="listLoading || page <= 1" @click="changePage(page - 1)">
            上一页
          </AppButton>
          <span class="muted num">第 {{ page }} / {{ totalPages }} 页</span>
          <AppButton
            size="sm"
            :disabled="listLoading || page >= totalPages"
            @click="changePage(page + 1)"
          >
            下一页
          </AppButton>
        </div>
      </div>
    </section>

    <!-- 荣誉墙 Tab（结构化记录；完整管理见 /culture/honors） -->
    <section v-else-if="honorTab" class="card">
      <div class="card-h">
        <div class="card-t">荣誉墙</div>
        <div class="card-s hide-640">国家级 / 省级 / 校级 / 社团获奖记录</div>
        <div class="r">
          <router-link class="link" to="/culture/honors">查看完整荣誉墙 →</router-link>
        </div>
      </div>
      <div class="card-b">
        <ErrorState
          v-if="honorLoading && honors.length === 0"
          title="荣誉墙加载失败"
          :message="honorError"
          @retry="loadHonors"
        />
        <EmptyState
          v-else-if="!honorLoading && honors.length === 0"
          icon="trophy"
          title="还没有荣誉记录"
          description="比赛获奖后，由教师/管理员在荣誉墙登记。"
        />
        <div v-else class="honor-grid">
          <HonorCard
            v-for="honor in honors"
            :key="honor.id"
            :honor="honor"
            @preview-certificate="openCertificate"
          />
        </div>
      </div>
    </section>

    <!-- 我的投稿（含待审/驳回，学生看审核进度与驳回理由） -->
    <section v-else class="card">
      <div class="card-h">
        <div class="card-t">我的投稿</div>
        <div class="card-s hide-640">待审 / 已通过 / 已驳回（已驳回会显示原因）</div>
        <div class="r">
          <span class="muted num">共 {{ mineTotal }} 篇</span>
        </div>
      </div>
      <div class="card-b">
        <div class="mine-tabs">
          <div class="seg-tabs" role="tablist" aria-label="投稿状态">
            <button
              v-for="status in MINE_STATUS_TABS"
              :key="status.key"
              type="button"
              class="t"
              :class="{ on: mineStatus === status.key }"
              @click="switchMineStatus(status.key)"
            >
              {{ status.label }}
            </button>
          </div>
        </div>
        <ErrorState
          v-if="mineError"
          title="我的投稿加载失败"
          :message="mineError"
          @retry="loadMine"
        />
        <EmptyState
          v-else-if="!loadingMine && mineArticles.length === 0"
          icon="inbox"
          :title="mineStatus === 'all' ? '还没有投过稿' : '这个状态下没有文章'"
          description="投稿后可以在这里查看审核进度；被驳回时能看到原因并修改后重新提交。"
        >
          <AppButton size="sm" variant="primary" @click="goCreate">去投稿</AppButton>
        </EmptyState>
        <div v-else class="culture-grid">
          <CultureCard
            v-for="article in mineArticles"
            :key="article.id"
            :article="article"
            show-status
            show-reject
          >
            <template #actions>
              <AppButton size="sm" @click="goEdit(article)">编辑</AppButton>
              <AppButton size="sm" variant="danger" @click="openDelete(article)">删除</AppButton>
            </template>
          </CultureCard>
        </div>
        <div v-if="mineTotalPages > 1" class="pager">
          <AppButton
            size="sm"
            :disabled="loadingMine || minePage <= 1"
            @click="changeMinePage(minePage - 1)"
          >
            上一页
          </AppButton>
          <span class="muted num">第 {{ minePage }} / {{ mineTotalPages }} 页</span>
          <AppButton
            size="sm"
            :disabled="loadingMine || minePage >= mineTotalPages"
            @click="changeMinePage(minePage + 1)"
          >
            下一页
          </AppButton>
        </div>
      </div>
    </section>

    <!-- 删除确认 -->
    <AppModal :open="deleteOpen" title="删除文章？" subtitle="删除后不可恢复" @close="closeDelete">
      <p class="dlg-hint">
        将删除《{{ deleteTarget?.title || "" }}》，同时清空该文章的点赞与收藏记录；此操作不可恢复。
      </p>
      <p v-if="deleteError" class="dlg-error">{{ deleteError }}</p>
      <template #footer>
        <AppButton size="sm" :disabled="deleting" @click="closeDelete">取消</AppButton>
        <AppButton size="sm" variant="danger" :disabled="deleting" @click="submitDelete">
          {{ deleting ? "删除中…" : "确认删除" }}
        </AppButton>
      </template>
    </AppModal>

    <!-- 证书预览 -->
    <AppModal
      :open="certificateOpen"
      title="证书照片"
      :subtitle="certificateTitle"
      :width="720"
      @close="certificateOpen = false"
    >
      <img v-if="certificateUrl" class="cert-preview" :src="certificateUrl" alt="证书照片" />
    </AppModal>
  </div>
</template>

<script setup lang="ts">
/**
 * 文化列表（spec §9 / §11.2）：5 栏目 Tab（4 个文章栏目 + 荣誉墙结构化记录）、置顶优先、
 * 投稿/发布入口、我的投稿（含待审/驳回原因）、教师/助教/管理员审核入口与待审红点。
 *
 * 荣誉墙 Tab 只读 culture_honors；category=honor 的文章只作为荣誉长文，不出现在普通列表。
 */
import { computed, onBeforeUnmount, onMounted, ref } from "vue"
import { useRoute, useRouter } from "vue-router"
import API, {
  type CultureArticleItemInfo,
  type CultureCategory,
  type CultureHonorInfo,
  type CultureStatus,
} from "@/utils/api"
import { useUserStore } from "@/stores/user"
import Toast from "@/utils/toast"
import AppButton from "@/components/ui/AppButton.vue"
import AppModal from "@/components/ui/AppModal.vue"
import EmptyState from "@/components/states/EmptyState.vue"
import ErrorState from "@/components/states/ErrorState.vue"
import CultureCard from "@/components/culture/CultureCard.vue"
import HonorCard from "@/components/culture/HonorCard.vue"
import { CULTURE_CATEGORIES, emitCultureUpdated, onCultureUpdated } from "@/utils/culture"

defineOptions({ name: "Culture" })

type CultureTab = CultureCategory
type MineStatus = CultureStatus | "all"

const PAGE_SIZE = 8
const HONOR_TAB_SIZE = 6

const MINE_STATUS_TABS: Array<{ key: MineStatus; label: string }> = [
  { key: "all", label: "全部" },
  { key: "pending", label: "待审核" },
  { key: "published", label: "已通过" },
  { key: "rejected", label: "已驳回" },
]

const route = useRoute()
const router = useRouter()
const userStore = useUserStore()

const isStaff = computed(() => userStore.isAdmin || userStore.isCoach || userStore.isTeacher)

const activeTab = ref<CultureTab>("news")
const currentCategory = computed(
  () => CULTURE_CATEGORIES.find((item) => item.key === activeTab.value) || CULTURE_CATEGORIES[0]!,
)
const honorTab = computed(() => activeTab.value === "honor")
const mineMode = ref(false)

/* 栏目列表状态 */
const articles = ref<CultureArticleItemInfo[]>([])
const total = ref(0)
const page = ref(1)
const listLoading = ref(false)
const listError = ref("")
const totalPages = computed(() => Math.max(1, Math.ceil(total.value / PAGE_SIZE)))

/* 荣誉墙 Tab 状态 */
const honors = ref<CultureHonorInfo[]>([])
const honorLoading = ref(false)
const honorError = ref("")

/* 我的投稿状态 */
const mineArticles = ref<CultureArticleItemInfo[]>([])
const mineTotal = ref(0)
const minePage = ref(1)
const mineStatus = ref<MineStatus>("all")
const loadingMine = ref(false)
const mineError = ref("")
const mineTotalPages = computed(() => Math.max(1, Math.ceil(mineTotal.value / PAGE_SIZE)))

/* 待审红点 / 删除 / 证书预览 */
const reviewBadge = ref(0)
const deleteOpen = ref(false)
const deleteTarget = ref<CultureArticleItemInfo | null>(null)
const deleting = ref(false)
const deleteError = ref("")
const certificateOpen = ref(false)
const certificateUrl = ref("")
const certificateTitle = ref("")

const currentStatus = (): MineStatus => mineStatus.value

const loadCategory = async () => {
  listLoading.value = true
  listError.value = ""
  try {
    const response = await API.core.culture.list({
      category: activeTab.value,
      page: page.value,
      pageSize: PAGE_SIZE,
    })
    if (!response.success) {
      listError.value = response.message || "获取文化栏目失败"
      return
    }
    articles.value = response.data.list
    total.value = response.data.total
    page.value = response.data.page
  } finally {
    listLoading.value = false
  }
}

const loadHonors = async () => {
  honorLoading.value = true
  honorError.value = ""
  try {
    const response = await API.core.culture.honors({ page: 1, pageSize: HONOR_TAB_SIZE })
    if (!response.success) {
      honorError.value = response.message || "获取荣誉墙失败"
      return
    }
    honors.value = response.data.list
  } finally {
    honorLoading.value = false
  }
}

const loadMine = async () => {
  loadingMine.value = true
  mineError.value = ""
  try {
    const response = await API.core.culture.myArticles({
      status: currentStatus(),
      page: minePage.value,
      pageSize: PAGE_SIZE,
    })
    if (!response.success) {
      mineError.value = response.message || "获取我的投稿失败"
      return
    }
    mineArticles.value = response.data.list
    mineTotal.value = response.data.total
    minePage.value = response.data.page
  } finally {
    loadingMine.value = false
  }
}

const loadReviewBadge = async () => {
  if (!isStaff.value) {
    reviewBadge.value = 0
    return
  }
  const response = await API.core.culture.badge()
  if (response.success)
    reviewBadge.value = Math.max(0, Math.floor(Number(response.data.count) || 0))
}

const refreshActive = async () => {
  await loadReviewBadge()
  if (honorTab.value) await loadHonors()
  else if (mineMode.value) await loadMine()
  else await loadCategory()
}

const switchTab = (tab: CultureTab) => {
  if (activeTab.value === tab && !mineMode.value) return
  activeTab.value = tab
  mineMode.value = false
  page.value = 1
  listError.value = ""
  if (tab === "honor") void loadHonors()
  else void loadCategory()
}

const switchMineStatus = (status: MineStatus) => {
  if (mineStatus.value === status) return
  mineStatus.value = status
  minePage.value = 1
  void loadMine()
}

const toggleMine = () => {
  mineMode.value = !mineMode.value
  if (mineMode.value) {
    minePage.value = 1
    mineStatus.value = "all"
    void loadMine()
  } else {
    page.value = 1
    if (honorTab.value) void loadHonors()
    else void loadCategory()
  }
}

const changePage = (next: number) => {
  if (listLoading.value) return
  const target = Math.min(Math.max(1, next), totalPages.value)
  if (target === page.value) return
  page.value = target
  void loadCategory()
}

const changeMinePage = (next: number) => {
  if (loadingMine.value) return
  const target = Math.min(Math.max(1, next), mineTotalPages.value)
  if (target === minePage.value) return
  minePage.value = target
  void loadMine()
}

const goCreate = () => {
  void router.push("/culture/new")
}

const goReview = () => {
  void router.push("/culture/review")
}

const goEdit = (article: CultureArticleItemInfo) => {
  void router.push("/culture/" + article.id + "/edit")
}

const openDelete = (article: CultureArticleItemInfo) => {
  deleteTarget.value = article
  deleteError.value = ""
  deleteOpen.value = true
}

const closeDelete = () => {
  if (deleting.value) return
  deleteOpen.value = false
  deleteTarget.value = null
}

const submitDelete = async () => {
  if (deleting.value || !deleteTarget.value) return
  deleting.value = true
  deleteError.value = ""
  try {
    const response = await API.core.culture.remove(deleteTarget.value.id)
    if (!response.success) {
      deleteError.value = response.message || "删除文章失败"
      return
    }
    Toast.success("文章已删除")
    deleteOpen.value = false
    deleteTarget.value = null
    emitCultureUpdated()
    await refreshActive()
  } finally {
    deleting.value = false
  }
}

const openCertificate = (honor: CultureHonorInfo) => {
  if (!honor.certificateUrl) return
  certificateUrl.value = honor.certificateUrl
  certificateTitle.value = honor.contestName
  certificateOpen.value = true
}

let stopCultureUpdatedListener: (() => void) | null = null

onMounted(async () => {
  // 支持从荣誉墙/外链带 ?tab=honor 进入
  const tabFromQuery = String(route.query.tab || "")
  if (CULTURE_CATEGORIES.some((item) => item.key === tabFromQuery)) {
    activeTab.value = tabFromQuery as CultureTab
  }
  if (honorTab.value) await loadHonors()
  else await loadCategory()
  await loadReviewBadge()
  stopCultureUpdatedListener = onCultureUpdated(() => {
    void loadReviewBadge()
  })
})

onBeforeUnmount(() => {
  stopCultureUpdatedListener?.()
  stopCultureUpdatedListener = null
})
</script>

<style scoped>
/* 只写布局：工具条 / 卡片两列栅格 / 荣誉栅格 / 我的投稿 Tab；颜色字号走公共类。 */
.culture-toolbar {
  gap: 8px 12px;
  align-items: center;
}

.culture-tabs {
  flex-wrap: wrap;
}

.culture-toolbar-actions {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.culture-badge {
  min-width: 24px;
}

.culture-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.culture-grid.is-loading {
  opacity: 0.6;
}

.honor-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.mine-tabs {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 4px 0 8px;
  flex-wrap: wrap;
}

.pager {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 12px;
  padding-top: 12px;
}

.cert-preview {
  display: block;
  width: 100%;
  height: auto;
  border-radius: var(--r-ctl);
}

.dlg-hint {
  margin: 0;
  line-height: 1.7;
}

.dlg-error {
  margin: 8px 0 0;
  color: var(--bad);
  font-size: 12px;
}

@media (max-width: 1024px) {
  .culture-grid,
  .honor-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 640px) {
  .culture-toolbar-actions {
    margin-left: 0;
    width: 100%;
    justify-content: flex-end;
  }

  .culture-tabs {
    width: 100%;
  }

  .culture-tabs .t {
    padding: 0 10px;
  }
}
</style>
