<template>
  <div class="card" data-testid="task-progress">
    <div class="card-h">
      <div class="card-t">成员进度</div>
      <div v-if="progress" class="r">
        <template v-if="progress.totals.total === 0">
          <span class="muted" data-testid="task-progress-no-members">暂无成员</span>
        </template>
        <template v-else>
          <span class="num">{{ progress.totals.done }}/{{ progress.totals.total }}</span>
          <span class="muted">· {{ nullablePercentText(progress.totals.percent) }}</span>
        </template>
        <span class="st" :class="fromSnapshot ? 'none' : 'ok'" data-testid="task-progress-source">
          {{ fromSnapshot ? "归档快照（只读）" : "实时判定" }}
        </span>
      </div>
    </div>
    <div class="card-b">
      <LoadingState v-if="loading && !progress" title="成员进度" :height="90" />
      <ErrorState
        v-else-if="errorText"
        title="进度加载失败"
        :message="errorText"
        @retry="$emit('retry')"
      />
      <template v-else-if="progress">
        <p class="member-count" data-testid="task-progress-member-count">
          {{ memberCountText }}
        </p>
        <div v-if="members.length > 0" class="progress-tools">
          <label class="field">
            <span class="stat-label">班级</span>
            <select
              :value="effectiveClassFilter"
              data-testid="task-class-filter"
              @change="onClassFilterChange"
            >
              <option v-for="option in classOptions" :key="option.value" :value="option.value">
                {{ option.label }}
              </option>
            </select>
          </label>
          <label class="field">
            <span class="stat-label">排序</span>
            <select :value="selectedSort" data-testid="task-progress-sort" @change="onSortChange">
              <option
                v-for="option in PROGRESS_SORT_OPTIONS"
                :key="option.value"
                :value="option.value"
              >
                {{ option.label }}
              </option>
            </select>
          </label>
        </div>
        <div
          v-if="showClassSummary"
          class="class-summary stat-tile"
          data-testid="task-class-summary"
        >
          <div class="class-summary-title">
            <span class="card-t">{{ selectedClassLabel }}</span>
            <span class="muted">班级统计</span>
          </div>
          <div class="class-summary-items">
            <span class="class-summary-item">
              <span class="muted">人数</span>
              <b class="num" data-testid="task-class-total">{{ classSummary.total }}</b>
            </span>
            <span class="class-summary-item">
              <span class="muted">全部完成人数</span>
              <b class="num" data-testid="task-class-completed">{{ classSummary.completed }}</b>
            </span>
            <span class="class-summary-item">
              <span class="muted">未完成人数</span>
              <b class="num" data-testid="task-class-incomplete">{{ classSummary.incomplete }}</b>
            </span>
            <span class="class-summary-item">
              <span class="muted">完成率</span>
              <b class="num" data-testid="task-class-rate">{{
                nullablePercentText(classSummary.completionRate)
              }}</b>
            </span>
            <span class="class-summary-item">
              <span class="muted">平均完成度</span>
              <b class="num" data-testid="task-class-average">{{
                nullablePercentText(classSummary.averagePercent)
              }}</b>
            </span>
          </div>
        </div>
        <div
          class="table-wrap"
          tabindex="0"
          role="region"
          aria-label="成员进度矩阵，可横向滚动"
          :aria-busy="loading ? 'true' : undefined"
          data-testid="table-scroll"
        >
          <table class="progress-table">
            <thead>
              <tr>
                <th scope="col" class="member-col">成员</th>
                <th scope="col">班级 / 团队</th>
                <th scope="col" class="num">完成度</th>
                <th v-for="item in items" :key="item.id" scope="col" class="item-col">
                  <span class="item-head" :title="taskItemLabel(item)">{{
                    taskItemLabel(item)
                  }}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="member in visibleMembers"
                :key="member.user_id"
                data-testid="task-progress-row"
              >
                <td class="member-col">
                  <span class="member-cell">
                    <UserLink
                      :user-id="member.user_id"
                      :name="member.name"
                      :username="member.username"
                      mode="avatar"
                      size="sm"
                    />
                    <LongText
                      class="member-name"
                      :text="progressMemberName(member)"
                      data-testid="task-member-name"
                    />
                    <span
                      v-if="progressMemberStudentId(member)"
                      class="muted num member-id"
                      data-testid="task-member-student-id"
                    >
                      {{ progressMemberStudentId(member) }}
                    </span>
                  </span>
                </td>
                <td>
                  <LongText :text="orgText(member)" />
                </td>
                <td class="num">
                  {{ member.done }}/{{ member.total }}
                  <span class="muted">· {{ nullablePercentText(member.percent) }}</span>
                </td>
                <td v-for="item in items" :key="item.id" class="center">
                  <label v-if="canCheck(item)" class="check">
                    <input
                      type="checkbox"
                      :checked="isDone(member.user_id, item.id)"
                      data-testid="task-check"
                      :aria-label="
                        '确认 ' + progressMemberName(member) + ' 的 ' + taskItemLabel(item)
                      "
                      @change="
                        onToggle(
                          member.user_id,
                          item.id,
                          ($event.target as HTMLInputElement).checked,
                        )
                      "
                    />
                    <span class="mark-text" :class="{ done: isDone(member.user_id, item.id) }">
                      {{ isDone(member.user_id, item.id) ? "已确认" : "未确认" }}
                    </span>
                  </label>
                  <span
                    v-else
                    class="mark"
                    :class="{ done: isDone(member.user_id, item.id) }"
                    :title="isDone(member.user_id, item.id) ? '已完成' : '未完成'"
                  >
                    {{ isDone(member.user_id, item.id) ? "✓" : "—" }}
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p v-if="fromSnapshot" class="note">
          该任务已归档：成员与确认状态来自归档快照，不可再人工确认或撤销。
        </p>
        <p v-else-if="canManualCheck" class="note">
          只有「人工题」能勾选或取消；指定题与计题数由平台自动判定，不能手工修改。
        </p>
        <p v-else class="note">
          自动判定题以平台同步到的提交为准；人工确认由助教/管理员/教师操作。
        </p>
      </template>
      <EmptyState v-else title="暂无成员进度" description="任务还没有可解析的成员" compact />
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * 成员进度矩阵（P18）：每成员 done/total/percent + 逐题项明细。
 * MANUAL 题项在 ACTIVE + staff 时可人工确认/撤销；ARCHIVED 或快照模式只读。
 */
import { computed, ref, watch } from "vue"
import LongText from "@/shared/ui/states/LongText.vue"
import UserLink from "@/shared/ui/UserLink.vue"
import LoadingState from "@/shared/ui/states/LoadingState.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import EmptyState from "@/shared/ui/states/EmptyState.vue"
import { nullablePercentText } from "@/shared/utils/nullable"
import type { Task, TaskItem, TaskProgress, TaskProgressMember } from "../api"
import { taskItemLabel } from "../constants"
import {
  ALL_CLASS_FILTER,
  PROGRESS_SORT_OPTIONS,
  filterProgressMembers,
  listProgressClassOptions,
  progressMemberName,
  progressMemberStudentId,
  resolveProgressClassFilter,
  sortProgressMembers,
  summarizeProgressClass,
  type ProgressSort,
} from "../progress"

const props = withDefaults(
  defineProps<{
    task: Task
    progress: TaskProgress | null
    loading?: boolean
    errorText?: string
    canManualCheck?: boolean
    fromSnapshot?: boolean
  }>(),
  { loading: false, errorText: "", canManualCheck: false, fromSnapshot: false },
)

const emit = defineEmits<{
  retry: []
  check: [itemId: string, userId: string, checked: boolean]
}>()

const items = computed(() => [...props.task.items].sort((left, right) => left.sort - right.sort))

const selectedClass = ref(ALL_CLASS_FILTER)
const selectedSort = ref<ProgressSort>("default")

const members = computed(() => props.progress?.members ?? [])
const classOptions = computed(() => listProgressClassOptions(members.value))
const effectiveClassFilter = computed(() =>
  resolveProgressClassFilter(members.value, selectedClass.value),
)
const selectedClassLabel = computed(
  () =>
    classOptions.value.find((option) => option.value === effectiveClassFilter.value)?.label ??
    "全部班级",
)
const showClassSummary = computed(() => effectiveClassFilter.value !== ALL_CLASS_FILTER)
const classSummary = computed(() =>
  summarizeProgressClass(members.value, effectiveClassFilter.value),
)
const visibleMembers = computed(() =>
  sortProgressMembers(
    filterProgressMembers(members.value, effectiveClassFilter.value),
    selectedSort.value,
  ),
)
const memberCountText = computed(() => {
  const total = members.value.length
  if (effectiveClassFilter.value === ALL_CLASS_FILTER) return "共 " + total + " 人"
  return "共 " + total + " 人 · 当前 " + visibleMembers.value.length + " 人"
})

const onClassFilterChange = (event: Event): void => {
  const value = (event.target as HTMLSelectElement).value
  selectedClass.value = classOptions.value.some((option) => option.value === value)
    ? value
    : ALL_CLASS_FILTER
}

const onSortChange = (event: Event): void => {
  const value = (event.target as HTMLSelectElement).value
  selectedSort.value = PROGRESS_SORT_OPTIONS.some((option) => option.value === value)
    ? (value as ProgressSort)
    : "default"
}

// 切换任务（含同路由参数切换）时清掉上一任务的筛选与排序
watch(
  () => props.task.id,
  () => {
    selectedClass.value = ALL_CLASS_FILTER
    selectedSort.value = "default"
  },
)

// 进度刷新或切换后，原班级已不存在则回到全部班级，不把用户卡在空列表
watch(classOptions, (options) => {
  if (selectedClass.value === ALL_CLASS_FILTER) return
  if (!options.some((option) => option.value === selectedClass.value)) {
    selectedClass.value = ALL_CLASS_FILTER
  }
})

const canCheck = (item: TaskItem): boolean =>
  props.canManualCheck && !props.fromSnapshot && item.type === "MANUAL"

const isDone = (userId: string, itemId: string): boolean => {
  const member = props.progress?.members.find((entry) => entry.user_id === userId)
  return member?.items.find((entry) => entry.item_id === itemId)?.done === true
}

const onToggle = (userId: string, itemId: string, checked: boolean): void => {
  emit("check", itemId, userId, checked)
}

const orgText = (member: TaskProgressMember): string => {
  const values = [member.class_name, member.team_name].filter(Boolean)
  return values.length ? values.join(" / ") : "—"
}
</script>

<style scoped>
/* 限高滚动容器：横向滚动条常驻可视区底部，不用滚到成员表末尾才出现 */
.member-count {
  margin: 4px 0 8px;
  font-size: var(--fs-xs);
  line-height: var(--lh-xs);
  color: var(--ink-2);
}
.progress-tools {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 8px 12px;
  min-width: 0;
  margin-bottom: 8px;
}
.progress-tools .field {
  flex: 1 1 160px;
  min-width: 0;
  max-width: 240px;
}
.progress-tools select {
  width: 100%;
  min-width: 0;
  max-width: 100%;
}
.class-summary {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  margin-bottom: 8px;
}
.class-summary-title {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 8px;
  min-width: 0;
  overflow-wrap: anywhere;
}
.class-summary-items {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 16px;
  min-width: 0;
}
.class-summary-item {
  display: inline-flex;
  align-items: baseline;
  gap: 4px;
  white-space: nowrap;
}
.member-cell {
  display: flex;
  align-items: baseline;
  gap: 4px;
  min-width: 0;
  max-width: 220px;
}
.member-name {
  flex: 0 1 auto;
  min-width: 0;
}
.member-id {
  flex: none;
}
.table-wrap {
  width: 100%;
  max-height: 60vh;
  overflow: auto;
  overscroll-behavior: contain;
}
.progress-table {
  width: 100%;
  /* separate：collapse 下 sticky 表头的边框会随滚动消失 */
  border-collapse: separate;
  border-spacing: 0;
  font-size: var(--fs-sm);
}
.progress-table th,
.progress-table td {
  padding: 0 12px;
  border-bottom: 1px solid var(--line-soft);
  text-align: left;
  color: var(--ink-2);
  white-space: nowrap;
}
.progress-table th {
  height: var(--th-h);
  font-size: var(--fs-xs);
  font-weight: var(--fw-medium);
  color: var(--ink-2);
  background: var(--card-2);
  border-bottom-color: var(--line);
}
.progress-table td {
  height: var(--row-h);
  line-height: var(--lh-sm);
}
/* 表头吸顶 */
.progress-table thead th {
  position: sticky;
  top: 0;
  z-index: 2;
}
/* 数据格自带不透明底色：粘性单元格滚过内容时不透底，底色全走主题变量 */
.progress-table tbody td {
  background: var(--card);
}
.progress-table tbody tr:hover td {
  background: var(--card-2);
}
/* 成员名首列吸左；左上角同时吸顶 + 吸左 */
.progress-table .member-col {
  position: sticky;
  left: 0;
  z-index: 1;
  box-shadow: inset -1px 0 0 var(--line-soft);
}
.progress-table thead .member-col {
  z-index: 3;
}
.progress-table .num {
  text-align: right;
  font-variant-numeric: tabular-nums;
  font-weight: var(--fw-num);
}
.progress-table .center {
  text-align: center;
}
.item-col {
  min-width: 96px;
  max-width: 180px;
}
.item-head {
  display: inline-block;
  max-width: 160px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  vertical-align: bottom;
}
.muted {
  font-size: var(--fs-xs);
}
.mark {
  display: inline-block;
  min-width: 20px;
  color: var(--ink-3);
}
.mark.done {
  color: var(--ok);
  font-weight: var(--fw-bold);
}
.check {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  cursor: pointer;
}
.mark-text {
  font-size: var(--fs-xs);
  color: var(--ink-2);
}
.mark-text.done {
  color: var(--ok);
}
.note {
  margin: 12px 0 0;
}
@media (max-width: 640px) {
  .progress-tools .field {
    flex-basis: 100%;
    max-width: none;
  }
  .member-cell {
    max-width: 140px;
  }
}
</style>
