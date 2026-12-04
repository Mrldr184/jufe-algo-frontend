<template>
  <div class="stack">
    <LoadingState v-if="loading && !loaded" title="公告" subtitle="站内公告" />

    <div v-else class="card">
      <div class="card-h">
        <div class="card-t">公告</div>
        <div v-if="!errorText" class="r">
          <span class="muted num">共 {{ total }} 条</span>
        </div>
      </div>
      <div class="card-b">
        <ErrorState v-if="errorText" title="公告加载失败" :message="errorText" @retry="reload" />
        <EmptyState
          v-else-if="bulletins.length === 0"
          icon="inbox"
          title="暂无公告"
          description="管理员发布公告后会显示在这里。"
        />
        <template v-else>
          <div class="rows">
            <template v-for="item in bulletins" :key="item.id">
              <div
                class="row tall bulletin-row"
                role="button"
                tabindex="0"
                :aria-expanded="expandedId === item.id"
                @click="toggleBulletin(item)"
                @keydown.enter.prevent="toggleBulletin(item)"
                @keydown.space.prevent="toggleBulletin(item)"
              >
                <span v-if="item.isPinned" class="badge other">置顶</span>
                <span class="grow" :title="item.title">{{ item.title }}</span>
                <span class="muted num">{{ formatMonthDay(item.createdAt) }}</span>
              </div>
              <div v-if="expandedId === item.id" class="bulletin-body">
                <div class="bulletin-meta muted">
                  {{ item.authorName || "管理员" }} · {{ formatMonthDay(item.createdAt) }}
                </div>
                <div v-if="contentLoadingId === item.id" class="muted">内容加载中…</div>
                <div v-else class="bulletin-content" v-html="sanitizeHtml(contentOf(item))"></div>
              </div>
            </template>
          </div>
          <div v-if="totalPage > 1" class="pager">
            <AppButton
              size="sm"
              :disabled="loading || currentPage <= 1"
              @click="goPage(currentPage - 1)"
            >
              上一页
            </AppButton>
            <span class="muted num">第 {{ currentPage }} / {{ totalPage }} 页</span>
            <AppButton
              size="sm"
              :disabled="loading || currentPage >= totalPage"
              @click="goPage(currentPage + 1)"
            >
              下一页
            </AppButton>
          </div>
        </template>
      </div>
    </div>

    <!-- 团队邀请：保留最小可用卡（否则被邀请人没有接受入口） -->
    <div v-if="invites.length > 0" class="card">
      <div class="card-h">
        <div class="card-t">团队邀请</div>
        <div class="card-s">{{ invites.length }} 条</div>
      </div>
      <div class="card-b">
        <div class="rows">
          <div v-for="invite in invites" :key="invite.id" class="row tall">
            <span class="grow">
              <span class="r1">{{ inviteText(invite) }}</span>
              <span class="r2"
                ><span class="num">{{ formatMonthDay(invite.createdAt) }}</span></span
              >
            </span>
            <AppButton
              size="sm"
              variant="primary"
              :disabled="inviteBusyId === invite.id"
              @click="respondInvite(invite, true)"
            >
              接受
            </AppButton>
            <AppButton
              size="sm"
              :disabled="inviteBusyId === invite.id"
              @click="respondInvite(invite, false)"
            >
              拒绝
            </AppButton>
          </div>
        </div>
      </div>
    </div>

    <!-- 私信：按 demo 只留「建设中」占位，不放假会话 -->
    <div class="card">
      <EmptyState icon="inbox" title="站内私信建设中" description="私信功能将在下一阶段开放。" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue"
import { useRoute } from "vue-router"
import API, { type BulletinInfo, type UserTeamInvite } from "@/utils/api"
import Toast from "@/utils/toast"
import DOMPurify from "dompurify"
import AppButton from "@/components/ui/AppButton.vue"
import EmptyState from "@/components/states/EmptyState.vue"
import ErrorState from "@/components/states/ErrorState.vue"
import LoadingState from "@/components/states/LoadingState.vue"
import { formatMonthDay } from "@/components/home/datetime"

/**
 * 消息页（v11 demo data-screen="bulletin"，结构级）。
 *
 * 结构：公告列表卡（点击展开全文）+ 团队邀请卡（有邀请才显示）+ 私信「建设中」占位卡。
 * 数据：GET /core/bulletin/list（置顶优先）；列表 content 为空时用 GET /core/bulletin/get 兜底。
 * 五态：加载 LoadingState / 错误卡内 ErrorState+重试 / 空 EmptyState / 标题单行省略+title。
 * 取舍：旧的私信双栏（会话列表 / 气泡 / 轮询）与「全部已读」按 demo 移除，PR 描述已标注。
 */
const route = useRoute()

const PAGE_SIZE = 10

const loading = ref(true)
const loaded = ref(false)
const errorText = ref("")
const bulletins = ref<BulletinInfo[]>([])
const total = ref(0)
const currentPage = ref(1)
const expandedId = ref<number | null>(null)
const contentLoadingId = ref<number | null>(null)
const detailContents = ref<Record<number, string>>({})

const invites = ref<UserTeamInvite[]>([])
const inviteBusyId = ref(0)

const totalPage = computed(() => Math.max(1, Math.ceil(total.value / PAGE_SIZE)))

const sanitizeHtml = (html: string): string => DOMPurify.sanitize(html || "")

const contentOf = (item: BulletinInfo): string =>
  detailContents.value[item.id] ?? String(item.content || "")

const inviteText = (invite: UserTeamInvite): string => {
  const inviter = invite.inviterName || "队长"
  const group = invite.groupName || "团队 " + String(invite.groupId)
  return inviter + " 邀请你加入 " + group
}

const loadInvites = async () => {
  const response = await API.user.team.invites()
  if (response.success) invites.value = response.data?.list || []
}

const fetchPage = async (page: number) => {
  loading.value = true
  errorText.value = ""
  try {
    const [response] = await Promise.all([API.core.bulletin.list(page, PAGE_SIZE), loadInvites()])
    if (!response.success) {
      bulletins.value = []
      total.value = 0
      errorText.value = response.message || "公告加载失败"
      return
    }
    bulletins.value = response.data.data || []
    total.value = Number(response.data.total) || 0
    currentPage.value = page
  } finally {
    loading.value = false
    loaded.value = true
  }
}

const reload = () => {
  void fetchPage(currentPage.value)
}

const goPage = (page: number) => {
  if (loading.value || page < 1 || page > totalPage.value) return
  void fetchPage(page)
}

const toggleBulletin = async (item: BulletinInfo) => {
  if (expandedId.value === item.id) {
    expandedId.value = null
    return
  }
  expandedId.value = item.id
  if (String(item.content || "").trim() || detailContents.value[item.id] !== undefined) return
  contentLoadingId.value = item.id
  try {
    const response = await API.core.bulletin.get(item.id)
    if (!response.success) {
      Toast.stdResponse(response)
      return
    }
    detailContents.value = { ...detailContents.value, [item.id]: response.data.content || "" }
  } finally {
    contentLoadingId.value = null
  }
}

const respondInvite = async (invite: UserTeamInvite, accept: boolean) => {
  if (inviteBusyId.value) return
  inviteBusyId.value = invite.id
  try {
    const response = await API.user.team.respondInvite(invite.id, accept)
    Toast.stdResponse(response)
    if (response.success) await loadInvites()
  } finally {
    inviteBusyId.value = 0
  }
}

onMounted(() => {
  const expand = Number(route.query.expand || 0)
  if (expand > 0) expandedId.value = expand
  void fetchPage(1)
})
</script>

<style scoped>
/* 只补布局：可点击行、展开正文的间距与长内容换行；颜色 / 字号全部继承全局 */
.bulletin-row {
  cursor: pointer;
}

.bulletin-body {
  padding: 0 0 12px;
}

.bulletin-meta {
  line-height: 18px;
}

.bulletin-content {
  padding-top: 8px;
  overflow-wrap: anywhere;
}

.bulletin-content :deep(p) {
  margin: 0 0 8px;
}

.bulletin-content :deep(p:last-child) {
  margin-bottom: 0;
}

.bulletin-content :deep(img) {
  max-width: 100%;
  height: auto;
}

.bulletin-content :deep(table) {
  max-width: 100%;
}

.pager {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 12px;
  padding-top: 12px;
}
</style>
