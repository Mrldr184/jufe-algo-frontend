<template>
  <section class="page" :class="{ embedded }">
    <NoPermission v-if="forbidden" description="只有管理员可以查看系统配置。" />

    <template v-else>
      <PageHeader v-if="!embedded" :crumbs="crumbs">
        <AppButton size="sm" :disabled="loading" data-testid="config-refresh" @click="load">
          刷新
        </AppButton>
      </PageHeader>

      <p class="sensitive" data-testid="sensitive-note">
        敏感值不回显，仅管理员可见；保存后立即生效。
      </p>

      <div class="card">
        <SystemConfigTable
          :rows="rows"
          :loading="loading"
          :error-text="errorText"
          @edit="openEditor"
          @refresh="load"
        />
        <div class="card-foot config-foot"></div>
      </div>
    </template>

    <SystemConfigEditorDrawer
      :open="editorOpen"
      :config-key="editingKey"
      :detail="detail"
      :model-value="draft"
      :loading="detailLoading"
      :error="detailError"
      :field-error="fieldError"
      :save-error="saveError"
      :saving="saving"
      @update:model-value="setDraft"
      @close="closeEditor"
      @retry="retryDetail"
      @save="requestSave"
    />

    <ConfirmDialog
      :open="confirmOpen"
      title="确认写入系统配置"
      :message="confirmMessage"
      confirm-text="确认写入"
      :busy="saving"
      @confirm="commitSave"
      @cancel="confirmOpen = false"
    />
  </section>
</template>

<script setup lang="ts">
/**
 * 后台「系统配置」页。
 *
 * 权限：仅管理员（父路由 /dashboard/system 的 meta.requiresRole=admin，本页是 tab 内嵌组件）；列表 403 → 「无权限」五态。
 * 敏感值：列表接口契约上不回显 value，只有点开某个 key 才 GET 单键；
 * 编辑用 textarea JSON 编辑器，提交顺序是「语法校验 → 已知键形状校验 → 二次确认 → PATCH」，
 * 422/400 归到字段错误。保存成功 toast 提示并刷新列表（更新 updated_at/updated_by）。
 */
import { computed, onMounted, ref } from "vue"
import { SystemConfigEditorDrawer, SystemConfigTable, useSystemConfigs } from "@/features/admin-ops"
import AppButton from "@/shared/ui/AppButton.vue"
import ConfirmDialog from "@/shared/ui/ConfirmDialog.vue"
import NoPermission from "@/shared/ui/states/NoPermission.vue"

/** embedded=true 时由父页面（运维页）提供标题，本组件只渲染配置表 + 编辑抽屉 */
withDefaults(defineProps<{ embedded?: boolean }>(), { embedded: false })
import { toast } from "@/shared/utils/toast"
import PageHeader from "@/shared/ui/PageHeader.vue"

const crumbs = [{ label: "后台", to: "/dashboard" }, { label: "系统配置" }]

const {
  keys,
  loading,
  errorText,
  forbidden,
  editorOpen,
  editingKey,
  detail,
  detailLoading,
  detailError,
  draft,
  fieldError,
  saveError,
  saving,
  load,
  openEditor,
  retryDetail,
  closeEditor,
  setDraft,
  prepareSave,
  save,
} = useSystemConfigs()

/** AppTable 的行类型是 Record<string, unknown>，这里做一次只读投影 */
const rows = computed(() => keys.value as unknown as Record<string, unknown>[])

const confirmOpen = ref(false)
const confirmMessage = computed(() => `保存系统配置「${editingKey.value}」后将立即生效，确认写入？`)

/** 保存前先跑纯前端校验；通过才弹二次确认 */
const requestSave = (): void => {
  if (saving.value) return
  if (prepareSave()) confirmOpen.value = true
}

const commitSave = async (): Promise<void> => {
  confirmOpen.value = false
  const saved = await save()
  if (!saved) return
  toast.success("系统配置已保存")
  closeEditor()
  await load()
}

onMounted(() => {
  void load()
})
</script>

<style scoped>
/* 配置表没有分页，也保留卡脚底部留白，避免末行边框贴住卡片底边。 */
.config-foot {
  padding-top: 0;
}
.sensitive {
  margin: 0;
  padding: 8px 12px;
  border: 1px solid var(--line);
  border-radius: var(--r-ctl);
  background: color-mix(in srgb, var(--warn) 12%, transparent);
  color: var(--warn);
  font-size: 12px;
  line-height: 18px;
}
</style>
