<template>
  <section class="page page-mid">
    <PageHeader :crumbs="crumbs">
      <AppButton size="sm" :disabled="loading" data-testid="bulletin-refresh" @click="load"
        >刷新</AppButton
      >
      <AppButton
        v-if="auth.isStaff"
        variant="primary"
        size="sm"
        data-testid="bulletin-new"
        @click="goNew"
        >新建公告</AppButton
      >
    </PageHeader>

    <ErrorState
      v-if="errorText && !loading"
      title="公告列表加载失败"
      :message="errorText"
      @retry="load"
    />

    <div v-else class="card">
      <div class="card-h">
        <div class="card-t">全部公告</div>
        <div class="card-s">已加载 {{ items.length }} 条</div>
        <div class="r">
          <span v-if="loading" class="spin" aria-hidden="true"></span>
          <span v-if="loading">加载中</span>
        </div>
      </div>
      <div class="card-b">
        <LoadingState
          v-if="loading && !items.length"
          title="正在读取公告"
          subtitle=""
          :height="120"
        />
        <EmptyState
          v-else-if="isEmpty"
          data-testid="bulletin-empty"
          title="还没有公告"
          description="助教、管理员或教师发布公告后会出现在这里"
          icon="inbox"
        >
          <AppButton
            v-if="auth.isStaff"
            variant="primary"
            size="sm"
            data-testid="bulletin-empty-new"
            @click="goNew"
            >发布第一条公告</AppButton
          >
        </EmptyState>
        <template v-else>
          <ul class="blist">
            <li v-for="item in items" :key="item.id" class="bitem" data-testid="bulletin-row">
              <div class="bmain">
                <div class="btop">
                  <span v-if="item.is_pinned" class="st wait" data-testid="bulletin-pinned"
                    >置顶</span
                  >
                  <RouterLink class="btitle" :to="'/bulletins/' + item.id">
                    <LongText :text="item.title" />
                  </RouterLink>
                </div>
                <div class="bmeta">
                  <span class="author">{{ item.author_name }}</span>
                  <span class="sep" aria-hidden="true">·</span>
                  <span class="num">{{ formatDateTime(item.created_at) }}</span>
                </div>
              </div>
              <div v-if="auth.isStaff" class="bacts">
                <AppButton size="sm" data-testid="bulletin-edit" @click="goEdit(item.id)"
                  >编辑</AppButton
                >
                <AppButton
                  size="sm"
                  variant="ghost"
                  class="text-danger"
                  data-testid="bulletin-delete"
                  @click="askDelete(item)"
                  >删除</AppButton
                >
              </div>
            </li>
          </ul>
          <div class="more">
            <p v-if="moreError" class="bad">{{ moreError }}</p>
            <AppButton
              v-if="hasNext"
              size="sm"
              :disabled="loadingMore"
              data-testid="bulletin-more"
              @click="loadMore"
              >{{ loadingMore ? "加载中…" : "加载更多" }}</AppButton
            >
            <span v-else class="muted">已经到底了</span>
          </div>
        </template>
      </div>
    </div>

    <ConfirmDialog
      :open="deleteOpen"
      title="删除公告"
      :message="deleteMessage"
      confirm-text="确认删除"
      danger
      :busy="deleting"
      @confirm="confirmDelete"
      @cancel="cancelDelete"
    />
  </section>
</template>

<script setup lang="ts">
/**
 * 公告列表（W5-10，/bulletins）。
 *
 * - 排序由后端给（is_pinned DESC, created_at DESC），前端只呈现「置顶」标记；
 * - 列表项不含 content_md（契约），正文只在详情页取，避免列表拉大对象；
 * - 分页是游标「加载更多」，不猜 total；
 * - staff（助教/管理员/教师）可见「新建/编辑/删除」，删除二次确认。
 */
import { computed, onMounted, ref } from "vue"
import { RouterLink, useRouter } from "vue-router"
import {
  deleteBulletin,
  formatDateTime,
  useBulletinList,
  type BulletinListItem,
} from "@/features/content"
import { problemMessage } from "@/shared/api/problem"
import { useAuthStore } from "@/shared/stores/auth"
import AppButton from "@/shared/ui/AppButton.vue"
import ConfirmDialog from "@/shared/ui/ConfirmDialog.vue"
import LongText from "@/shared/ui/states/LongText.vue"
import LoadingState from "@/shared/ui/states/LoadingState.vue"
import EmptyState from "@/shared/ui/states/EmptyState.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import { toast } from "@/shared/utils/toast"
import PageHeader from "@/shared/ui/PageHeader.vue"

const crumbs = [{ label: "公告" }]

const auth = useAuthStore()
const router = useRouter()
const { items, loading, loadingMore, errorText, moreError, hasNext, isEmpty, load, loadMore } =
  useBulletinList()

const deleteOpen = ref(false)
const pendingDelete = ref<BulletinListItem | null>(null)
const deleting = ref(false)

const deleteMessage = computed(() =>
  pendingDelete.value
    ? "删除后无法恢复，且会从所有人的公告列表消失。确定删除《" +
      pendingDelete.value.title +
      "》吗？"
    : "",
)

const goNew = (): void => {
  void router.push("/bulletins/new")
}

const goEdit = (id: string): void => {
  void router.push("/bulletins/" + id + "/edit")
}

const askDelete = (item: BulletinListItem): void => {
  pendingDelete.value = item
  deleteOpen.value = true
}

const cancelDelete = (): void => {
  deleteOpen.value = false
  pendingDelete.value = null
}

const confirmDelete = async (): Promise<void> => {
  if (!pendingDelete.value) return
  const id = pendingDelete.value.id
  deleting.value = true
  const result = await deleteBulletin(id)
  deleting.value = false
  deleteOpen.value = false
  pendingDelete.value = null
  if (result.problem) {
    toast.error(problemMessage(result.problem))
    return
  }
  toast.success("公告已删除")
  await load()
}

onMounted(() => {
  void load()
})
</script>

<style scoped>
.blist {
  list-style: none;
  margin: 0;
  padding: 0;
}
.bitem {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 52px;
  padding: 8px 0;
  border-bottom: 1px solid var(--line-soft);
  min-width: 0;
}
.bitem:last-child {
  border-bottom: 0;
}
.bmain {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.btop {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.btitle {
  min-width: 0;
  color: var(--ink);
  font-size: var(--fs-md);
  line-height: var(--lh-md);
  font-weight: var(--fw-medium);
  text-decoration: none;
}
.btitle:hover {
  color: var(--accent);
}
.bmeta {
  display: flex;
  align-items: center;
  flex-wrap: nowrap;
  gap: 8px;
  font-size: var(--fs-xs);
  line-height: var(--lh-xs);
  color: var(--ink-2);
  min-width: 0;
  white-space: nowrap;
}
.author {
  max-width: 160px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.sep {
  color: var(--ink-3);
}
.bacts {
  display: flex;
  gap: 8px;
  flex: none;
}
.more {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding-top: 12px;
}
.bad {
  margin: 0;
  color: var(--bad);
  font-size: 12px;
}
</style>
