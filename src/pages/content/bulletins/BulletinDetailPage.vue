<template>
  <section class="page page-mid">
    <NoPermission v-if="forbidden" description="当前账号无权查看这篇公告。">
      <AppButton @click="goList">返回公告列表</AppButton>
      <AppButton variant="primary" @click="goHome">回首页</AppButton>
    </NoPermission>

    <template v-else>
      <ErrorState
        v-if="errorText && !notFound"
        title="公告加载失败"
        :message="errorText"
        @retry="load"
      />

      <div v-else-if="notFound" class="card">
        <EmptyState
          title="公告不存在或已被删除"
          description="它可能已被撤回，或链接地址有误"
          icon="search"
        >
          <AppButton variant="primary" size="sm" data-testid="bulletin-back-empty" @click="goList"
            >返回公告列表</AppButton
          >
        </EmptyState>
      </div>

      <LoadingState
        v-else-if="loading && !bulletin"
        title="正在读取公告"
        subtitle=""
        :height="160"
      />

      <article v-else-if="bulletin" class="card">
        <header class="dhead">
          <div class="dmain">
            <div class="dtop">
              <span v-if="bulletin.is_pinned" class="st wait">置顶</span>
              <h1 class="dtitle">{{ bulletin.title }}</h1>
            </div>
            <p class="dmeta">
              <span class="author">{{ bulletin.author_name }}</span>
              <span class="sep" aria-hidden="true">·</span>
              <span class="num">{{ formatDateTime(bulletin.created_at) }}</span>
              <template v-if="bulletin.updated_at !== bulletin.created_at">
                <span class="sep" aria-hidden="true">·</span>
                <span class="num">更新于 {{ formatDateTime(bulletin.updated_at) }}</span>
              </template>
            </p>
          </div>
          <div class="dacts">
            <AppButton size="sm" variant="ghost" data-testid="bulletin-back" @click="goList"
              >返回列表</AppButton
            >
            <template v-if="auth.isStaff">
              <AppButton size="sm" data-testid="bulletin-edit" @click="goEdit">编辑</AppButton>
              <AppButton
                size="sm"
                variant="ghost"
                class="text-danger"
                data-testid="bulletin-delete"
                @click="deleteOpen = true"
                >删除</AppButton
              >
            </template>
          </div>
        </header>
        <div class="card-b dbody">
          <MarkdownView :markdown="bulletin.content_md" empty-text="这篇公告没有正文" />
        </div>
      </article>

      <ConfirmDialog
        :open="deleteOpen"
        title="删除公告"
        :message="'删除后无法恢复。确定删除《' + (bulletin?.title ?? '') + '》吗？'"
        confirm-text="确认删除"
        danger
        :busy="deleting"
        @confirm="confirmDelete"
        @cancel="deleteOpen = false"
      />
    </template>
  </section>
</template>

<script setup lang="ts">
/**
 * 公告详情（W5-10，/bulletins/:id）。
 *
 * - 正文 content_md 只经 shared MarkdownView 渲染（marked + DOMPurify 清洗），
 *   页面不自己拼 v-html —— XSS 用例见 __tests__/BulletinDetailPage.test.ts；
 * - 404 → 空态文案；403 → 无权限五态；其它错误 → 错误条 + 重试；
 * - staff 可编辑/删除，删除成功回列表并 toast 提示。
 */
import { onMounted, ref } from "vue"
import { useRoute, useRouter } from "vue-router"
import { formatDateTime, useBulletinDetail } from "@/features/content"
import { useAuthStore } from "@/shared/stores/auth"
import AppButton from "@/shared/ui/AppButton.vue"
import ConfirmDialog from "@/shared/ui/ConfirmDialog.vue"
import MarkdownView from "@/shared/ui/markdown/MarkdownView.vue"
import LoadingState from "@/shared/ui/states/LoadingState.vue"
import EmptyState from "@/shared/ui/states/EmptyState.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import NoPermission from "@/shared/ui/states/NoPermission.vue"
import { toast } from "@/shared/utils/toast"

const auth = useAuthStore()
const route = useRoute()
const router = useRouter()
const bulletinId = String(route.params.id ?? "")

const { bulletin, loading, errorText, forbidden, notFound, load, remove } =
  useBulletinDetail(bulletinId)

const deleteOpen = ref(false)
const deleting = ref(false)

const goList = (): void => {
  void router.push("/bulletins")
}

const goEdit = (): void => {
  void router.push("/bulletins/" + bulletinId + "/edit")
}

const goHome = (): void => {
  void router.push("/")
}

const confirmDelete = async (): Promise<void> => {
  deleting.value = true
  const message = await remove()
  deleting.value = false
  deleteOpen.value = false
  if (message) {
    toast.error(message)
    return
  }
  toast.success("公告已删除")
  goList()
}

onMounted(() => {
  void load()
})
</script>

<style scoped>
.dhead {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  padding: 16px;
  border-bottom: 1px solid var(--line-soft);
}
.dmain {
  flex: 1;
  min-width: 0;
}
.dtop {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.dtitle {
  margin: 0;
  font-size: 20px;
  font-weight: var(--fw-bold);
  color: var(--ink);
  line-height: 1.4;
  overflow-wrap: anywhere;
}
.dmeta {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin: 8px 0 0;
  font-size: 12px;
  color: var(--ink-3);
}
.author {
  max-width: 220px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.sep {
  color: var(--ink-3);
}
.dacts {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  flex: none;
}
.dbody {
  padding: 16px;
}
</style>
