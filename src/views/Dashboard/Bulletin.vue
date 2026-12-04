<template>
  <div class="dashboardContent">
    <div class="section">
      <div class="header">
        <div class="header-title">
          <span class="title-icon">
            <font-awesome-icon icon="fa-solid fa-bullhorn" />
          </span>
          <span class="title-text">公告管理</span>
        </div>
        <div class="header-tabs">
          <span class="tab" @click="openCreateModal">创建公告</span>
          <span class="tab" @click="refresh">刷新</span>
        </div>
      </div>
      <div class="content">
        <div style="position: relative">
          <LoadingOverlay :show="loading" />
          <template v-if="bulletins.length > 0">
            <table>
              <thead>
                <tr>
                  <th style="width: 60px">ID</th>
                  <th style="width: 200px">标题</th>
                  <th style="width: 100px">作者</th>
                  <th style="width: 80px">置顶</th>
                  <th style="width: 160px">创建时间</th>
                  <th style="width: 160px">更新时间</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="item in bulletins" :key="item.id">
                  <td>{{ item.id }}</td>
                  <td>{{ item.title }}</td>
                  <td>{{ item.authorName }}</td>
                  <td>
                    <span :class="item.isPinned ? 'pinned-yes' : 'pinned-no'">
                      {{ item.isPinned ? "是" : "否" }}
                    </span>
                  </td>
                  <td>{{ formatTime(item.createdAt) }}</td>
                  <td>{{ formatTime(item.updatedAt) }}</td>
                  <td>
                    <div class="actions">
                      <AppButton size="sm" variant="primary" @click="openEditModal(item)">
                        编辑
                      </AppButton>
                      <AppButton
                        size="sm"
                        variant="danger"
                        @click="handleDelete(item.id, item.title)"
                      >
                        删除
                      </AppButton>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </template>
          <div v-else-if="!loading" class="empty-placeholder">暂无公告</div>
        </div>
        <div class="pageNavigation" v-if="bulletins.length > 0">
          <div class="group">
            <div class="pageButtons" v-if="currentPage > 1">
              <button @click="fetchBulletins(currentPage - 1)">上一页</button>
            </div>
            <div class="pageButtons">
              <button
                v-for="value in pages"
                :key="value"
                :class="value === currentPage ? 'active' : ''"
                @click="value === currentPage ? null : fetchBulletins(value)"
              >
                {{ value }}
              </button>
            </div>
            <div class="pageButtons" v-if="currentPage < totalPage">
              <button @click="fetchBulletins(currentPage + 1)">下一页</button>
            </div>
          </div>
          <div class="group">
            <div class="pageInput">
              <button @click="fetchBulletins(jumpPage)">跳转</button>
              <input type="number" min="1" :max="totalPage" v-model="jumpPage" />
            </div>
            <div class="pageSum">共 {{ totalPage }} 页</div>
          </div>
        </div>
      </div>
    </div>

    <!-- 创建/编辑弹窗 -->
    <div class="modal-overlay" v-if="showModal" @click="closeModal">
      <div class="modal modal-wide" @click.stop>
        <div class="modal-header">
          <span>{{ editingId ? "编辑公告" : "创建公告" }}</span>
          <button class="modal-close" @click="closeModal">&times;</button>
        </div>
        <div class="modal-body">
          <div class="form-group">
            <label>标题</label>
            <input type="text" v-model="form.title" placeholder="请输入公告标题" />
          </div>
          <div class="form-group">
            <label>内容（支持HTML）</label>
            <div class="editor-toolbar">
              <button type="button" class="toolbar-btn" @click="insertTag('b')" title="加粗">
                <b>B</b>
              </button>
              <button type="button" class="toolbar-btn" @click="insertTag('i')" title="斜体">
                <i>I</i>
              </button>
              <button type="button" class="toolbar-btn" @click="insertTag('u')" title="下划线">
                <u>U</u>
              </button>
              <button type="button" class="toolbar-btn" @click="insertTag('s')" title="删除线">
                <s>S</s>
              </button>
              <button type="button" class="toolbar-btn" @click="insertTag('h3')" title="标题 h3">
                H
              </button>
              <button type="button" class="toolbar-btn" @click="insertLink" title="链接">🔗</button>
              <span class="toolbar-divider" aria-hidden="true"></span>
              <button type="button" class="toolbar-btn" @click="insertList('ol')" title="有序列表">
                1.
              </button>
              <button type="button" class="toolbar-btn" @click="insertList('ul')" title="无序列表">
                •
              </button>
              <button type="button" class="toolbar-btn" @click="insertParagraph" title="段落 p">
                ¶
              </button>
              <button type="button" class="toolbar-btn" @click="insertLineBreak" title="换行 br">
                ↵
              </button>
              <button
                type="button"
                class="toolbar-btn toolbar-btn-toggle"
                :title="previewEnabled ? '隐藏实时预览' : '显示实时预览'"
                @click="previewEnabled = !previewEnabled"
              >
                {{ previewEnabled ? "隐藏预览" : "实时预览" }}
              </button>
            </div>
            <div class="editor-shell" :class="{ 'is-preview': previewEnabled }">
              <textarea
                ref="textareaRef"
                v-model="form.content"
                class="editor-input"
                placeholder="请输入公告内容（支持 HTML；纯换行会被忽略，请用工具栏“换行”按钮）"
                rows="14"
              ></textarea>
              <div v-if="previewEnabled" class="editor-preview">
                <div class="editor-preview-label">实时预览</div>
                <div
                  v-if="sanitizedPreview"
                  class="editor-preview-content"
                  v-html="sanitizedPreview"
                  @click.prevent
                ></div>
                <div v-else class="editor-preview-empty">输入内容后这里会实时显示排版效果</div>
              </div>
            </div>
          </div>
          <div class="form-group-checkbox">
            <label>
              <input type="checkbox" v-model="form.isPinned" />
              置顶该公告
            </label>
          </div>
        </div>
        <div class="modal-footer">
          <AppButton variant="primary" :disabled="submitting" @click="handleSubmit">
            {{ submitting ? "提交中..." : "确认" }}
          </AppButton>
          <AppButton @click="closeModal">取消</AppButton>
        </div>
      </div>
    </div>

    <!-- 删除确认弹窗 -->
    <div class="modal-overlay" v-if="showDeleteConfirm" @click="showDeleteConfirm = false">
      <div class="modal" @click.stop style="max-width: 360px">
        <div class="modal-header">
          <span>确认删除</span>
          <button class="modal-close" @click="showDeleteConfirm = false">&times;</button>
        </div>
        <div class="modal-body">
          <p>确定要删除公告「{{ deletingTitle }}」吗？此操作不可撤销。</p>
        </div>
        <div class="modal-footer">
          <AppButton variant="danger" :disabled="deleting" @click="confirmDelete">
            {{ deleting ? "删除中..." : "确认删除" }}
          </AppButton>
          <AppButton @click="showDeleteConfirm = false">取消</AppButton>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, nextTick } from "vue"
import DOMPurify from "dompurify"
import API, { type BulletinInfo } from "@/utils/api"
import Toast from "@/utils/toast"
import LoadingOverlay from "@/components/LoadingOverlay.vue"
import AppButton from "@/components/ui/AppButton.vue"
import {
  insertInlineTag,
  insertLineBreak as insertLineBreakAt,
  insertLink as insertLinkAt,
  insertList as insertListAt,
  insertParagraph as insertParagraphAt,
  type EditorSelection,
} from "@/utils/bulletinEditor"

const loading = ref(true)
const bulletins = ref<BulletinInfo[]>([])
const currentPage = ref(1)
const totalPage = ref(1)
const jumpPage = ref(1)

const pageSize = 10

const pages = computed(() => {
  if (totalPage.value <= 3) return Array.from({ length: totalPage.value }, (_, i) => i + 1)
  if (currentPage.value <= 1) return [1, 2, 3]
  if (currentPage.value >= totalPage.value - 1)
    return [totalPage.value - 2, totalPage.value - 1, totalPage.value]
  return [currentPage.value - 1, currentPage.value, currentPage.value + 1]
})

const fetchBulletins = async (page: number) => {
  loading.value = true
  try {
    const response = await API.core.bulletin.list(page, pageSize)
    Toast.stdResponse(response, false)
    if (response.success) {
      bulletins.value = response.data.data
      totalPage.value = Math.ceil(response.data.total / pageSize)
      currentPage.value = page
      jumpPage.value = page
    }
  } finally {
    // BIZ-06：失败也复位 loading。
    loading.value = false
  }
}

// Modal state
const showModal = ref(false)
const editingId = ref<number | null>(null)
const submitting = ref(false)
const form = ref({
  title: "",
  content: "",
  isPinned: false,
})

/** 编辑器实时预览开关；预览内容经 DOMPurify 清洗后再渲染。 */
const previewEnabled = ref(true)
const sanitizedPreview = computed(() => DOMPurify.sanitize(form.value.content || ""))

const openCreateModal = () => {
  editingId.value = null
  form.value = { title: "", content: "", isPinned: false }
  showModal.value = true
}

const openEditModal = (item: BulletinInfo) => {
  editingId.value = item.id
  form.value = {
    title: item.title,
    content: item.content,
    isPinned: item.isPinned,
  }
  showModal.value = true
}

const closeModal = () => {
  showModal.value = false
  editingId.value = null
}

const textareaRef = ref<HTMLTextAreaElement | null>(null)

const applyEditorResult = (result: EditorSelection) => {
  form.value.content = result.value
  nextTick(() => {
    const ta = textareaRef.value
    if (!ta) return
    ta.focus()
    ta.setSelectionRange(result.selectionStart, result.selectionEnd)
  })
}

/** 取当前选区；textarea 还没挂载时退化为文末光标。 */
const currentSelection = (): [number, number] => {
  const ta = textareaRef.value
  if (!ta) {
    const end = form.value.content.length
    return [end, end]
  }
  return [ta.selectionStart, ta.selectionEnd]
}

const insertTag = (tag: string) => {
  const [start, end] = currentSelection()
  applyEditorResult(insertInlineTag(form.value.content, start, end, tag))
}

const insertList = (tag: "ol" | "ul") => {
  const [start, end] = currentSelection()
  applyEditorResult(insertListAt(form.value.content, start, end, tag))
}

const insertParagraph = () => {
  const [start, end] = currentSelection()
  applyEditorResult(insertParagraphAt(form.value.content, start, end))
}

const insertLineBreak = () => {
  const [start, end] = currentSelection()
  applyEditorResult(insertLineBreakAt(form.value.content, start, end))
}

const insertLink = () => {
  const [start, end] = currentSelection()
  const url = prompt("请输入链接地址", "https://")
  if (!url) return
  applyEditorResult(insertLinkAt(form.value.content, start, end, url))
}

const handleSubmit = async () => {
  if (!form.value.title.trim()) {
    Toast.error("标题不能为空")
    return
  }
  if (!form.value.content.trim()) {
    Toast.error("内容不能为空")
    return
  }

  submitting.value = true
  let response
  if (editingId.value) {
    response = await API.core.bulletin.update({
      id: editingId.value,
      title: form.value.title,
      content: form.value.content,
      isPinned: form.value.isPinned,
    })
  } else {
    response = await API.core.bulletin.create({
      title: form.value.title,
      content: form.value.content,
      isPinned: form.value.isPinned,
    })
  }
  Toast.stdResponse(response)
  submitting.value = false

  if (response.success) {
    closeModal()
    refresh()
  }
}

// Delete
const showDeleteConfirm = ref(false)
const deletingId = ref(0)
const deletingTitle = ref("")
const deleting = ref(false)

const handleDelete = (id: number, title: string) => {
  deletingId.value = id
  deletingTitle.value = title
  showDeleteConfirm.value = true
}

const confirmDelete = async () => {
  deleting.value = true
  const response = await API.core.bulletin.delete(deletingId.value)
  Toast.stdResponse(response)
  deleting.value = false
  showDeleteConfirm.value = false
  if (response.success) {
    refresh()
  }
}

const formatTime = (timestamp: number): string => {
  return new Date(timestamp * 1000).toLocaleString("sv-SE", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  })
}

const refresh = () => {
  fetchBulletins(currentPage.value)
}

onMounted(() => {
  fetchBulletins(1)
})
</script>

<style scoped>
@import "@/assets/css/navagation.css";

.dashboardContent {
  height: 100%;
  border-top: 1px solid var(--divider-color);
  color: var(--text-default-color);

  .section {
    border-radius: 6px;

    > .header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 12px 10px;
      border-bottom: 1px solid var(--divider-color);
    }

    > .content {
      padding: 10px;
      overflow: auto;

      &::-webkit-scrollbar {
        width: 5px;
        height: 5px;
      }

      &::-webkit-scrollbar-thumb {
        background-color: var(--divider-color);
        border-radius: 5px;
      }
    }

    .header-title {
      display: flex;
      align-items: center;
      gap: 12px;
      font-size: var(--text-lg);
      font-weight: 600;
    }

    .header-tabs {
      display: flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      gap: 12px;

      .tab {
        padding: 6px 12px;
        border-radius: 6px;
        background-color: var(--section-background-color);
        color: var(--text-light-color);
        font-size: var(--text-base);
        white-space: nowrap;
        cursor: pointer;
        transition:
          background-color 0.2s ease,
          color 0.2s ease;
        -webkit-user-select: none;
        user-select: none;

        &:hover {
          color: var(--text-default-color);
          background-color: var(--divider-color);
        }
      }
    }

    .title-icon {
      font-size: var(--text-lg);
    }

    .title-text {
      color: var(--text-default-color);
    }
  }

  .actions {
    display: flex;
    gap: 8px;
  }

  .pinned-yes {
    color: var(--neon-cyan);
    font-weight: 500;
  }

  .pinned-no {
    color: var(--text-light-color);
  }
}

.modal.modal-wide {
  width: 880px;
  max-width: 94vw;
}

/* Modal styles */
.modal-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background-color: rgba(0, 0, 0, 0.6);
  display: flex;
  justify-content: center;
  align-items: center;
  z-index: 1000;
}

.modal {
  background-color: var(--background-color-1);
  border: 1px solid var(--divider-color);
  border-radius: 8px;
  width: 500px;
  max-width: 90vw;
  max-height: 92vh;
  overflow-y: auto;

  .modal-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 16px;
    border-bottom: 1px solid var(--divider-color);
    font-size: var(--text-base);
    font-weight: 600;
  }

  .modal-close {
    width: 30px;
    height: 30px;
    min-height: 30px;
    padding: 0;
    border: 1px solid var(--divider-color);
    border-radius: var(--control-radius);
    background-color: var(--background-color-2);
    font-family: inherit;
    font-size: var(--text-base);
    font-weight: 800;
    cursor: pointer;
    color: var(--text-light-color);
    line-height: 1;

    &:hover {
      color: white;
      border-color: var(--neon-cyan);
      background-color: var(--neon-cyan);
    }
  }

  .modal-body {
    padding: 16px;
    display: flex;
    flex-direction: column;
    gap: 16px;

    p {
      font-size: var(--text-base);
      margin: 0;
    }
  }

  .modal-footer {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    padding: 16px;
    border-top: 1px solid var(--divider-color);
  }
}

.form-group {
  display: flex;
  flex-direction: column;
  gap: 6px;

  label {
    font-size: var(--text-sm);
    color: var(--text-light-color);
  }

  input[type="text"],
  textarea {
    font-size: var(--text-base);
    outline: none;
    color: var(--text-default-color);
    border: 1px solid var(--divider-color);
    box-shadow: 0 0 0px 100px var(--background-color-1) inset;
    padding: 10px 12px;
    background-color: var(--background-color-1);
    border-radius: 6px;
    resize: vertical;
  }

  input[type="text"]:focus,
  textarea:focus {
    border: 1px solid var(--input-active-color);
  }
}

.editor-toolbar {
  display: flex;
  gap: 4px;
  flex-wrap: wrap;

  .toolbar-btn {
    min-width: 28px;
    height: 28px;
    padding: 0 6px;
    font-size: var(--text-sm);
    border: 1px solid var(--divider-color);
    border-radius: 4px;
    background-color: var(--background-color-1);
    color: var(--text-default-color);
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    transition: all 0.15s;

    &:hover {
      border-color: var(--neon-cyan);
      color: var(--neon-cyan);
    }
  }
}

.form-group-checkbox {
  label {
    font-size: var(--text-sm);
    color: var(--text-default-color);
    display: flex;
    align-items: center;
    gap: 6px;
    cursor: pointer;
  }

  input[type="checkbox"] {
    cursor: pointer;
    width: 16px;
    height: 16px;
  }
}

.toolbar-divider {
  width: 1px;
  align-self: stretch;
  margin: 2px 2px;
  background-color: var(--divider-color);
}

.toolbar-btn-toggle {
  margin-left: auto;
}

.editor-shell {
  display: flex;
  gap: 10px;
  align-items: stretch;
}

.editor-shell .editor-input {
  flex: 1 1 50%;
  min-width: 0;
  min-height: 260px;
}

.editor-preview {
  flex: 1 1 50%;
  min-width: 0;
  min-height: 260px;
  max-height: 420px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  overflow: auto;
  padding: 8px 10px;
  border: 1px dashed var(--divider-color);
  border-radius: 6px;
  background-color: var(--background-color-1);
}

.editor-preview-label {
  font-size: var(--text-sm);
  color: var(--text-light-color);
}

.editor-preview-empty {
  font-size: var(--text-sm);
  color: var(--text-light-color);
}

.editor-preview-content {
  font-size: var(--text-base);
  line-height: 1.7;
  color: var(--text-default-color);
  overflow-wrap: anywhere;

  :deep(h1),
  :deep(h2),
  :deep(h3),
  :deep(h4),
  :deep(h5),
  :deep(h6) {
    margin: 4px 0 8px;
    font-size: var(--text-lg);
    line-height: 1.4;
  }

  :deep(p) {
    margin: 0 0 8px;
  }

  :deep(ol),
  :deep(ul) {
    margin: 0 0 8px;
    padding-left: 22px;
  }

  :deep(li) {
    margin: 2px 0;
  }

  :deep(a) {
    color: var(--neon-cyan);
    text-decoration: underline;
    cursor: default;
  }

  :deep(b),
  :deep(strong) {
    font-weight: 800;
  }

  :deep(pre),
  :deep(code) {
    padding: 2px 4px;
    border-radius: 4px;
    background-color: var(--background-color-2);
  }
}

@media (max-width: 860px) {
  .modal.modal-wide {
    width: 94vw;
  }

  .editor-shell {
    flex-direction: column;
  }

  .editor-shell .editor-input,
  .editor-preview {
    min-height: 180px;
  }

  .editor-preview {
    max-height: 240px;
  }

  .toolbar-btn-toggle {
    margin-left: 0;
  }
}

.empty-placeholder {
  text-align: center;
  padding: 40px 20px;
  color: var(--text-light-color);
  font-size: var(--text-base);
}
</style>
