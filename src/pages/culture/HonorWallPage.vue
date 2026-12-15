<template>
  <section class="page">
    <PageHeader :crumbs="crumbs">
      <AppButton size="sm" :disabled="loading" @click="refresh">刷新</AppButton>
      <AppButton size="sm" @click="goCulture">文化天地</AppButton>
      <AppButton
        v-if="canManage"
        size="sm"
        variant="primary"
        data-testid="honor-add"
        @click="openCreate"
      >
        新增荣誉
      </AppButton>
    </PageHeader>

    <LoadingState v-if="loading" title="正在读取荣誉墙" />
    <ErrorState
      v-else-if="errorText"
      title="荣誉墙加载失败"
      :message="errorText"
      @retry="refresh"
    />
    <div v-else-if="items.length === 0" class="card" data-testid="honor-empty">
      <EmptyState
        icon="trophy"
        title="还没有荣誉记录"
        description="比赛获奖后，由管理员或教师登记到荣誉墙"
      >
        <AppButton v-if="canManage" size="sm" variant="primary" @click="openCreate">
          新增荣誉
        </AppButton>
      </EmptyState>
    </div>

    <template v-else>
      <div class="grid" data-testid="honor-list">
        <HonorCard
          v-for="item in items"
          :key="item.id"
          :honor="item"
          :can-manage="canManage"
          @edit="openEdit(item)"
          @remove="askRemove(item)"
        />
      </div>

      <p v-if="moreError" class="bad" data-testid="honor-more-error">{{ moreError }}</p>
      <div class="more">
        <AppButton
          v-if="hasMore"
          size="sm"
          :disabled="loadingMore"
          data-testid="honor-load-more"
          @click="loadMore"
        >
          {{ loadingMore ? "加载中…" : "加载更多" }}
        </AppButton>
        <span v-else class="muted">已经到底了</span>
      </div>
    </template>

    <HonorFormDialog
      :open="formOpen"
      :honor="editing"
      :submitting="saving"
      :server-error="formError"
      @close="closeForm"
      @submit="submitHonor"
    />

    <AppModal
      :open="pendingDelete !== null"
      title="删除荣誉"
      :subtitle="pendingDelete?.contest_name ?? ''"
      @close="closeDelete"
    >
      <p>
        确认删除《{{
          pendingDelete?.contest_name
        }}》这条荣誉记录？删除后不可恢复；关联长文与证书图片不会被删除。
      </p>
      <p v-if="deleteError" class="bad" data-testid="honor-delete-error">{{ deleteError }}</p>
      <template #footer>
        <AppButton size="sm" :disabled="deleting" @click="closeDelete">取消</AppButton>
        <AppButton
          size="sm"
          variant="danger"
          :disabled="deleting"
          data-testid="honor-delete-confirm"
          @click="confirmDelete"
        >
          {{ deleting ? "删除中…" : "确认删除" }}
        </AppButton>
      </template>
    </AppModal>
  </section>
</template>

<script setup lang="ts">
/**
 * 荣誉墙（W5-09，/culture/honors）。
 *
 * - 所有登录用户可读；新增/编辑/删除仅 culture.honor_write（管理员/教师）；
 * - 成员删号后 members[].name 为 null，卡片显示「未知用户」；
 * - 关联长文没有「列出 HONOR 文章」的契约接口，表单手填 UUID，目标不存在时 422 透出；
 * - 删除物理生效（无软删），操作前二次确认。
 */
import { computed, onMounted, ref } from "vue"
import { useRouter } from "vue-router"
import { useAuthStore } from "@/shared/stores/auth"
import { toast } from "@/shared/utils/toast"
import AppButton from "@/shared/ui/AppButton.vue"
import AppModal from "@/shared/ui/AppModal.vue"
import LoadingState from "@/shared/ui/states/LoadingState.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import EmptyState from "@/shared/ui/states/EmptyState.vue"
import {
  HonorCard,
  HonorFormDialog,
  canWriteCultureHonor,
  createCultureHonor,
  cultureHonorErrorText,
  deleteCultureHonor,
  updateCultureHonor,
  useHonors,
  type CultureHonor,
  type CultureHonorCreateRequest,
} from "@/features/culture"
import PageHeader from "@/shared/ui/PageHeader.vue"

const crumbs = [{ label: "荣誉墙" }]

const router = useRouter()
const auth = useAuthStore()
const canManage = computed(() => canWriteCultureHonor(auth.role))

const {
  items,
  loading,
  loadingMore,
  errorText,
  moreError,
  hasMore,
  refresh,
  loadMore,
  removeItem,
} = useHonors()

/* ---- 新增 / 编辑 ---- */
const formOpen = ref(false)
const editing = ref<CultureHonor | null>(null)
const saving = ref(false)
const formError = ref("")

const openCreate = (): void => {
  editing.value = null
  formError.value = ""
  formOpen.value = true
}

const openEdit = (honor: CultureHonor): void => {
  editing.value = honor
  formError.value = ""
  formOpen.value = true
}

const closeForm = (): void => {
  if (saving.value) return
  formOpen.value = false
}

const submitHonor = async (payload: CultureHonorCreateRequest): Promise<void> => {
  saving.value = true
  formError.value = ""
  const result = editing.value
    ? await updateCultureHonor(editing.value.id, payload)
    : await createCultureHonor(payload)
  saving.value = false
  if (result.problem) {
    formError.value = cultureHonorErrorText(result.problem)
    return
  }
  toast.success(editing.value ? "荣誉已更新" : "荣誉已新增")
  formOpen.value = false
  await refresh()
}

/* ---- 删除 ---- */
const pendingDelete = ref<CultureHonor | null>(null)
const deleting = ref(false)
const deleteError = ref("")

const askRemove = (honor: CultureHonor): void => {
  pendingDelete.value = honor
  deleteError.value = ""
}

const closeDelete = (): void => {
  if (deleting.value) return
  pendingDelete.value = null
}

const confirmDelete = async (): Promise<void> => {
  const current = pendingDelete.value
  if (!current) return
  deleting.value = true
  deleteError.value = ""
  const result = await deleteCultureHonor(current.id)
  deleting.value = false
  if (result.problem) {
    deleteError.value = cultureHonorErrorText(result.problem)
    return
  }
  removeItem(current.id)
  pendingDelete.value = null
  toast.success("已删除《" + current.contest_name + "》")
}

const goCulture = (): void => {
  void router.push("/culture")
}

onMounted(() => {
  void refresh()
})
</script>

<style scoped>
.grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}

.more {
  display: flex;
  justify-content: center;
  align-items: center;
  min-height: 40px;
}

.bad {
  margin: 0;
  color: var(--bad);
  font-size: 12px;
}

.muted {
  color: var(--ink-3);
  font-size: 12px;
}

@media (max-width: 1024px) {
  .grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
