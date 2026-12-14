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
import { computed, ref, watch } from "vue"
import AppModal from "@/shared/ui/AppModal.vue"
import AppTable, { type TableColumn } from "@/shared/ui/AppTable.vue"
import CursorPager from "@/shared/ui/CursorPager.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import LongText from "@/shared/ui/states/LongText.vue"
import { statusText, statusTone } from "@/shared/utils/adminLabels"
import { userRoleLabel } from "@/shared/utils/role"
import {
  hasNextPage,
  hasPrevPage,
  nextCursorOf,
  trailBack,
  trailDepth,
  trailForward,
  trailHasPrev,
  trailReset,
  type CursorTrail,
} from "@/shared/utils/cursor"
import { listClassMembers, type AdminClass, type ClassMembersPage } from "../api"
import { problemMessage } from "@/shared/api/problem"

const props = defineProps<{ open: boolean; klass: AdminClass | null }>()
defineEmits<{ close: [] }>()

const columns: TableColumn[] = [
  { key: "username", title: "用户名" },
  { key: "name", title: "姓名" },
  { key: "role", title: "角色" },
  { key: "status", title: "状态" },
]

const rows = ref<Record<string, unknown>[]>([])
const page = ref<ClassMembersPage | null>(null)
const trail = ref<CursorTrail>(trailReset())
const loading = ref(false)
const errorText = ref("")

const hasNext = computed(() => hasNextPage(page.value))
const hasPrev = computed(() => trailHasPrev(trail.value) || hasPrevPage(page.value))
const depth = computed(() => trailDepth(trail.value))

const fetchPage = async (cursor?: string): Promise<void> => {
  if (!props.klass) return
  loading.value = true
  errorText.value = ""
  const result = await listClassMembers(props.klass.id, {
    limit: 50,
    ...(cursor ? { cursor } : {}),
  })
  loading.value = false
  if (result.problem) {
    rows.value = []
    page.value = null
    errorText.value = problemMessage(result.problem)
    return
  }
  rows.value = (result.data?.items ?? []) as Record<string, unknown>[]
  page.value = result.data
}

const load = async (): Promise<void> => {
  trail.value = trailReset()
  await fetchPage()
}

const goNext = async (): Promise<void> => {
  const cursor = nextCursorOf(page.value)
  if (!cursor || !page.value?.next) return
  trail.value = trailForward(trail.value, page.value.next)
  await fetchPage(cursor)
}

const goPrev = async (): Promise<void> => {
  const previous = trailBack(trail.value)
  trail.value = previous
  const index = previous.current?.indexOf("cursor=") ?? -1
  await fetchPage(index >= 0 ? previous.current?.slice(index + "cursor=".length) : undefined)
}

watch(
  () => [props.open, props.klass?.id] as const,
  ([open]) => {
    if (open) void load()
    else {
      rows.value = []
      page.value = null
      errorText.value = ""
    }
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
