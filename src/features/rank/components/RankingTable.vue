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
      <span class="rank" :class="`tone-${titleFor(row).tone}`">
        {{ nullableCountText(Number(row.rank)) }}
      </span>
    </template>
    <template #cell-name="{ row }">
      <span class="name-cell">
        <LongText :text="String(row.name ?? '') || String(row.username ?? '')" />
        <TitleBadge v-if="display === 'title'" :title="titleFor(row)" />
        <TitleEmblem v-else :title="titleFor(row)" />
      </span>
    </template>
    <template #cell-class="{ row }">
      <LongText :text="String(row.class_name ?? '') || '—'" />
    </template>
    <template #cell-team="{ row }">
      <LongText :text="String(row.team_name ?? '') || '—'" />
    </template>
    <template #cell-score="{ row }">
      <span class="num">{{ nullableCountText(Number(row.score)) }}</span>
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
 * 排行榜表格（W3e-04）：数值列 tabular-nums；null 一律「—」，不 fallback 成 0。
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
    /** 称号展示方式：badge=大徽章放名字上方；title=文字称号在名字旁 */
    display?: TitleDisplay
    /** 当前登录用户 id：用于把「佩戴的称号」优先展示在自己那行 */
    myUserId?: string
    /** 当前用户选择佩戴的称号（为空则按角色/刷题数默认） */
    preferredTitle?: TitleLike | null
  }>(),
  { loading: false, errorText: "", display: "badge", myUserId: "", preferredTitle: null },
)

defineEmits<{ retry: [] }>()

const columns: TableColumn[] = [
  { key: "rank", title: "名次", align: "right" },
  { key: "name", title: "姓名" },
  { key: "class", title: "班级" },
  { key: "team", title: "团队" },
  { key: "score", title: RANK_SCORE_TITLE, align: "right" },
  { key: "week", title: "本周", align: "right" },
  { key: "last", title: "最近提交" },
]
</script>

<style scoped>
.rank {
  font-variant-numeric: tabular-nums;
  font-weight: var(--fw-num);
  color: var(--ink);
}
/* 名次颜色与称号配色一致。 */
.rank.tone-gray {
  color: var(--ink);
}
.rank.tone-green {
  color: color-mix(in srgb, var(--title-green) 55%, var(--ink));
  text-shadow: 0 0 6px color-mix(in srgb, var(--title-green) 45%, transparent);
}
.rank.tone-cyan {
  color: color-mix(in srgb, var(--title-cyan) 55%, var(--ink));
  text-shadow: 0 0 6px color-mix(in srgb, var(--title-cyan) 45%, transparent);
}
.rank.tone-blue {
  color: color-mix(in srgb, var(--title-blue) 55%, var(--ink));
  text-shadow: 0 0 6px color-mix(in srgb, var(--title-blue) 45%, transparent);
}
.rank.tone-violet {
  color: color-mix(in srgb, var(--title-violet) 55%, var(--ink));
  text-shadow: 0 0 6px color-mix(in srgb, var(--title-violet) 45%, transparent);
}
.rank.tone-orange {
  color: color-mix(in srgb, var(--title-orange) 55%, var(--ink));
  text-shadow: 0 0 6px color-mix(in srgb, var(--title-orange) 45%, transparent);
}
.rank.tone-red {
  color: color-mix(in srgb, var(--title-red) 55%, var(--ink));
  font-weight: var(--fw-bold);
  text-shadow: 0 0 8px color-mix(in srgb, var(--title-red) 55%, transparent);
}
.rank.tone-legendary {
  color: var(--title-red-ink);
  font-weight: var(--fw-bold);
  text-shadow: 0 0 8px color-mix(in srgb, var(--title-red-ink) 75%, transparent);
}
.rank.tone-admin {
  color: var(--title-gold);
  font-weight: var(--fw-bold);
  text-shadow: 0 0 8px color-mix(in srgb, var(--title-gold) 70%, transparent);
}
.rank.tone-teacher {
  color: var(--title-ice);
  font-weight: var(--fw-bold);
  text-shadow: 0 0 8px color-mix(in srgb, var(--title-ice) 60%, transparent);
}
.rank.tone-assistant {
  color: var(--title-jade);
  font-weight: var(--fw-bold);
  text-shadow: 0 0 8px color-mix(in srgb, var(--title-jade) 60%, transparent);
}
.name-cell {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  max-width: 100%;
}
.name-cell > :first-child {
  min-width: 0;
}
.num {
  font-variant-numeric: tabular-nums;
}
.muted {
  color: var(--ink-3);
  font-size: 12px;
}
</style>
