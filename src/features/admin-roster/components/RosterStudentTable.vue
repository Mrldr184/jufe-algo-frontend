<template>
  <section class="card" data-testid="roster-student-table">
    <div class="card-h">
      <div class="card-t">学生名单</div>
      <div class="card-s">学号与姓名以这份名单为准；可逐行纠正，也可按班型批量清空</div>
      <div class="r">
        <AppButton
          size="sm"
          variant="primary"
          data-testid="roster-student-create"
          @click="$emit('create')"
        >
          新增学生
        </AppButton>
      </div>
    </div>
    <div class="card-b">
      <div class="filters">
        <label class="fld">
          <span>名单类型</span>
          <select
            :value="query.kind ?? ''"
            data-testid="roster-student-kind"
            @change="setKind(($event.target as HTMLSelectElement).value)"
          >
            <option value="">全部类型</option>
            <option value="ADMIN">行政班</option>
            <option value="ELECTIVE">选课班</option>
          </select>
        </label>
        <label class="fld">
          <span>班级</span>
          <select
            :value="query.class_id ?? ''"
            data-testid="roster-student-class"
            @change="setClass(($event.target as HTMLSelectElement).value)"
          >
            <option value="">全部班级</option>
            <optgroup label="行政班">
              <option v-for="item in adminClasses" :key="item.id" :value="item.id">
                {{ item.name }}
              </option>
            </optgroup>
            <optgroup label="选课班">
              <option v-for="item in electiveClasses" :key="item.id" :value="item.id">
                {{ item.name }}
              </option>
            </optgroup>
          </select>
        </label>
        <label class="fld grow">
          <span>关键字（学号前缀 / 姓名）</span>
          <input
            v-model="keyword"
            type="search"
            data-testid="roster-student-keyword"
            placeholder="输入后回车筛选"
            @keyup.enter="applyKeyword"
            @change="applyKeyword"
          />
        </label>
        <div class="acts">
          <AppButton
            size="sm"
            :disabled="loading"
            data-testid="roster-student-refresh"
            @click="$emit('refresh')"
          >
            刷新
          </AppButton>
          <AppButton
            size="sm"
            variant="danger"
            data-testid="roster-clear-open"
            @click="$emit('clear')"
          >
            清空 / 删除名单…
          </AppButton>
        </div>
      </div>

      <p v-if="classesError" class="err" data-testid="roster-classes-error">{{ classesError }}</p>

      <AppTable
        :columns="columns"
        :rows="rows as unknown as Record<string, unknown>[]"
        :loading="loading"
        :error="error"
        :row-key="(row) => String((row as unknown as RosterStudent).student_id ?? '')"
        empty-title="没有匹配的名单学生"
        empty-description="换个筛选条件；名单为空时先到「导入名单」上传"
        @retry="$emit('refresh')"
      >
        <template #cell-name="{ row }">
          <LongText :text="student(row).name" />
        </template>
        <template #cell-college="{ row }">
          <LongText :text="student(row).college || '—'" />
        </template>
        <template #cell-major="{ row }">
          <LongText :text="student(row).major || '—'" />
        </template>
        <template #cell-admin_class="{ row }">
          {{ student(row).admin_class?.name ?? "—" }}
        </template>
        <template #cell-elective_class="{ row }">
          {{ student(row).elective_class?.name ?? "—" }}
        </template>
        <template #cell-account="{ row }">
          <span
            v-if="student(row).claimed"
            class="claimed"
            :data-testid="'roster-student-claim-' + student(row).student_id"
            :data-claimed="true"
          >
            {{ student(row).account?.username ?? "已认领" }}
          </span>
          <span
            v-else
            class="muted"
            :data-testid="'roster-student-claim-' + student(row).student_id"
            :data-claimed="false"
          >
            未认领
          </span>
        </template>
        <template #cell-actions="{ row }">
          <div class="row-acts">
            <AppButton
              size="sm"
              :data-testid="'roster-student-edit-' + student(row).student_id"
              @click="$emit('edit', student(row))"
            >
              编辑
            </AppButton>
            <AppButton
              size="sm"
              variant="danger"
              :data-testid="'roster-student-delete-' + student(row).student_id"
              @click="$emit('remove', student(row))"
            >
              删除
            </AppButton>
          </div>
        </template>
      </AppTable>

      <CursorPager
        :has-prev="hasPrev"
        :has-next="hasNext"
        :depth="depth"
        :disabled="loading"
        @prev="$emit('prev')"
        @next="$emit('next')"
      />
    </div>
  </section>
</template>

<script setup lang="ts">
/**
 * 学生名单表（名单管理）：筛选 kind / 班级 / 关键字，学号 keyset 游标分页。
 *
 * - 只读展示 + 行内「编辑 / 删除」入口；清空是作用域级操作，按钮打开清空对话框。
 * - 已认领显示用户名；未认领显示「未认领」（账号是 iam.users，名单行只是归属来源）。
 * - 五态由 AppTable / CursorPager 承担（空/加载/错误/无权限在页面层）。
 */
import { computed, ref, watch } from "vue"
import AppButton from "@/shared/ui/AppButton.vue"
import AppTable, { type TableColumn } from "@/shared/ui/AppTable.vue"
import CursorPager from "@/shared/ui/CursorPager.vue"
import LongText from "@/shared/ui/states/LongText.vue"
import type { RosterClassOption, RosterStudent, RosterStudentsQuery } from "../api"

const props = withDefaults(
  defineProps<{
    rows: RosterStudent[]
    query: RosterStudentsQuery
    classes?: RosterClassOption[]
    loading?: boolean
    error?: string
    classesError?: string
    hasPrev: boolean
    hasNext: boolean
    depth: number
  }>(),
  { classes: () => [], loading: false, error: "", classesError: "" },
)

const emit = defineEmits<{
  "update:query": [query: Partial<RosterStudentsQuery>]
  refresh: []
  prev: []
  next: []
  edit: [student: RosterStudent]
  remove: [student: RosterStudent]
  clear: []
  create: []
}>()

const columns: TableColumn[] = [
  { key: "student_id", title: "学号", width: "120px", hide: "640" },
  { key: "name", title: "姓名", primary: true },
  { key: "college", title: "学院", hide: "640" },
  { key: "major", title: "专业", hide: "640" },
  { key: "admin_class", title: "行政班", width: "140px", hide: "640" },
  { key: "elective_class", title: "选课班", width: "140px", hide: "640" },
  { key: "account", title: "账号", width: "140px", hide: "640" },
  { key: "actions", title: "操作", width: "150px" },
]

const adminClasses = computed(() => props.classes.filter((item) => item.type === "ADMIN"))
const electiveClasses = computed(() => props.classes.filter((item) => item.type === "ELECTIVE"))

const keyword = ref(props.query.keyword ?? "")
watch(
  () => props.query.keyword,
  (value) => {
    keyword.value = value ?? ""
  },
)

/** AppTable 行是 Record<string, unknown>；这里只做类型收窄，不做字段转换 */
const student = (row: Record<string, unknown>): RosterStudent => row as unknown as RosterStudent

const setKind = (kind: string): void =>
  emit("update:query", {
    kind: (kind || undefined) as RosterStudentsQuery["kind"],
    class_id: undefined,
  })

const setClass = (classId: string): void => {
  if (!classId) {
    emit("update:query", { class_id: undefined })
    return
  }
  const matched = props.classes.find((item) => item.id === classId)
  // 只选班级时，班型跟着班级走（后端允许只给 class_id）
  emit("update:query", {
    class_id: classId,
    kind: matched ? matched.type : props.query.kind,
  })
}

const applyKeyword = (event: Event): void => {
  const value = (event.target as HTMLInputElement).value.trim()
  emit("update:query", { keyword: value || undefined })
}
</script>

<style scoped>
.card-b {
  display: flex;
  flex-direction: column;
  gap: 12px;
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
.fld.grow {
  flex: 1;
  min-width: 200px;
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
.row-acts {
  display: flex;
  gap: 6px;
}
.muted {
  color: var(--ink-3);
  font-size: 12px;
}
.claimed {
  color: var(--ink-2);
  font-size: 12px;
}
.err {
  margin: 0;
  font-size: 12px;
  color: var(--bad);
}

@media (max-width: 640px) {
  :deep(.table) {
    table-layout: fixed;
  }
}
</style>
