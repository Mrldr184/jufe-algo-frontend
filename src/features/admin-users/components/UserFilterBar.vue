<template>
  <div class="filters">
    <label v-if="!fixedRole" class="fld">
      <span>角色</span>
      <select
        data-testid="filter-role-select"
        :value="filters.role ?? ''"
        @change="setRole(($event.target as HTMLSelectElement).value)"
      >
        <option value="">全部角色</option>
        <option value="STUDENT">学生</option>
        <option value="ASSISTANT">助教</option>
        <option value="TEACHER">教师</option>
        <option value="ADMIN">管理员</option>
      </select>
    </label>

    <label class="fld">
      <span>状态</span>
      <select
        data-testid="filter-status-select"
        :value="filters.status ?? ''"
        @change="setStatus(($event.target as HTMLSelectElement).value)"
      >
        <option value="">全部状态</option>
        <option value="ACTIVE">正常</option>
        <option value="LEFT">离校</option>
        <option value="GRADUATED">毕业</option>
        <option value="DISABLED">已禁用</option>
      </select>
    </label>

    <label class="fld grow">
      <span>关键词（用户名 / 姓名）</span>
      <input
        :value="filters.keyword ?? ''"
        type="search"
        placeholder="输入后回车搜索"
        data-testid="filter-keyword"
        @keyup.enter="applyKeyword"
        @change="applyKeyword"
      />
    </label>

    <div class="acts">
      <AppButton
        size="sm"
        :disabled="loading"
        data-testid="filter-refresh"
        @click="$emit('refresh')"
        >刷新</AppButton
      >
      <AppButton size="sm" variant="ghost" data-testid="filter-reset" @click="$emit('reset')"
        >重置筛选</AppButton
      >
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * 用户列表筛选条（W2-18）。
 * 下拉即时生效；关键词回车/失焦生效（避免每个字符打一次请求）。
 */
import AppButton from "@/shared/ui/AppButton.vue"

interface FilterValue {
  role?: string
  status?: string
  keyword?: string
}

defineProps<{
  filters: FilterValue
  loading?: boolean
  /** 固定角色时隐藏角色下拉（教师账号页传 TEACHER） */
  fixedRole?: string
}>()

const emit = defineEmits<{
  "update:filters": [filters: FilterValue]
  refresh: []
  reset: []
}>()

const setRole = (role: string): void => emit("update:filters", { role: role || undefined })
const setStatus = (status: string): void => emit("update:filters", { status: status || undefined })
const applyKeyword = (event: Event): void => {
  const value = (event.target as HTMLInputElement).value.trim()
  emit("update:filters", { keyword: value || undefined })
}
</script>

<style scoped>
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
.fld.grow {
  flex: 1;
  min-width: 220px;
}
select,
input {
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
