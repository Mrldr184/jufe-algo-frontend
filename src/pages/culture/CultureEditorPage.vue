<template>
  <section class="page">
    <PageHeader :crumbs="crumbs">
      <AppButton size="sm" @click="goBack">返回</AppButton>
    </PageHeader>

    <NoPermission
      v-if="forbidden"
      description="只能编辑自己投稿的文章；历史删除（已删除状态）的文章只读，不能再编辑。"
    />
    <LoadingState v-else-if="loading" title="正在读取文章" />
    <ErrorState v-else-if="loadError" title="文章加载失败" :message="loadError" @retry="load" />
    <div v-else-if="notFound" class="card" data-testid="editor-not-found">
      <EmptyState title="文章不存在或尚未发布" description="可能已被删除，无法继续编辑">
        <AppButton size="sm" variant="primary" @click="goList">返回文化天地</AppButton>
      </EmptyState>
    </div>

    <template v-else>
      <div
        v-if="existing?.status === 'REJECTED'"
        class="card reject-card"
        data-testid="editor-reject"
      >
        <div class="card-b">
          <p class="bad">
            上次审核被驳回：{{
              existing?.reject_reason || "（审核未填写理由）"
            }}。修改并保存后会重新进入待审核。
          </p>
        </div>
      </div>

      <form class="card" data-testid="editor-form" @submit.prevent="onSubmit">
        <div class="card-h">
          <div class="card-t">基本信息</div>
          <div class="card-s">标题 1..200 字 · 摘要 ≤500 字</div>
        </div>
        <div class="card-b form-body">
          <label class="fld">
            <span>栏目</span>
            <select
              v-model="form.category"
              class="select"
              :disabled="saving"
              data-testid="editor-category"
            >
              <option v-for="option in categoryOptions" :key="option.value" :value="option.value">
                {{ option.label }}
              </option>
            </select>
            <span class="hint-text">{{ categoryDescription }}</span>
          </label>

          <label class="fld">
            <span>标题</span>
            <input
              v-model="form.title"
              class="inp"
              type="text"
              maxlength="200"
              :disabled="saving"
              placeholder="一句话说清主题"
              data-testid="editor-title"
            />
            <span v-if="fieldErrors.title" class="err-text" data-testid="editor-title-error">
              {{ fieldErrors.title }}
            </span>
          </label>

          <label class="fld">
            <span>摘要（可空）</span>
            <textarea
              v-model="form.summary"
              class="textarea"
              rows="3"
              maxlength="500"
              :disabled="saving"
              placeholder="列表页展示的一两句话"
              data-testid="editor-summary"
            ></textarea>
            <span class="counter muted num">{{ form.summary.length }} / 500</span>
            <span v-if="fieldErrors.summary" class="err-text" data-testid="editor-summary-error">
              {{ fieldErrors.summary }}
            </span>
          </label>

          <div class="fld">
            <span>标签（最多 10 个）</span>
            <TagInput
              v-model="form.tags"
              :max-tags="CULTURE_TAGS_MAX"
              :max-runes="CULTURE_TAG_MAX_RUNES"
              :disabled="saving"
            />
            <span v-if="fieldErrors.tags" class="err-text" data-testid="editor-tags-error">
              {{ fieldErrors.tags }}
            </span>
          </div>

          <div class="fld">
            <span>封面图片</span>
            <CoverUploader v-model="form.coverAssetId" label="封面图片" :disabled="saving" />
          </div>
        </div>

        <div class="card-h">
          <div class="card-t">正文</div>
          <div class="card-s">支持 GFM：标题 / 列表 / 代码块 / 链接 / 图片</div>
        </div>
        <div class="card-b">
          <MarkdownEditor v-model="form.content" :disabled="saving" />
          <span v-if="fieldErrors.content" class="err-text" data-testid="editor-content-error">
            {{ fieldErrors.content }}
          </span>
        </div>

        <div class="footer">
          <p v-if="submitError" class="err-text" data-testid="editor-error">{{ submitError }}</p>
          <p v-if="successText" class="ok-text" data-testid="editor-success">{{ successText }}</p>
          <span class="muted">{{ statusHint }}</span>
          <AppButton size="sm" :disabled="saving" @click="goBack">取消</AppButton>
          <AppButton
            variant="primary"
            size="sm"
            type="submit"
            :disabled="saving"
            data-testid="editor-submit"
          >
            {{ saving ? "提交中…" : isEdit ? "保存修改" : "提交投稿" }}
          </AppButton>
        </div>
      </form>
    </template>
  </section>
</template>

<script setup lang="ts">
/**
 * 投稿 / 编辑文章页（W5-09，/culture/new 与 /culture/:id/edit）。
 *
 * - MarkdownEditor + TagInput（≤10）+ CoverUploader（multipart，前端先校验 ≤2MB/类型）；
 * - 学生保存后提示「已提交待审核」；staff 直接发布（以服务端返回的 status 为准）；
 * - 标题 1..200、摘要 ≤500 前端先校验；422/409 映射到表单错误区，不弹整页错误。
 */
import { computed, onMounted, ref } from "vue"
import { useRoute, useRouter } from "vue-router"
import { useAuthStore } from "@/shared/stores/auth"
import { toast } from "@/shared/utils/toast"
import AppButton from "@/shared/ui/AppButton.vue"
import LoadingState from "@/shared/ui/states/LoadingState.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import EmptyState from "@/shared/ui/states/EmptyState.vue"
import NoPermission from "@/shared/ui/states/NoPermission.vue"
import MarkdownEditor from "@/shared/ui/markdown/MarkdownEditor.vue"
import TagInput from "@/shared/ui/markdown/TagInput.vue"
import {
  CULTURE_ARTICLE_CATEGORIES,
  CULTURE_EDITOR_CATEGORIES,
  CULTURE_TAGS_MAX,
  CULTURE_TAG_MAX_RUNES,
  CoverUploader,
  cultureCategoryLabel,
  useCultureEditor,
} from "@/features/culture"
import PageHeader from "@/shared/ui/PageHeader.vue"

const crumbs = computed(() => [
  { label: "文化天地", to: "/culture" },
  { label: isEdit.value ? "编辑文章" : "投稿" },
])

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const articleId = computed(() => String(route.params.id ?? ""))

const {
  form,
  existing,
  isEdit,
  loading,
  loadError,
  notFound,
  forbidden,
  saving,
  submitError,
  fieldErrors,
  load,
  submit,
} = useCultureEditor(articleId.value)

const categoryOptions = computed(() => {
  // HONOR 只允许 staff 新建；编辑已有 HONOR 文章时保留该栏目
  if (auth.isStaff || existing.value?.category === "HONOR") return CULTURE_EDITOR_CATEGORIES
  return CULTURE_ARTICLE_CATEGORIES
})

const categoryDescription = computed(
  () =>
    CULTURE_EDITOR_CATEGORIES.find((item) => item.value === form.category)?.description ??
    cultureCategoryLabel(form.category),
)

const statusHint = computed(() =>
  auth.isStaff
    ? "你的账号可直接发布，发布后立即在文化列表可见。"
    : "学生投稿会先进入待审核，审核通过后才会公开显示。",
)

const successText = ref("")

const goBack = (): void => {
  if (isEdit.value && articleId.value) {
    void router.push("/culture/" + articleId.value)
    return
  }
  void router.push("/culture")
}

const goList = (): void => {
  void router.push("/culture")
}

const onSubmit = async (): Promise<void> => {
  successText.value = ""
  const result = await submit()
  if (!result.ok) return
  successText.value =
    result.status === "PUBLISHED"
      ? "已发布，正在跳转到文章详情…"
      : "已提交待审核，审核通过后会公开显示。"
  toast.success(result.status === "PUBLISHED" ? "已发布" : "已提交待审核")
  if (result.id) void router.push("/culture/" + result.id)
}

onMounted(() => {
  if (isEdit.value) void load()
})
</script>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: 16px;
  max-width: 1040px;
}

.form-body {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding-top: 12px;
}

.fld {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 12px;
  color: var(--ink-2);
  min-width: 0;
}

.select,
.textarea {
  width: 100%;
  border: 1px solid var(--line);
  border-radius: var(--r-ctl);
  background: var(--bg);
  color: var(--ink);
  font-family: var(--font);
  font-size: 13px;
  min-width: 0;
}

.select {
  height: 36px;
  padding: 0 12px;
}

.textarea {
  padding: 8px 12px;
  line-height: 1.7;
  resize: vertical;
}

.select:focus,
.textarea:focus {
  border-color: var(--accent);
}

.hint-text {
  font-size: 12px;
  color: var(--ink-3);
}

.counter {
  text-align: right;
}

.err-text {
  margin: 0;
  color: var(--bad);
  font-size: 12px;
  line-height: 18px;
}

.ok-text {
  margin: 0;
  color: var(--ok);
  font-size: 12px;
  line-height: 18px;
}

.footer {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  flex-wrap: wrap;
  padding: 12px 16px 16px;
  border-top: 1px solid var(--line-soft);
}

.footer .err-text,
.footer .ok-text {
  margin-right: auto;
}

.reject-card {
  border-color: var(--bad);
}

.reject-card .card-b {
  padding-top: 12px;
}

.reject-card .bad {
  margin: 0;
  font-size: 13px;
  line-height: 1.7;
}

.bad {
  color: var(--bad);
}

.muted {
  color: var(--ink-3);
  font-size: 12px;
}
</style>
