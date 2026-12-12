<template>
  <AppModal
    :open="open"
    title="删除文章"
    subtitle="删除后不能恢复，请确认这是你要删的那一篇。"
    :width="560"
    :close-on-backdrop="!busy"
    @close="requestClose"
  >
    <div class="body">
      <ErrorState v-if="errorText" title="删除失败" :message="errorText" @retry="submit" />

      <p class="danger-line" data-testid="culture-delete-irreversible">
        永久删除，无法恢复，没有回收站，删除后不能撤销。
      </p>

      <div class="target">
        <p class="target-title">
          <LongText :text="article?.title ?? ''" block />
        </p>
        <p class="target-meta">
          <span v-if="article" class="st" :class="cultureStatusTone(article.status)">{{
            cultureStatusLabel(article.status)
          }}</span>
          <span class="muted">{{ article?.author_name ?? "" }}</span>
          <span v-if="article" class="muted" data-testid="culture-delete-counts">
            阅读 {{ article.view_count }} · 点赞 {{ article.like_count }} · 收藏
            {{ article.favorite_count }}
          </span>
        </p>
      </div>

      <ul class="impacts">
        <li>正文、封面图，以及别人的点赞与收藏记录一起删掉。</li>
        <li>荣誉墙上引用这篇文章的条目会保留，但「相关长文」链接会被解除。</li>
        <li>已经分享出去的链接立刻变成「文章不存在」，列表里也看不到它了。</li>
      </ul>

      <label class="fld">
        <span
          >请输入文章标题 <b class="title-phrase">{{ article?.title ?? "" }}</b> 以确认：</span
        >
        <input
          v-model="confirmTitle"
          maxlength="200"
          :disabled="busy"
          data-testid="culture-delete-confirm-title"
          :placeholder="article?.title ?? ''"
        />
      </label>
      <em v-if="confirmTitle && !matches" class="err">标题不一致，请按原文重新输入</em>
    </div>
    <template #footer>
      <AppButton
        size="sm"
        :disabled="busy"
        data-testid="culture-delete-cancel"
        @click="requestClose"
        >取消</AppButton
      >
      <AppButton
        size="sm"
        variant="danger"
        :disabled="!matches || busy"
        data-testid="culture-delete-confirm"
        @click="submit"
      >
        {{ busy ? "删除中…" : "永久删除" }}
      </AppButton>
    </template>
  </AppModal>
</template>

<script setup lang="ts">
/**
 * 文化文章删除的二次确认（与 DELETE /api/culture/articles/{id} 的 confirm_title 同口径）。
 *
 * - 删了什么：标题原文 + 状态 + 作者 + 阅读/点赞/收藏数；
 * - 不可恢复：原话「永久删除，无法恢复，没有回收站，删除后不能撤销」；
 * - 影响谁：正文与封面一起没了、荣誉墙关联被解除、分享链接立刻失效；
 * - 怎么确认：必须手工输入文章标题，不一致不发请求（前端先拦，后端仍会 422 兜底）。
 *
 * 详情页与后台审核台共用这一个弹窗，避免两处文案/校验各写一套。
 */
import { computed, ref, watch } from "vue"
import AppButton from "@/shared/ui/AppButton.vue"
import AppModal from "@/shared/ui/AppModal.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import LongText from "@/shared/ui/states/LongText.vue"
import { cultureStatusLabel, cultureStatusTone } from "../constants"
import type { CultureArticleDetail, CultureArticle } from "../api"
import type { CultureRemoveResult } from "../useCultureArticle"

type DeletableArticle = Pick<
  CultureArticleDetail | CultureArticle,
  "title" | "status" | "author_name" | "view_count" | "like_count" | "favorite_count"
>

const props = defineProps<{
  open: boolean
  article: DeletableArticle | null
  submitHandler: (confirmTitle: string) => Promise<CultureRemoveResult>
}>()

const emit = defineEmits<{ close: []; deleted: [alreadyDeleted: boolean] }>()

const confirmTitle = ref("")
const busy = ref(false)
const errorText = ref("")

watch(
  () => [props.open, props.article?.title] as const,
  ([open]) => {
    if (!open) return
    confirmTitle.value = ""
    busy.value = false
    errorText.value = ""
  },
  { immediate: true },
)

const matches = computed(
  () => Boolean(props.article) && confirmTitle.value.trim() === (props.article?.title ?? ""),
)

const requestClose = (): void => {
  if (busy.value) return
  emit("close")
}

const submit = async (): Promise<void> => {
  if (!matches.value || busy.value) return
  busy.value = true
  errorText.value = ""
  const result = await props.submitHandler(confirmTitle.value.trim())
  busy.value = false
  if (!result.removed) {
    errorText.value = result.message
    return
  }
  emit("deleted", result.alreadyDeleted)
}
</script>

<style scoped>
.body {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.danger-line {
  margin: 0;
  padding: 10px 12px;
  border: 1px solid var(--line);
  border-radius: var(--r-ctl);
  background: var(--card-2);
  color: var(--bad);
  font-size: 13px;
  font-weight: var(--fw-medium);
}
.target {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px 12px;
  border: 1px solid var(--line);
  border-radius: var(--r-ctl);
}
.target-title {
  margin: 0;
  font-size: 14px;
  font-weight: var(--fw-bold);
  color: var(--ink);
}
.target-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin: 0;
  font-size: 12px;
}
.impacts {
  margin: 0;
  padding-left: 18px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 12px;
  line-height: 1.7;
  color: var(--ink-2);
}
.fld {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 12px;
  color: var(--ink-2);
}
input {
  height: 34px;
  padding: 0 10px;
  border: 1px solid var(--line);
  border-radius: var(--r-ctl);
  background: var(--card);
  color: var(--ink);
  font-family: var(--font);
  font-size: 13px;
}
.muted {
  color: var(--ink-3);
  font-size: 12px;
}
.title-phrase {
  color: var(--ink);
  font-family: var(--mono);
}
.err {
  margin: 0;
  font-size: 12px;
  color: var(--bad);
  font-style: normal;
}
</style>
