<template>
  <section class="page" :class="{ embedded }">
    <NoPermission v-if="forbidden" description="只有管理员可以查看操作日志。" />

    <template v-else>
      <PageHeader v-if="!embedded" :crumbs="crumbs" />

      <div class="card">
        <div class="card-b">
          <form class="filters" data-testid="filters" @submit.prevent="apply">
            <label class="fld">
              <span>操作者 ID</span>
              <input
                v-model="draft.actorId"
                type="text"
                placeholder="精确匹配"
                data-testid="filter-actor"
              />
            </label>

            <label class="fld">
              <span>动作</span>
              <input v-model="draft.action" type="text" data-testid="filter-action" />
            </label>

            <label class="fld">
              <span>目标类型</span>
              <select v-model="draft.targetType" data-testid="filter-target-type">
                <option value="">全部类型</option>
                <option v-for="item in TARGET_TYPES" :key="item.value" :value="item.value">
                  {{ item.label }}
                </option>
              </select>
            </label>

            <label class="fld">
              <span>起始时间（含）</span>
              <input v-model="draft.from" type="datetime-local" data-testid="filter-from" />
            </label>

            <label class="fld">
              <span>结束时间（不含）</span>
              <input v-model="draft.to" type="datetime-local" data-testid="filter-to" />
            </label>

            <div class="acts">
              <AppButton
                variant="primary"
                size="sm"
                type="submit"
                :disabled="loading"
                data-testid="filter-apply"
              >
                查询
              </AppButton>
              <AppButton
                size="sm"
                variant="ghost"
                type="button"
                data-testid="filter-reset"
                @click="reset"
              >
                重置
              </AppButton>
            </div>
          </form>

          <p v-if="filterError" class="bad" data-testid="filter-error">{{ filterError }}</p>
        </div>
      </div>

      <div class="card">
        <div class="card-b">
          <OperationLogsTable
            :rows="rows"
            :loading="loading"
            :error-text="errorText"
            @detail="openDetail"
            @refresh="refresh"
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

    <OperationLogDetailDrawer :open="detailOpen" :log="current" @close="detailOpen = false" />
  </section>
</template>

<script setup lang="ts">
/**
 * 后台「操作日志」页（W5 ADM/OPS 审计部分）。
 *
 * 权限：仅管理员（父路由 /dashboard/system 的 meta.requiresRole=admin，本页是 tab 内嵌组件）；页面自身也按接口 403 走「无权限」五态 —— 隐藏入口不等于权限。
 * 筛选：actor_id / action / target_type / from / to（AND 组合，from/to 为左闭右开）；
 * 分页：keyset 游标（不显示总页数）；行点击打开只读详情抽屉（detail 已是脱敏后的对象）。
 */
import { onMounted, ref } from "vue"
import {
  OperationLogDetailDrawer,
  OperationLogsTable,
  emptyOperationLogFilters,
  useOperationLogs,
  type OperationLog,
  type OperationLogFilters,
} from "@/features/admin-ops"
import AppButton from "@/shared/ui/AppButton.vue"
import CursorPager from "@/shared/ui/CursorPager.vue"
import NoPermission from "@/shared/ui/states/NoPermission.vue"
import PageHeader from "@/shared/ui/PageHeader.vue"

const crumbs = [{ label: "后台", to: "/dashboard" }, { label: "操作日志" }]

/** embedded=true 时由父页面（A11 运维页）提供标题，本组件只渲染筛选 + 表格 + 抽屉 */
withDefaults(defineProps<{ embedded?: boolean }>(), { embedded: false })

/** 契约给的 target_type 取值（还有其他后缀由后端演进，留「全部类型」即可） */
const TARGET_TYPES = [
  { value: "user", label: "用户" },
  { value: "class", label: "班级" },
  { value: "team", label: "团队" },
  { value: "task", label: "作业/任务" },
  { value: "export_job", label: "导出作业" },
  { value: "system_config", label: "系统配置" },
]

const {
  rows,
  loading,
  errorText,
  filterError,
  forbidden,
  hasNext,
  hasPrev,
  depth,
  refresh,
  applyFilters,
  resetFilters,
  goNext,
  goPrev,
} = useOperationLogs()

/** 筛选栏草稿：点「查询」才提交（避免每个字符打一次请求） */
const draft = ref<OperationLogFilters>(emptyOperationLogFilters())
const detailOpen = ref(false)
const current = ref<OperationLog | null>(null)

const apply = async (): Promise<void> => {
  await applyFilters({ ...draft.value })
}

const reset = async (): Promise<void> => {
  draft.value = emptyOperationLogFilters()
  await resetFilters()
}

const openDetail = (log: OperationLog): void => {
  current.value = log
  detailOpen.value = true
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
  min-width: 160px;
  font-size: 12px;
  color: var(--ink-2);
}
input,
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
input:focus-visible,
select:focus-visible {
  outline: none;
  box-shadow: var(--focus-ring);
}
.acts {
  display: flex;
  gap: 8px;
}
.bad {
  margin: 12px 0 0;
  color: var(--bad);
  font-size: 12px;
}
</style>
