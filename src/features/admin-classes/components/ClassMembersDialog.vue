<template>
  <AppModal
    :open="open"
    :title="'成员：' + (klass?.name ?? '')"
    subtitle="只显示账号基本信息"
    :width="620"
    @close="$emit('close')"
  >
    <div class="body">
      <ErrorState v-if="errorText" title="成员加载失败" :message="errorText" @retry="load" />

      <AppTable
        :columns="columns"
        :rows="rows"
        :loading="loading"
        :row-key="(row) => String(row.id ?? '')"
        empty-title="这个班还没有成员"
        empty-description="导入名单或转班后会出现在这里"
      >
        <template #cell-name="{ row }">
          <LongText :text="String(row.name ?? '') || '—'" />
        </template>
        <template #cell-role="{ row }">{{ userRoleLabel(row.role) }}</template>
        <template #cell-status="{ row }">
          <span class="st" :class="statusTone(row.status)">{{ statusText(row.status) }}</span>
        </template>
      </AppTable>

      <CursorPager
        :has-prev="hasPrev"
        :has-next="hasNext"
        :depth="depth"
        :disabled="loading"
        @prev="goPrev"
        @next="goNext"
      />
    </div>
  </AppModal>
</template>

<script setup lang="ts">
/**
 * 班级成员弹窗（W2-18）。
 *
 * **刻意不展示学号与邮箱**：成员列表这两列为空，所以列定义里干脆不出现，
 * 避免「有列全空」的误导。
 */
import { computed, watch } from "vue"
import AppModal from "@/shared/ui/AppModal.vue"
import AppTable, { type TableColumn } from "@/shared/ui/AppTable.vue"
import CursorPager from "@/shared/ui/CursorPager.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import LongText from "@/shared/ui/states/LongText.vue"
import { statusText, statusTone } from "@/shared/utils/adminLabels"
import { userRoleLabel } from "@/shared/utils/role"
import { useCursorList } from "@/shared/composables/useCursorList"
import { listClassMembers, type AdminClass } from "../api"

const props = defineProps<{ open: boolean; klass: AdminClass | null }>()
defineEmits<{ close: [] }>()

const columns: TableColumn[] = [
  { key: "username", title: "用户名" },
  { key: "name", title: "姓名" },
  { key: "role", title: "角色" },
  { key: "status", title: "状态" },
]

const list = useCursorList({
  fetchPage: async (cursor) => {
    if (!props.klass) return { data: null, problem: null }
    return listClassMembers(props.klass.id, { limit: 50, ...(cursor ? { cursor } : {}) })
  },
})

const rows = computed(() => list.rows.value as unknown as Record<string, unknown>[])
const { loading, errorText, hasNext, hasPrev, depth, goNext, goPrev } = list

const load = async (): Promise<void> => {
  list.resetTrail()
  await list.load()
}

watch(
  () => [props.open, props.klass?.id] as const,
  ([open]) => {
    if (open) void load()
    else list.clear()
  },
)
</script>

<style scoped>
.body {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
</style>
