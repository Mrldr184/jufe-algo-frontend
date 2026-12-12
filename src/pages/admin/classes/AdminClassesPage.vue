<template>
  <section class="page">
    <NoPermission v-if="forbidden" description="当前账号不是管理员，无法管理班级。" />

    <template v-else>
      <PageHeader :crumbs="crumbs">
        <AppButton size="sm" variant="primary" data-testid="create-class" @click="openCreate"
          >新建班级</AppButton
        >
        <AppButton size="sm" data-testid="merge-class" @click="mergeOpen = true"
          >合并班级</AppButton
        >
      </PageHeader>

      <div class="card">
        <div class="card-b">
          <div class="filters">
            <label class="fld">
              <span>类型</span>
              <select
                :value="query.type ?? ''"
                @change="setType(($event.target as HTMLSelectElement).value)"
              >
                <option value="">全部类型</option>
                <option value="ADMIN">行政班</option>
                <option value="ELECTIVE">选课班</option>
              </select>
            </label>
            <label class="fld">
              <span>状态</span>
              <select
                :value="query.status ?? ''"
                @change="setStatus(($event.target as HTMLSelectElement).value)"
              >
                <option value="">全部状态</option>
                <option value="ACTIVE">在用</option>
                <option value="ARCHIVED">已归档</option>
              </select>
            </label>
            <div class="acts">
              <AppButton size="sm" :disabled="loading" @click="refresh">刷新</AppButton>
            </div>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-b">
          <AdminClassesTable
            :rows="rows as unknown as Record<string, unknown>[]"
            :loading="loading"
            :error="errorText"
            @refresh="refresh"
            @members="openMembers"
            @edit="openEdit"
            @archive="confirmArchive"
          />
          <CursorPager
            :has-prev="hasPrev"
            :has-next="hasNext"
            :depth="depth"
            :disabled="loading"
            @prev="goPrev"
            @next="goNext"
          />
        </div>
      </div>
    </template>

    <ClassFormDialog
      :open="formOpen"
      :edit-target="editing"
      @close="formOpen = false"
      @saved="onSaved"
    />
    <ClassMembersDialog :open="membersOpen" :klass="membersTarget" @close="membersOpen = false" />
    <ClassMergeDialog
      :open="mergeOpen"
      :classes="rows"
      @close="mergeOpen = false"
      @merged="onMerged"
    />
  </section>
</template>

<script setup lang="ts">
/**
 * 班级管理页（W2-18 / 08 §2.5）。
 *
 * 归档=DELETE；后端在有成员时 409，页面直接把 problem.detail 呈现给管理员
 * （提示「先转班或合并」），不在前端猜测条件。
 */
import { onMounted, ref } from "vue"
import {
  AdminClassesTable,
  ClassFormDialog,
  ClassMembersDialog,
  ClassMergeDialog,
  useAdminClasses,
  type AdminClass,
} from "@/features/admin-classes"
import CursorPager from "@/shared/ui/CursorPager.vue"
import NoPermission from "@/shared/ui/states/NoPermission.vue"
import { toast } from "@/shared/utils/toast"
import PageHeader from "@/shared/ui/PageHeader.vue"

const crumbs = [{ label: "后台", to: "/dashboard" }, { label: "班级管理" }]

const {
  query,
  rows,
  loading,
  errorText,
  hasNext,
  hasPrev,
  depth,
  refresh,
  applyQuery,
  goNext,
  goPrev,
  archive,
} = useAdminClasses()

const forbidden = ref(false)
const formOpen = ref(false)
const editing = ref<AdminClass | null>(null)
const membersOpen = ref(false)
const membersTarget = ref<AdminClass | null>(null)
const mergeOpen = ref(false)

const setType = (type: string): void => void applyQuery({ type: (type || undefined) as never })
const setStatus = (status: string): void =>
  void applyQuery({ status: (status || undefined) as never })

const openCreate = (): void => {
  editing.value = null
  formOpen.value = true
}

const openEdit = (row: AdminClass): void => {
  editing.value = row
  formOpen.value = true
}

const openMembers = (row: AdminClass): void => {
  membersTarget.value = row
  membersOpen.value = true
}

const onSaved = (): void => {
  formOpen.value = false
  toast.success("已保存")
  void refresh()
}

const onMerged = (): void => {
  toast.success("已合并")
  void refresh()
}

const confirmArchive = async (row: AdminClass): Promise<void> => {
  const result = await archive(row.id)
  if (result.error) {
    if (result.error.includes("无权限")) forbidden.value = true
    toast.error(result.error)
    return
  }
  toast.success("已归档")
}

onMounted(() => {
  void refresh()
})
</script>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.card {
  border: 1px solid var(--line);
  border-radius: var(--r-card);
  background: var(--card);
}
.card-b {
  padding: 16px;
}
.filters {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 12px;
}
.fld {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 12px;
  color: var(--ink-2);
  min-width: 150px;
}
select {
  height: 34px;
  padding: 0 10px;
  border: 1px solid var(--line);
  border-radius: var(--r-ctl);
  background: var(--card);
  color: var(--ink);
  font-family: var(--font);
  font-size: 13px;
}
.acts {
  display: flex;
  gap: 8px;
}
</style>
