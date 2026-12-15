<template>
  <section class="page page-mid">
    <NoPermission v-if="noPermission" description="当前账号无权发布或编辑公告。">
      <AppButton @click="goList">返回公告列表</AppButton>
      <AppButton variant="primary" @click="goHome">回首页</AppButton>
    </NoPermission>

    <template v-else>
      <PageHeader :crumbs="crumbs">
        <AppButton size="sm" :disabled="saving" @click="goList">取消</AppButton>
        <AppButton
          variant="primary"
          size="sm"
          :disabled="saving"
          data-testid="bulletin-save"
          @click="submit"
          >{{ saving ? "保存中…" : "保存" }}</AppButton
        >
      </PageHeader>

      <div v-if="notFound" class="card">
        <EmptyState
          title="公告不存在或已被删除"
          description="无法编辑一条不存在的公告"
          icon="search"
        >
          <AppButton variant="primary" size="sm" @click="goList">返回公告列表</AppButton>
        </EmptyState>
      </div>

      <LoadingState v-else-if="loading" title="正在读取公告" subtitle="" :height="160" />

      <div v-else class="card">
        <div class="card-h">
          <div class="card-t">{{ isEdit ? "公告内容" : "新公告" }}</div>
          <div class="card-s">标题 1..200 字 · 正文 1..200000 字</div>
        </div>
        <div class="card-b editor">
          <p v-if="errorText" class="bad" data-testid="editor-error">{{ errorText }}</p>

          <label class="fld">
            <span>标题</span>
            <input
              class="inp"
              type="text"
              maxlength="200"
              :value="title"
              placeholder="一句话说清这条公告"
              data-testid="bulletin-title"
              @input="onTitle"
            />
            <span v-if="titleError" class="bad" data-testid="title-error">{{ titleError }}</span>
          </label>

          <div class="fld">
            <span>正文（Markdown，必填）</span>
            <MarkdownEditor
              :model-value="contentMd"
              :disabled="saving"
              placeholder="支持 Markdown（GFM）：标题 / 列表 / 代码块 / 链接 / 图片…"
              @update:model-value="onContent"
            />
            <span v-if="contentError" class="bad" data-testid="content-error">{{
              contentError
            }}</span>
          </div>

          <label class="chk">
            <input
              type="checkbox"
              :checked="isPinned"
              data-testid="bulletin-pinned"
              @change="onPinned"
            />
            <span>置顶（列表按置顶优先排序；公告置顶没有篇数上限）</span>
          </label>
        </div>
        <div class="card-b foot">
          <span class="muted">保存后自动跳到公告详情</span>
          <div class="acts">
            <AppButton size="sm" :disabled="saving" @click="goList">取消</AppButton>
            <AppButton
              variant="primary"
              size="sm"
              :disabled="saving"
              data-testid="bulletin-save-bottom"
              @click="submit"
              >{{ saving ? "保存中…" : "保存" }}</AppButton
            >
          </div>
        </div>
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
/**
 * 公告编辑器（W5-10，/bulletins/new 与 /bulletins/:id/edit，staff）。
 *
 * - 前端先校验：标题 1..200、content_md trim 后非空（≤200000），不合法不发请求；
 * - 后端 422 → 映射到「正文」字段错误（契约 content_md 必填非空），400 → 表单顶部错误；
 * - 保存成功 201/200：新建跳 /bulletins/{新 id}，编辑跳 /bulletins/{id}。
 */
import { computed, onMounted } from "vue"
import { useRoute, useRouter } from "vue-router"
import { useBulletinEditor } from "@/features/content"
import { useAuthStore } from "@/shared/stores/auth"
import AppButton from "@/shared/ui/AppButton.vue"
import MarkdownEditor from "@/shared/ui/markdown/MarkdownEditor.vue"
import LoadingState from "@/shared/ui/states/LoadingState.vue"
import EmptyState from "@/shared/ui/states/EmptyState.vue"
import NoPermission from "@/shared/ui/states/NoPermission.vue"
import { toast } from "@/shared/utils/toast"
import PageHeader from "@/shared/ui/PageHeader.vue"

const auth = useAuthStore()
const route = useRoute()
const router = useRouter()

const rawId = route.params.id
const editingId = typeof rawId === "string" ? rawId : ""

const {
  isEdit,
  title,
  contentMd,
  isPinned,
  loading,
  saving,
  errorText,
  titleError,
  contentError,
  forbidden,
  notFound,
  savedId,
  load,
  save,
} = useBulletinEditor(editingId)

const crumbs = [{ label: "公告", to: "/bulletins" }, { label: isEdit ? "编辑公告" : "发布公告" }]

/** 角色不是 staff 直接走无权限五态（后端写接口仍会 403 二次校验） */
const noPermission = computed(() => forbidden.value || !auth.isStaff)

const goList = (): void => {
  void router.push("/bulletins")
}

const goHome = (): void => {
  void router.push("/")
}

const onTitle = (event: Event): void => {
  title.value = (event.target as HTMLInputElement).value
}

const onContent = (value: string): void => {
  contentMd.value = value
}

const onPinned = (event: Event): void => {
  isPinned.value = (event.target as HTMLInputElement).checked
}

const submit = async (): Promise<void> => {
  const message = await save()
  if (message) {
    if (!forbidden.value && !notFound.value && !titleError.value && !contentError.value) {
      toast.error(message)
    }
    return
  }
  toast.success(isEdit ? "公告已更新" : "公告已发布")
  void router.push(savedId.value ? "/bulletins/" + savedId.value : "/bulletins")
}

onMounted(() => {
  if (!auth.isStaff) return
  void load()
})
</script>

<style scoped>
.acts {
  display: flex;
  gap: 8px;
}
.editor {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding-top: 12px;
}
.fld {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 12px;
  color: var(--ink-2);
  min-width: 0;
}
.chk {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: var(--ink-2);
}
.bad {
  margin: 0;
  color: var(--bad);
  font-size: 12px;
}
.foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  border-top: 1px solid var(--line-soft);
  padding-top: 12px;
}
</style>
