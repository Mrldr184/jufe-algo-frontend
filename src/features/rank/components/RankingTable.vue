<template>
  <AppTable
    :columns="columns"
    :rows="rows"
    :loading="loading"
    :error="errorText"
    :row-key="(row) => String(row.user_id ?? '')"
    empty-title="还没有排名数据"
    empty-description="换个范围或周期试试"
    @retry="$emit('retry')"
  >
    <template v-if="$slots.empty" #empty>
      <slot name="empty" />
    </template>
    <template #cell-rank="{ row }">
      <span class="rank">{{ nullableCountText(row.rank as number | null | undefined) }}</span>
    </template>
    <template #cell-name="{ row }">
      <span class="name-cell">
        <span class="name-line">
          <LongText :text="String(row.name ?? '') || String(row.username ?? '')" />
          <span v-if="showTitles" class="title-slot">
            <TitleBadge v-if="display === 'title'" :title="titleFor(row)" />
            <TitleEmblem v-else :title="titleFor(row)" />
          </span>
        </span>
        <span class="cell-sub">{{ nameSubOf(row) }}</span>
      </span>
    </template>
    <template #cell-score="{ row }">
      <span class="num">{{ nullableCountText(row.score as number | null | undefined) }}</span>
    </template>
    <template #cell-week="{ row }">
      <!-- 周增量缺失时显示「—」而不是 0（契约：null 表示没有这项数据） -->
      <span class="num">{{ nullableCountText(row.week_score as number | null | undefined) }}</span>
    </template>
    <template #cell-last="{ row }">
      <span class="muted">{{ formatMonthDayTime(row.last_submit_at) }}</span>
    </template>
  </AppTable>
</template>

<script setup lang="ts">
/**
 * 排行榜表格（W3e-04）：数值列 tabular-nums；null/undefined 一律「—」，不 fallback 成 0。
 * 判空必须发生在转数字之前——Number(null) === 0，先转再判就分辨不出「没有数据」。
 * 空态默认只给标题；页面可传 #empty 插槽放「刷新」等动作（由调用方决定动作与权限）。
 */
import AppTable, { type TableColumn } from "@/shared/ui/AppTable.vue"
import LongText from "@/shared/ui/states/LongText.vue"
import { formatMonthDayTime } from "@/shared/utils/datetime"
import { nullableCountText } from "@/shared/utils/nullable"
import { RANK_SCORE_TITLE } from "../constants"
import TitleBadge from "./TitleBadge.vue"
import TitleEmblem from "./TitleEmblem.vue"
import { titleForUser, type TitleLike } from "../titles"
import type { TitleDisplay } from "../titleDisplay"

/**
 * 称号来源优先级：
 * 1. 当前用户那行且已选择佩戴称号 → 佩戴的称号；
 * 2. 角色称号（管理员/助教/教师）；
 * 3. 按刷题数取成长称号。
 */
const titleFor = (row: Record<string, unknown>): TitleLike => {
  const isSelf = Boolean(props.myUserId) && String(row.user_id ?? "") === props.myUserId
  if (isSelf && props.preferredTitle) return props.preferredTitle
  return titleForUser(String(row.role ?? ""), Number(row.score ?? 0))
}

const props = withDefaults(
  defineProps<{
    rows: Record<string, unknown>[]
    loading?: boolean
    errorText?: string
    /** 称号展示方式：badge=徽章图标；title=带名字的称号 */
    display?: TitleDisplay
    /** 当前登录用户 id：用于把「佩戴的称号」优先展示在自己那行 */
    myUserId?: string
    /** 当前用户选择佩戴的称号（为空则按角色/刷题数默认） */
    preferredTitle?: TitleLike | null
    /** 是否显示称号（周榜 score 是周增量，不能映射段位；仅生涯榜显示） */
    showTitles?: boolean
  }>(),
  {
    loading: false,
    errorText: "",
    display: "title",
    myUserId: "",
    preferredTitle: null,
    showTitles: true,
  },
)

defineEmits<{ retry: [] }>()

const columns: TableColumn[] = [
  { key: "rank", title: "名次", align: "right", width: "48px" },
  { key: "name", title: "姓名", primary: true },
  { key: "score", title: RANK_SCORE_TITLE, align: "right", width: "112px" },
  { key: "week", title: "本周", align: "right", width: "64px", hide: "640" },
  { key: "last", title: "最近提交", width: "112px", hide: "640" },
]

/** 班级 / 团队统一进姓名次行：表格不再被长班名/队名撑宽（全组状态也适用） */
const nameSubOf = (row: Record<string, unknown>): string => {
  const values = [row.class_name, row.team_name].filter(Boolean).join(" · ")
  return values || "—"
}
</script>

<style scoped>
:deep(.table) {
  table-layout: fixed;
}
.rank {
  color: var(--ink);
  font-variant-numeric: tabular-nums;
  font-weight: var(--fw-num);
}
.name-cell {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.name-line {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}
.name-line > :first-child {
  flex: 0 1 auto;
  min-width: 0;
}
.title-slot {
  display: inline-flex;
  flex: none;
}
</style>
