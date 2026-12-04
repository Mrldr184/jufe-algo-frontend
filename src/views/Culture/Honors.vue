<template>
  <div class="stack">
    <div class="cd-top">
      <router-link class="link" to="/culture">← 文化</router-link>
    </div>

    <div class="strip honor-toolbar">
      <div class="honor-title">
        <b>荣誉墙</b>
        <span class="muted">国家级 / 省级 / 校级 / 社团获奖记录</span>
      </div>
      <div class="honor-actions">
        <span class="muted num">共 {{ total }} 条</span>
        <AppButton v-if="canManage" size="sm" variant="primary" @click="openCreate">
          新增荣誉
        </AppButton>
      </div>
    </div>

    <LoadingState
      v-if="loading && honors.length === 0"
      title="荣誉墙"
      subtitle="正在加载获奖记录"
    />

    <section v-else class="card">
      <div class="card-h">
        <div class="card-t">获奖记录</div>
        <div class="card-s hide-640">
          {{ canManage ? "教师/管理员可新增、修改、删除" : "只读" }}
        </div>
        <div class="r">
          <span v-if="loading" class="muted">加载中…</span>
        </div>
      </div>
      <div class="card-b">
        <ErrorState v-if="error" title="荣誉墙加载失败" :message="error" @retry="loadHonors" />
        <EmptyState
          v-else-if="!loading && honors.length === 0"
          icon="trophy"
          title="还没有荣誉记录"
          description="比赛获奖后，由教师/管理员在这里登记比赛名、奖项等级、成员与证书。"
        >
          <AppButton v-if="canManage" size="sm" variant="primary" @click="openCreate">
            新增荣誉
          </AppButton>
        </EmptyState>
        <div v-else class="honor-grid">
          <HonorCard
            v-for="honor in honors"
            :key="honor.id"
            :honor="honor"
            @preview-certificate="openCertificate"
          >
            <template v-if="canManage" #actions>
              <AppButton size="sm" @click="openEdit(honor)">编辑</AppButton>
              <AppButton size="sm" variant="danger" @click="openDelete(honor)">删除</AppButton>
            </template>
          </HonorCard>
        </div>
        <div v-if="totalPages > 1" class="pager">
          <AppButton size="sm" :disabled="loading || page <= 1" @click="changePage(page - 1)">
            上一页
          </AppButton>
          <span class="muted num">第 {{ page }} / {{ totalPages }} 页</span>
          <AppButton
            size="sm"
            :disabled="loading || page >= totalPages"
            @click="changePage(page + 1)"
          >
            下一页
          </AppButton>
        </div>
      </div>
    </section>

    <!-- 新增 / 编辑荣誉 -->
    <AppModal
      :open="formOpen"
      :title="formMode === 'create' ? '新增荣誉记录' : '编辑荣誉记录'"
      subtitle="比赛名 / 奖项等级 / 获奖成员 / 证书 / 关联长文"
      :width="640"
      @close="closeForm"
    >
      <div class="dlg-form">
        <div class="form-grid">
          <label class="fld form-span">
            <span>比赛名称 <em class="req">*</em></span>
            <input
              v-model="form.contestName"
              class="inp"
              type="text"
              maxlength="200"
              placeholder="如：2026 年 ICPC 亚洲区域赛（南京）"
              :disabled="saving"
            />
          </label>
          <label class="fld">
            <span>奖项等级 <em class="req">*</em></span>
            <input
              v-model="form.awardLevel"
              class="inp"
              type="text"
              maxlength="32"
              list="honor-level-options"
              placeholder="国家级 / 省级 / 校级 / 社团"
              :disabled="saving"
            />
            <datalist id="honor-level-options">
              <option value="国家级"></option>
              <option value="省级"></option>
              <option value="校级"></option>
              <option value="社团"></option>
            </datalist>
          </label>
          <label class="fld">
            <span>获奖时间</span>
            <input v-model="form.awardDate" class="inp" type="date" :disabled="saving" />
          </label>
          <label class="fld form-span">
            <span>比赛链接（可选，http/https）</span>
            <input
              v-model="form.link"
              class="inp"
              type="url"
              maxlength="1000"
              placeholder="https://…"
              :disabled="saving"
            />
          </label>
          <label class="fld">
            <span>关联荣誉长文 ID（可选）</span>
            <input
              v-model="form.articleId"
              class="inp"
              type="number"
              min="0"
              step="1"
              placeholder="0 = 不关联"
              :disabled="saving"
            />
          </label>
          <p class="form-span muted honor-hint">
            荣誉长文请在文化页以「荣誉墙」栏目创建（仅教师/管理员），创建成功后详情地址里的数字即长文
            ID。
          </p>
        </div>

        <div class="member-picker">
          <div class="member-head">
            <span class="fld-label">获奖成员</span>
            <span class="muted num">{{ members.length }} / 50 人</span>
          </div>
          <div v-if="members.length > 0" class="member-chips">
            <span v-for="member in members" :key="member.userId" class="member-chip">
              <span class="member-name">{{ member.name || "用户 #" + member.userId }}</span>
              <button
                type="button"
                class="member-remove"
                :disabled="saving"
                :aria-label="'移除成员 ' + member.name"
                @click="removeMember(member.userId)"
              >
                ×
              </button>
            </span>
          </div>
          <div class="member-search">
            <input
              v-model="memberKeyword"
              class="inp member-inp"
              type="search"
              maxlength="64"
              placeholder="按姓名搜索成员后添加"
              :disabled="saving"
              @keydown.enter.prevent="searchMembers"
            />
            <AppButton size="sm" :disabled="saving || memberLoading" @click="searchMembers">
              搜索
            </AppButton>
          </div>
          <p v-if="memberError" class="form-error-text">{{ memberError }}</p>
          <div v-if="memberResults.length > 0" class="member-results">
            <button
              v-for="member in memberResults"
              :key="member.userId"
              type="button"
              class="member-result"
              :disabled="saving || hasMember(member.userId)"
              @click="addMember(member)"
            >
              {{ member.name || "用户 #" + member.userId }}
              <span class="muted num">#{{ member.userId }}</span>
              <span v-if="hasMember(member.userId)" class="st ok">已添加</span>
              <span v-else class="link">添加</span>
            </button>
          </div>
        </div>

        <div class="fld">
          <span>证书照片（可选）</span>
          <ImageUploader
            v-model="form.certificateAssetId"
            v-model:url="certificatePreview"
            :disabled="saving"
            alt-text="证书照片"
            empty-text="暂无证书照片"
            hint="支持 JPG / PNG / WebP，自动压缩到 500KB 以内"
          />
        </div>
        <p v-if="formError" class="dlg-error">{{ formError }}</p>
      </div>
      <template #footer>
        <AppButton size="sm" :disabled="saving" @click="closeForm">取消</AppButton>
        <AppButton size="sm" variant="primary" :disabled="saving" @click="submitForm">
          {{ saving ? "保存中…" : "保存" }}
        </AppButton>
      </template>
    </AppModal>

    <!-- 删除确认 -->
    <AppModal
      :open="deleteOpen"
      title="删除荣誉记录？"
      subtitle="删除后不可恢复"
      @close="closeDelete"
    >
      <p class="dlg-hint">
        将删除「{{ deleteTarget?.contestName || "" }}」这条获奖记录；关联的荣誉长文不会被删除。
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
 * 荣誉墙（spec §9.1 / R12 / R22）：结构化获奖记录（比赛名 / 奖项等级 / 成员 / 时间 / 证书 / 链接 /
 * 关联荣誉长文）。所有登录用户只读；教师/管理员可新增 / 修改 / 删除（助教只读）。
 */
import { computed, onMounted, reactive, ref } from "vue"
import API, { type CultureHonorInfo, type CultureHonorInput } from "@/utils/api"
import { useUserStore } from "@/stores/user"
import Toast from "@/utils/toast"
import AppButton from "@/components/ui/AppButton.vue"
import AppModal from "@/components/ui/AppModal.vue"
import EmptyState from "@/components/states/EmptyState.vue"
import ErrorState from "@/components/states/ErrorState.vue"
import LoadingState from "@/components/states/LoadingState.vue"
import HonorCard from "@/components/culture/HonorCard.vue"
import ImageUploader from "@/components/culture/ImageUploader.vue"
import { cultureAssetUrl, emitCultureUpdated } from "@/utils/culture"

defineOptions({ name: "CultureHonors" })

const PAGE_SIZE = 9

interface MemberDraft {
  userId: number
  name: string
}

const userStore = useUserStore()
const canManage = computed(() => userStore.isAdmin || userStore.isTeacher)

const honors = ref<CultureHonorInfo[]>([])
const total = ref(0)
const page = ref(1)
const loading = ref(false)
const error = ref("")
const totalPages = computed(() => Math.max(1, Math.ceil(total.value / PAGE_SIZE)))

/* 新增 / 编辑表单 */
const formOpen = ref(false)
const formMode = ref<"create" | "edit">("create")
const editingId = ref(0)
const saving = ref(false)
const formError = ref("")
const members = ref<MemberDraft[]>([])
const certificatePreview = ref("")
const form = reactive({
  contestName: "",
  awardLevel: "",
  awardDate: "",
  link: "",
  articleId: "0",
  certificateAssetId: 0,
})

/* 成员搜索 */
const memberKeyword = ref("")
const memberResults = ref<MemberDraft[]>([])
const memberLoading = ref(false)
const memberError = ref("")

/* 删除 / 证书预览 */
const deleteOpen = ref(false)
const deleteTarget = ref<CultureHonorInfo | null>(null)
const deleting = ref(false)
const deleteError = ref("")
const certificateOpen = ref(false)
const certificateUrl = ref("")
const certificateTitle = ref("")

const loadHonors = async () => {
  loading.value = true
  error.value = ""
  try {
    const response = await API.core.culture.honors({ page: page.value, pageSize: PAGE_SIZE })
    if (!response.success) {
      error.value = response.message || "获取荣誉墙失败"
      return
    }
    honors.value = response.data.list
    total.value = response.data.total
    page.value = response.data.page
  } finally {
    loading.value = false
  }
}

const changePage = (next: number) => {
  if (loading.value) return
  const target = Math.min(Math.max(1, next), totalPages.value)
  if (target === page.value) return
  page.value = target
  void loadHonors()
}

const resetForm = () => {
  form.contestName = ""
  form.awardLevel = ""
  form.awardDate = ""
  form.link = ""
  form.articleId = "0"
  form.certificateAssetId = 0
  certificatePreview.value = ""
  members.value = []
  memberKeyword.value = ""
  memberResults.value = []
  memberError.value = ""
  formError.value = ""
}

const openCreate = () => {
  if (!canManage.value) return
  resetForm()
  formMode.value = "create"
  editingId.value = 0
  formOpen.value = true
}

const openEdit = (honor: CultureHonorInfo) => {
  if (!canManage.value) return
  resetForm()
  formMode.value = "edit"
  editingId.value = honor.id
  form.contestName = honor.contestName
  form.awardLevel = honor.awardLevel
  form.awardDate = honor.awardDate || ""
  form.link = honor.link || ""
  form.articleId = String(honor.articleId || 0)
  form.certificateAssetId = honor.certificateAssetId || 0
  certificatePreview.value = honor.certificateUrl || cultureAssetUrl(honor.certificateAssetId)
  members.value = (honor.members || []).map((member) => ({
    userId: Number(member.userId) || 0,
    name: String(member.name || member.username || ""),
  }))
  formOpen.value = true
}

const closeForm = () => {
  if (saving.value) return
  formOpen.value = false
}

const hasMember = (userId: number): boolean =>
  members.value.some((member) => member.userId === Number(userId))

const addMember = (member: MemberDraft) => {
  if (hasMember(member.userId)) return
  if (members.value.length >= 50) {
    memberError.value = "获奖成员不能超过 50 人"
    return
  }
  members.value = members.value.concat({ userId: member.userId, name: member.name })
}

const removeMember = (userId: number) => {
  members.value = members.value.filter((member) => member.userId !== Number(userId))
}

const searchMembers = async () => {
  const keyword = memberKeyword.value.trim()
  if (!keyword || memberLoading.value) return
  memberLoading.value = true
  memberError.value = ""
  try {
    const response = await API.user.profile.getByName(keyword)
    if (!response.success) {
      memberError.value = response.message || "搜索成员失败"
      memberResults.value = []
      return
    }
    memberResults.value = (response.data.list || []).map((item) => ({
      userId: Number(item.userId) || 0,
      name: String(item.name || ""),
    }))
  } finally {
    memberLoading.value = false
  }
}

const validateForm = (): boolean => {
  formError.value = ""
  const contestName = form.contestName.trim()
  const awardLevel = form.awardLevel.trim()
  if (!contestName) {
    formError.value = "比赛名称不能为空"
    return false
  }
  if (contestName.length > 200) {
    formError.value = "比赛名称不能超过 200 字"
    return false
  }
  if (!awardLevel) {
    formError.value = "奖项等级不能为空"
    return false
  }
  if (awardLevel.length > 32) {
    formError.value = "奖项等级不能超过 32 字"
    return false
  }
  const link = form.link.trim()
  if (link && !/^https?:\/\//i.test(link)) {
    formError.value = "比赛链接必须以 http:// 或 https:// 开头"
    return false
  }
  if (link.length > 1000) {
    formError.value = "比赛链接不能超过 1000 字"
    return false
  }
  return true
}

const submitForm = async () => {
  if (saving.value || !validateForm()) return
  saving.value = true
  try {
    const payload: CultureHonorInput = {
      contestName: form.contestName.trim(),
      awardLevel: form.awardLevel.trim(),
      memberUserIds: members.value.map((member) => member.userId),
      awardDate: form.awardDate,
      certificateAssetId: form.certificateAssetId,
      articleId: Math.max(0, Math.floor(Number(form.articleId) || 0)),
      link: form.link.trim(),
    }
    const response =
      formMode.value === "edit"
        ? await API.core.culture.honorUpdate({ ...payload, id: editingId.value })
        : await API.core.culture.honorCreate(payload)
    if (!response.success) {
      formError.value = response.message || "保存荣誉记录失败"
      return
    }
    Toast.success(formMode.value === "edit" ? "荣誉记录已更新" : "荣誉记录已新增")
    emitCultureUpdated()
    formOpen.value = false
    await loadHonors()
  } finally {
    saving.value = false
  }
}

const openDelete = (honor: CultureHonorInfo) => {
  if (!canManage.value) return
  deleteTarget.value = honor
  deleteError.value = ""
  deleteOpen.value = true
}

const closeDelete = () => {
  if (deleting.value) return
  deleteOpen.value = false
  deleteTarget.value = null
}

const submitDelete = async () => {
  if (!deleteTarget.value || deleting.value) return
  deleting.value = true
  deleteError.value = ""
  try {
    const response = await API.core.culture.honorDelete(deleteTarget.value.id)
    if (!response.success) {
      deleteError.value = response.message || "删除荣誉记录失败"
      return
    }
    Toast.success("荣誉记录已删除")
    deleteOpen.value = false
    deleteTarget.value = null
    emitCultureUpdated()
    await loadHonors()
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

onMounted(() => {
  void loadHonors()
})
</script>

<style scoped>
/* 只写布局；颜色字号走公共类。 */
.honor-toolbar {
  gap: 8px 16px;
  align-items: center;
}

.honor-title {
  display: flex;
  align-items: baseline;
  gap: 8px;
  flex-wrap: wrap;
}

.honor-title b {
  font-size: 14px;
  font-weight: var(--fw-bold);
  color: var(--ink);
}

.honor-actions {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 8px;
}

.honor-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.pager {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 12px;
  padding-top: 12px;
}

.dlg-form {
  display: flex;
  flex-direction: column;
  gap: 12px;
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

.honor-hint {
  margin: -4px 0 0;
  line-height: 1.6;
}

.member-picker {
  border: 1px solid var(--line-soft);
  border-radius: var(--r-ctl);
  padding: 8px 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.member-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.fld-label {
  font-size: 12px;
  color: var(--ink-2);
}

.member-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.member-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 24px;
  padding: 0 4px 0 10px;
  border-radius: var(--r-pill);
  border: 1px solid var(--line);
  background: var(--card-2);
  font-size: 11px;
  color: var(--ink-2);
}

.member-name {
  max-width: 160px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.member-remove {
  width: 18px;
  height: 18px;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: var(--ink-3);
  font-size: 14px;
  line-height: 18px;
  padding: 0;
  cursor: pointer;
}

.member-remove:hover:not(:disabled) {
  color: var(--bad);
  background: var(--bad-soft);
}

.member-search {
  display: flex;
  align-items: center;
  gap: 8px;
}

.member-inp {
  flex: 1;
  height: 32px;
  font-size: 12px;
}

.member-results {
  display: flex;
  flex-direction: column;
  max-height: 160px;
  overflow-y: auto;
}

.member-result {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 34px;
  padding: 2px 4px;
  border: 0;
  border-bottom: 1px solid var(--line-soft);
  background: transparent;
  font-family: var(--font);
  font-size: 12px;
  color: var(--ink-2);
  cursor: pointer;
  text-align: left;
}

.member-result:last-child {
  border-bottom: 0;
}

.member-result:disabled {
  cursor: not-allowed;
  opacity: 0.7;
}

.member-result .link {
  margin-left: auto;
}

.form-error-text {
  margin: 0;
  color: var(--bad);
  font-size: 12px;
}

.dlg-hint {
  margin: 0;
  line-height: 1.7;
}

.dlg-error {
  margin: 0;
  color: var(--bad);
  font-size: 12px;
}

.cert-preview {
  display: block;
  width: 100%;
  height: auto;
  border-radius: var(--r-ctl);
}

.req {
  color: var(--bad);
  font-style: normal;
}

@media (max-width: 1024px) {
  .honor-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 640px) {
  .form-grid {
    grid-template-columns: minmax(0, 1fr);
  }

  .honor-actions {
    margin-left: 0;
  }
}
</style>
