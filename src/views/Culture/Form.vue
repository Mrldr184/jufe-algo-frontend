<template>
  <div class="stack">
    <div class="cd-top">
      <router-link class="link" :to="isEdit ? '/culture/' + articleId : '/culture'"
        >← 文化</router-link
      >
    </div>

    <LoadingState v-if="loading" :title="isEdit ? '编辑文章' : '投稿 / 发布'" subtitle="正在加载" />

    <div v-else-if="loadError" class="card">
      <div class="card-b">
        <ErrorState
          :title="isEdit ? '文章加载失败' : '页面异常'"
          :message="loadError"
          @retry="isEdit ? loadArticle : reloadPage"
        />
      </div>
    </div>

    <template v-else>
      <div class="cd-head form-head">
        <div class="cd-info">
          <div class="cd-title">
            <span class="cd-name">{{ isEdit ? "编辑文章" : isStaff ? "发布内容" : "投稿" }}</span>
            <span v-if="isEdit" class="st" :class="statusClass">{{ statusLabel }}</span>
          </div>
          <div class="cd-meta">
            {{
              isEdit
                ? "学生修改已发布/被驳回文章后会重新进入待审核；教师/助教/管理员编辑保持发布态"
                : isStaff
                  ? "教师/助教/管理员发布后直接公开；学生投稿需审核"
                  : "提交后进入待审核，通过后会公开显示"
            }}
          </div>
        </div>
        <div class="cd-right">
          <AppButton size="sm" :disabled="submitting" @click="cancel">取消</AppButton>
        </div>
      </div>

      <div v-if="articleStatus === 'rejected' && rejectReason" class="status-bar reject-bar">
        上次驳回理由：{{ rejectReason }}
      </div>
      <div v-if="formError" class="form-error" role="alert">
        <font-awesome-icon icon="fa-solid fa-circle-exclamation" aria-hidden="true" />
        <span>{{ formError }}</span>
      </div>

      <div class="grid2">
        <div class="col">
          <section class="card">
            <div class="card-h">
              <div class="card-t">基本信息</div>
              <div class="card-s">栏目 / 标题 / 摘要</div>
            </div>
            <div class="card-b">
              <div class="form-grid">
                <label class="fld">
                  <span>栏目 <em class="req">*</em></span>
                  <select
                    v-model="category"
                    class="inp"
                    :disabled="submitting"
                    @change="onCategoryChange"
                  >
                    <option v-for="item in categoryOptions" :key="item.key" :value="item.key">
                      {{ item.label }}
                    </option>
                  </select>
                </label>
                <p class="category-hint muted">{{ currentCategoryDescription }}</p>
                <label class="fld form-span">
                  <span>标题 <em class="req">*</em></span>
                  <input
                    v-model="title"
                    class="inp"
                    type="text"
                    maxlength="200"
                    :disabled="submitting"
                    placeholder="1-200 字"
                  />
                  <span class="fld-count muted num">{{ title.trim().length }} / 200</span>
                </label>
                <label class="fld form-span">
                  <span>摘要（可选，列表卡片展示）</span>
                  <textarea
                    v-model="summary"
                    class="inp form-textarea"
                    rows="3"
                    maxlength="500"
                    :disabled="submitting"
                    placeholder="≤500 字；留空时列表显示正文前 120 字"
                  ></textarea>
                  <span class="fld-count muted num">{{ summary.trim().length }} / 500</span>
                </label>
              </div>
            </div>
          </section>

          <section class="card">
            <div class="card-h">
              <div class="card-t">正文</div>
              <div class="card-s">Markdown（编辑 / 预览） · 后端只存源</div>
            </div>
            <div class="card-b">
              <MarkdownEditor v-model="contentMd" :disabled="submitting" />
            </div>
          </section>
        </div>

        <div class="col">
          <section class="card">
            <div class="card-h">
              <div class="card-t">封面图</div>
              <div class="card-s">可选 · 列表卡片缩略图</div>
            </div>
            <div class="card-b">
              <ImageUploader
                v-model="coverAssetId"
                v-model:url="coverUrl"
                :disabled="submitting"
                alt-text="文章封面"
                empty-text="暂无封面"
              />
            </div>
          </section>

          <section class="card">
            <div class="card-h">
              <div class="card-t">标签</div>
              <div class="card-s">≤20 个，每个 ≤30 字</div>
            </div>
            <div class="card-b">
              <TagInput v-model="tags" :disabled="submitting" />
            </div>
          </section>

          <section v-if="canPin" class="card">
            <div class="card-h">
              <div class="card-t">置顶</div>
              <div class="card-s">仅教师/管理员 · 已发布最多 {{ CULTURE_MAX_PINNED }} 篇</div>
            </div>
            <div class="card-b">
              <label class="pin-row">
                <input v-model="pinned" type="checkbox" :disabled="submitting" />
                <span>发布后置顶这篇文章</span>
              </label>
              <p class="note">
                学生投稿/非管理角色提交的置顶字段会被后端忽略；置顶已达 {{ CULTURE_MAX_PINNED }}
                篇时保存会提示「置顶已满」。
              </p>
            </div>
          </section>

          <section class="card">
            <div class="card-h">
              <div class="card-t">发布说明</div>
            </div>
            <div class="card-b">
              <p class="note publish-hint">{{ publishHint }}</p>
              <ul class="publish-list">
                <li>正文支持 Markdown（GFM），保存后前端渲染前会经 DOMPurify 清洗。</li>
                <li>封面/证书图片自动压缩到 500KB 以内再上传，仅支持 JPG/PNG/WebP。</li>
                <li>荣誉长文（栏目=荣誉墙）仅教师/管理员可创建，用于关联荣誉记录。</li>
              </ul>
            </div>
          </section>
        </div>
      </div>

      <div class="form-actions">
        <AppButton size="md" :disabled="submitting" @click="cancel">取消</AppButton>
        <AppButton size="md" variant="primary" :disabled="submitting" @click="submit">
          {{ submitting ? "提交中…" : isEdit ? "保存修改" : isStaff ? "发布" : "提交审核" }}
        </AppButton>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
/**
 * 文化投稿 / 编辑页（spec §9）：栏目、标题、摘要、封面、标签、Markdown 正文（编辑+预览）、
 * 置顶（仅教师/管理员）。学生提交进入待审核；学生修改已发布/被驳回文章会重新进入审核。
 */
import { computed, onMounted, ref } from "vue"
import { useRoute, useRouter } from "vue-router"
import API, {
  type CultureArticleDetailInfo,
  type CultureCategory,
  type CultureCreateRequest,
  type CultureUpdateRequest,
} from "@/utils/api"
import { useUserStore } from "@/stores/user"
import Toast from "@/utils/toast"
import AppButton from "@/components/ui/AppButton.vue"
import ErrorState from "@/components/states/ErrorState.vue"
import LoadingState from "@/components/states/LoadingState.vue"
import ImageUploader from "@/components/culture/ImageUploader.vue"
import MarkdownEditor from "@/components/culture/MarkdownEditor.vue"
import TagInput from "@/components/culture/TagInput.vue"
import {
  CULTURE_CATEGORIES,
  CULTURE_MAX_PINNED,
  cultureCategoryDescription,
  cultureStatusClass,
  cultureStatusLabel,
  emitCultureUpdated,
} from "@/utils/culture"
import { normalizeCultureTags } from "@/utils/culture"

defineOptions({ name: "CultureForm" })

const route = useRoute()
const router = useRouter()
const userStore = useUserStore()

const articleId = computed(() => Number(route.params.id) || 0)
const isEdit = computed(() => articleId.value > 0)
const isStaff = computed(() => userStore.isAdmin || userStore.isCoach || userStore.isTeacher)
const canManageHonors = computed(() => userStore.isAdmin || userStore.isTeacher)
const canPin = computed(() => userStore.isAdmin || userStore.isTeacher)

const loading = ref(false)
const loadError = ref("")
const article = ref<CultureArticleDetailInfo | null>(null)

const category = ref<CultureCategory>("news")
const title = ref("")
const summary = ref("")
const contentMd = ref("")
const coverAssetId = ref(0)
const coverUrl = ref("")
const tags = ref<string[]>([])
const pinned = ref(false)
const submitting = ref(false)
const formError = ref("")

const categoryOptions = computed(() =>
  CULTURE_CATEGORIES.filter((item) => item.key !== "honor" || canManageHonors.value),
)

const currentCategoryDescription = computed(() => cultureCategoryDescription(category.value))
const articleStatus = computed(() => String(article.value?.status || ""))
const statusLabel = computed(() => cultureStatusLabel(articleStatus.value))
const statusClass = computed(() => cultureStatusClass(articleStatus.value))
const rejectReason = computed(() => String(article.value?.rejectReason || "").trim())

const publishHint = computed(() => {
  if (isEdit.value) {
    return articleStatus.value === "published"
      ? isStaff.value
        ? "你正在编辑一篇已发布文章；保存后保持发布态。"
        : "你正在编辑一篇已发布文章；保存后会重新进入待审核（防先审后改）。"
      : articleStatus.value === "rejected"
        ? "修改被驳回文章并保存后会重新提交审核。"
        : "保存后更新当前文章；待审文章会保持待审状态。"
  }
  return isStaff.value
    ? "发布后立即公开显示；若勾选置顶且置顶已满 3 篇，后端会拒绝并提示。"
    : "提交后进入待审核；可到「我的投稿」查看审核进度，被驳回时会显示原因。"
})

const loadArticle = async () => {
  if (!isEdit.value) return
  loading.value = true
  loadError.value = ""
  try {
    const response = await API.core.culture.article(articleId.value)
    if (!response.success) {
      loadError.value = response.message || "获取文章失败"
      return
    }
    const data = response.data
    if (String(data.category) === "honor" && !canManageHonors.value) {
      loadError.value = "荣誉长文仅教师/管理员可编辑"
      return
    }
    article.value = data
    category.value = String(data.category) as CultureCategory
    title.value = String(data.title || "")
    summary.value = String(data.summary || "")
    contentMd.value = String(data.contentMd || "")
    coverAssetId.value = Number(data.coverAssetId) || 0
    coverUrl.value = String(data.coverUrl || "")
    tags.value = Array.isArray(data.tags) ? data.tags.slice() : []
    pinned.value = Boolean(data.pinned)
  } finally {
    loading.value = false
  }
}

const reloadPage = () => {
  void loadArticle()
}

const onCategoryChange = () => {
  if (category.value === "honor" && !canManageHonors.value) category.value = "news"
}

const validate = (): boolean => {
  formError.value = ""
  if (!category.value) {
    formError.value = "请选择栏目"
    return false
  }
  if (category.value === "honor" && !canManageHonors.value) {
    formError.value = "荣誉长文仅教师/管理员可创建"
    return false
  }
  const trimmedTitle = title.value.trim()
  if (!trimmedTitle) {
    formError.value = "标题不能为空"
    return false
  }
  if (trimmedTitle.length > 200) {
    formError.value = "标题不能超过 200 字"
    return false
  }
  if (summary.value.trim().length > 500) {
    formError.value = "摘要不能超过 500 字"
    return false
  }
  const contentBytes =
    typeof TextEncoder !== "undefined"
      ? new TextEncoder().encode(contentMd.value).length
      : contentMd.value.length
  if (contentBytes > 200 * 1024) {
    formError.value = "正文过长，请控制在 200KB 以内"
    return false
  }
  tags.value = normalizeCultureTags(tags.value)
  return true
}

const submit = async () => {
  if (submitting.value || !validate()) return
  submitting.value = true
  try {
    const createPayload: CultureCreateRequest = {
      category: category.value,
      title: title.value.trim(),
      summary: summary.value.trim(),
      contentMd: contentMd.value,
      coverAssetId: coverAssetId.value,
      tags: tags.value,
      pinned: canPin.value ? pinned.value : false,
    }
    let response
    if (isEdit.value) {
      const updatePayload: CultureUpdateRequest = {
        id: articleId.value,
        ...createPayload,
      }
      response = await API.core.culture.update(updatePayload)
    } else {
      response = await API.core.culture.create(createPayload)
    }
    if (!response.success) {
      formError.value = response.message || "保存文章失败"
      return
    }
    const targetId = response.data.id || articleId.value
    const nextStatus = String(response.data.status || "")
    Toast.success(
      nextStatus === "pending"
        ? "已提交，等待教师/助教/管理员审核"
        : nextStatus === "published"
          ? "已发布"
          : "已保存",
    )
    emitCultureUpdated()
    void router.replace("/culture/" + targetId)
  } finally {
    submitting.value = false
  }
}

const cancel = () => {
  if (isEdit.value) void router.push("/culture/" + articleId.value)
  else void router.push("/culture")
}

onMounted(() => {
  void loadArticle()
})
</script>

<style scoped>
/* 只写表单布局；颜色字号走公共类。 */
.form-head {
  flex-wrap: wrap;
}

.form-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 12px;
}

.form-span {
  grid-column: 1 / -1;
}

.form-grid .inp {
  height: 36px;
  font-size: 13px;
}

.form-textarea {
  height: auto;
  min-height: 72px;
  padding: 8px 12px;
  resize: vertical;
  line-height: 1.7;
}

.fld-count {
  align-self: flex-end;
  font-size: 11px;
}

.category-hint {
  margin: -4px 0 0;
}

.pin-row {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: var(--ink-2);
  cursor: pointer;
}

.pin-row input {
  width: 16px;
  height: 16px;
  accent-color: var(--accent);
}

.publish-hint {
  padding: 0;
}

.publish-list {
  margin: 8px 0 0;
  padding-left: 18px;
  font-size: 12px;
  line-height: 1.8;
  color: var(--ink-3);
}

.form-error {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 16px;
  border: 1px solid var(--line);
  border-left: 2px solid var(--bad);
  border-radius: var(--r-ctl);
  background: var(--bad-soft);
  color: var(--bad);
  font-size: 12px;
  line-height: 1.6;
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

.reject-bar {
  border-left: 2px solid var(--bad);
}

.form-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 12px;
  padding: 4px 0 8px;
}

.req {
  color: var(--bad);
  font-style: normal;
}

@media (max-width: 640px) {
  .form-actions {
    justify-content: stretch;
  }

  .form-actions .app-button {
    flex: 1;
  }
}
</style>
