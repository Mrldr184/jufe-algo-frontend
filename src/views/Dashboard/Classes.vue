<template>
  <div class="stack">
    <div class="strip admin-toolbar">
      <div class="admin-title">
        <b>班级管理</b>
        <span class="muted">行政班 / 选班班 · 字段：类型 / 名称 / 学院 / 专业</span>
      </div>
      <div class="admin-actions">
        <AppButton size="sm" variant="primary" @click="openCreate">新建班级</AppButton>
      </div>
    </div>

    <section class="card">
      <div class="card-h">
        <div class="card-t">筛选</div>
        <div class="card-s">按类型查看 active 班级</div>
        <div class="r">
          <span class="muted num">共 {{ classes.length }} 个</span>
        </div>
      </div>
      <div class="card-b">
        <div class="filter-row">
          <div class="seg-tabs" role="tablist" aria-label="班级类型">
            <button
              v-for="tab in TYPE_TABS"
              :key="tab.key"
              type="button"
              class="t"
              :class="{ on: typeFilter === tab.key }"
              @click="switchType(tab.key)"
            >
              {{ tab.label }}
            </button>
          </div>
          <AppButton size="sm" :disabled="loading" @click="loadClasses">刷新</AppButton>
        </div>
        <ErrorState v-if="error" title="班级列表加载失败" :message="error" @retry="loadClasses" />
        <LoadingState
          v-else-if="loading && classes.length === 0"
          title="班级"
          subtitle="正在加载班级"
        />
        <EmptyState
          v-else-if="!loading && classes.length === 0"
          icon="inbox"
          title="还没有班级"
          description="可通过名单导入自动建班，或在这里手动新建。"
        >
          <AppButton size="sm" variant="primary" @click="openCreate">新建班级</AppButton>
        </EmptyState>
        <div v-else class="admin-table-scroll">
          <div class="tbl th class-row">
            <span>班级</span>
            <span>类型</span>
            <span class="num">人数</span>
            <span class="hide-1024">学院</span>
            <span class="hide-1024">专业</span>
            <span class="class-actions-h">操作</span>
          </div>
          <div v-for="item in classes" :key="item.id" class="tbl class-row">
            <span class="class-name" :title="item.name">{{ item.name }}</span>
            <span>
              <span class="badge other">{{ classTypeLabel(item.type) }}</span>
            </span>
            <span class="num">{{ item.members }}</span>
            <span class="hide-1024 class-cell" :title="item.college">{{
              item.college || "—"
            }}</span>
            <span class="hide-1024 class-cell" :title="item.major">{{ item.major || "—" }}</span>
            <span class="class-actions">
              <AppButton size="sm" @click="openEdit(item)">编辑</AppButton>
              <AppButton size="sm" @click="openMerge(item)">合并</AppButton>
              <AppButton size="sm" variant="danger" @click="openDelete(item)">删除</AppButton>
            </span>
          </div>
        </div>
      </div>
    </section>

    <!-- 新建 / 编辑 -->
    <AppModal
      :open="formOpen"
      :title="formMode === 'create' ? '新建班级' : '编辑班级'"
      :subtitle="formMode === 'edit' && editing ? editing.name : '班级类型创建后不可修改'"
      :width="560"
      @close="closeForm"
    >
      <div class="dlg-form">
        <div class="form-grid">
          <label v-if="formMode === 'create'" class="fld">
            <span>类型 <em class="req">*</em></span>
            <select v-model="form.type" class="inp" :disabled="saving">
              <option value="admin">行政班</option>
              <option value="elective">选班班</option>
            </select>
          </label>
          <label class="fld form-span">
            <span>班级名称 <em class="req">*</em></span>
            <input
              v-model="form.name"
              class="inp"
              type="text"
              maxlength="128"
              :disabled="saving"
              placeholder="如：软件工程 231 班 / 算法竞赛 1 班"
            />
          </label>
          <label class="fld">
            <span>学院</span>
            <input
              v-model="form.college"
              class="inp"
              type="text"
              maxlength="128"
              :disabled="saving"
            />
          </label>
          <label class="fld">
            <span>专业</span>
            <input
              v-model="form.major"
              class="inp"
              type="text"
              maxlength="128"
              :disabled="saving"
            />
          </label>
        </div>
        <p v-if="formError" class="admin-error">{{ formError }}</p>
      </div>
      <template #footer>
        <AppButton size="sm" :disabled="saving" @click="closeForm">取消</AppButton>
        <AppButton size="sm" variant="primary" :disabled="saving" @click="submitForm">
          {{ saving ? "保存中…" : "保存" }}
        </AppButton>
      </template>
    </AppModal>

    <!-- 合并 -->
    <AppModal
      :open="mergeOpen"
      title="合并班级"
      :subtitle="mergeSource ? mergeSource.name + ' → 目标班级' : ''"
      @close="mergeOpen = false"
    >
      <div class="dlg-form">
        <p class="dlg-hint">
          合并会把源班级的全部成员外键迁移到目标班级，并归档源班级；只允许同类型班级合并。
        </p>
        <label class="fld">
          <span>目标班级 <em class="req">*</em></span>
          <select v-model="mergeTargetId" class="inp" :disabled="merging">
            <option value="0" disabled>选择目标班级</option>
            <option v-for="item in mergeTargets" :key="item.id" :value="String(item.id)">
              {{ item.name }}（{{ item.members }} 人 · {{ classTypeLabel(item.type) }}）
            </option>
          </select>
        </label>
        <p v-if="mergeError" class="admin-error">{{ mergeError }}</p>
      </div>
      <template #footer>
        <AppButton size="sm" :disabled="merging" @click="mergeOpen = false">取消</AppButton>
        <AppButton
          size="sm"
          variant="danger"
          :disabled="merging || !mergeTargetId"
          @click="submitMerge"
        >
          {{ merging ? "合并中…" : "确认合并" }}
        </AppButton>
      </template>
    </AppModal>

    <!-- 删除 -->
    <AppModal
      :open="deleteOpen"
      title="删除班级？"
      subtitle="软删（归档），有成员引用时不可删除"
      @close="deleteOpen = false"
    >
      <div class="dlg-form">
        <p class="dlg-hint">
          将归档班级「{{
            deleteTarget?.name || ""
          }}」。若班级仍有成员引用（含离校/毕业），后端会拒绝并提示先转班或合并。
        </p>
        <p v-if="deleteError" class="admin-error">{{ deleteError }}</p>
      </div>
      <template #footer>
        <AppButton size="sm" :disabled="deleting" @click="deleteOpen = false">取消</AppButton>
        <AppButton size="sm" variant="danger" :disabled="deleting" @click="submitDelete">
          {{ deleting ? "删除中…" : "确认删除" }}
        </AppButton>
      </template>
    </AppModal>
  </div>
</template>

<script setup lang="ts">
/**
 * 班级管理（spec §4.3 / §11.2；v1 契约）：行政班/选班班列表、建班/编辑/合并/软删。
 * v1 无学期/年级/班主任字段（classes 表已删除，后端接口同步收口）；仅管理员（路由 adminGuard + 后端 403）。
 */
import { computed, onMounted, reactive, ref } from "vue"
import API, { type ClassListItem } from "@/utils/api"
import Toast from "@/utils/toast"
import AppButton from "@/components/ui/AppButton.vue"
import AppModal from "@/components/ui/AppModal.vue"
import EmptyState from "@/components/states/EmptyState.vue"
import ErrorState from "@/components/states/ErrorState.vue"
import LoadingState from "@/components/states/LoadingState.vue"
import { classTypeLabel } from "@/utils/admin"

defineOptions({ name: "DashboardClasses" })

type TypeFilter = "" | "admin" | "elective"
const TYPE_TABS: Array<{ key: TypeFilter; label: string }> = [
  { key: "", label: "全部" },
  { key: "admin", label: "行政班" },
  { key: "elective", label: "选班班" },
]

const classes = ref<ClassListItem[]>([])
const typeFilter = ref<TypeFilter>("")
const loading = ref(false)
const error = ref("")

const formOpen = ref(false)
const formMode = ref<"create" | "edit">("create")
const editing = ref<ClassListItem | null>(null)
const saving = ref(false)
const formError = ref("")
const form = reactive({
  type: "admin",
  name: "",
  college: "",
  major: "",
})

const mergeOpen = ref(false)
const mergeSource = ref<ClassListItem | null>(null)
const mergeTargetId = ref("0")
const merging = ref(false)
const mergeError = ref("")
const mergeTargets = computed(() => {
  const source = mergeSource.value
  if (!source) return []
  return classes.value.filter((item) => item.id !== source.id && item.type === source.type)
})

const deleteOpen = ref(false)
const deleteTarget = ref<ClassListItem | null>(null)
const deleting = ref(false)
const deleteError = ref("")

const loadClasses = async () => {
  loading.value = true
  error.value = ""
  try {
    const response = await API.user.classes.list({ type: typeFilter.value })
    if (!response.success) {
      error.value = response.message || "获取班级列表失败"
      return
    }
    classes.value = response.data.list
  } finally {
    loading.value = false
  }
}

const switchType = (next: TypeFilter) => {
  if (typeFilter.value === next) return
  typeFilter.value = next
  void loadClasses()
}

const resetForm = () => {
  form.type = "admin"
  form.name = ""
  form.college = ""
  form.major = ""
  formError.value = ""
}

const openCreate = () => {
  formMode.value = "create"
  editing.value = null
  resetForm()
  formOpen.value = true
}

const openEdit = (item: ClassListItem) => {
  formMode.value = "edit"
  editing.value = item
  formError.value = ""
  form.type = String(item.type)
  form.name = item.name
  form.college = item.college
  form.major = item.major
  formOpen.value = true
}

const closeForm = () => {
  if (saving.value) return
  formOpen.value = false
}

const submitForm = async () => {
  if (saving.value) return
  const name = form.name.trim()
  if (!name) {
    formError.value = "班级名称不能为空"
    return
  }
  if (name.length > 128) {
    formError.value = "班级名称不能超过 128 字"
    return
  }
  saving.value = true
  formError.value = ""
  try {
    const response =
      formMode.value === "create"
        ? await API.admin.classes.create({
            type: form.type,
            name,
            college: form.college.trim(),
            major: form.major.trim(),
          })
        : await API.admin.classes.update({
            classId: editing.value?.id || 0,
            name,
            college: form.college.trim(),
            major: form.major.trim(),
          })
    if (!response.success) {
      formError.value = response.message || "保存班级失败"
      return
    }
    Toast.success(formMode.value === "create" ? "班级已创建" : "班级已更新")
    formOpen.value = false
    await loadClasses()
  } finally {
    saving.value = false
  }
}

const openMerge = (item: ClassListItem) => {
  mergeSource.value = item
  mergeTargetId.value = "0"
  mergeError.value = ""
  mergeOpen.value = true
}

const submitMerge = async () => {
  if (merging.value || !mergeSource.value) return
  const targetId = Number(mergeTargetId.value) || 0
  if (!targetId) return
  merging.value = true
  mergeError.value = ""
  try {
    const response = await API.admin.classes.merge(mergeSource.value.id, targetId)
    if (!response.success) {
      mergeError.value = response.message || "合并班级失败"
      return
    }
    Toast.success("合并成功，迁移 " + response.data.movedUsers + " 名成员")
    mergeOpen.value = false
    await loadClasses()
  } finally {
    merging.value = false
  }
}

const openDelete = (item: ClassListItem) => {
  deleteTarget.value = item
  deleteError.value = ""
  deleteOpen.value = true
}

const submitDelete = async () => {
  if (deleting.value || !deleteTarget.value) return
  deleting.value = true
  deleteError.value = ""
  try {
    const response = await API.admin.classes.remove(deleteTarget.value.id)
    if (!response.success) {
      deleteError.value = response.message || "删除班级失败"
      return
    }
    Toast.success("班级已归档")
    deleteOpen.value = false
    await loadClasses()
  } finally {
    deleting.value = false
  }
}

onMounted(async () => {
  await loadClasses()
})
</script>

<style scoped>
/* 只写布局；颜色字号走公共类。 */
.admin-toolbar {
  gap: 8px 16px;
  align-items: center;
}

.admin-title {
  display: flex;
  align-items: baseline;
  gap: 8px;
  flex-wrap: wrap;
}

.admin-title b {
  font-size: 15px;
  font-weight: var(--fw-bold);
  color: var(--ink);
}

.admin-actions {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.filter-row {
  display: flex;
  align-items: flex-end;
  gap: 12px;
  flex-wrap: wrap;
  padding: 4px 0 12px;
}

.admin-table-scroll {
  overflow-x: auto;
  min-width: 0;
}

.class-row {
  grid-template-columns:
    minmax(180px, 1.4fr) 88px 56px minmax(120px, 1fr) minmax(120px, 1fr)
    200px;
  height: 44px;
  min-width: 860px;
  padding: 0 4px;
}

.class-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: var(--fw-medium);
  color: var(--ink);
}

.class-cell {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--ink-3);
  font-size: 12px;
}

.class-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 6px;
  flex-wrap: nowrap;
}

.form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.form-span {
  grid-column: 1 / -1;
}

.form-grid .inp {
  height: 36px;
  font-size: 13px;
}

.admin-error {
  margin: 8px 0 0;
  color: var(--bad);
  font-size: 12px;
  line-height: 1.6;
}

.dlg-form {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.dlg-hint {
  margin: 0;
  line-height: 1.7;
}

.req {
  color: var(--bad);
  font-style: normal;
}

@media (max-width: 640px) {
  .admin-actions {
    margin-left: 0;
  }

  .form-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
