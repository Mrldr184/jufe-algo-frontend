<template>
  <div class="rank-table">
    <MyRankBar v-if="myRank" :my-rank="myRank" />
    <AppTable
      :columns="columns"
      :rows="rows"
      :loading="loading"
      :error="errorText"
      :row-key="(row) => String(row.user_id ?? '')"
      :row-class="rowClass"
      empty-title="还没有排名数据"
      empty-description="换个范围或周期试试"
      @retry="$emit('retry')"
    >
      <template v-if="$slots.empty" #empty>
        <slot name="empty" />
      </template>
      <template #cell-rank="{ row }">
        <span>{{ nullableCountText(row.rank as number | null | undefined) }}</span>
      </template>
      <template #cell-name="{ row }">
        <div class="rank-name-line">
          <UserLink
            :user-id="String(row.user_id ?? '')"
            :name="String(row.name ?? '')"
            :username="String(row.username ?? '')"
          />
          <span v-if="isSelf(row)" class="me-tag">我</span>
        </div>
        <span class="cell-sub">{{ nameSubOf(row) }}</span>
      </template>
      <template #cell-score="{ row }">
        <span class="num">{{ nullableCountText(row.score as number | null | undefined) }}</span>
      </template>
      <template #cell-week="{ row }">
        <!-- 周增量缺失时显示「—」而不是 0（契约：null 表示没有这项数据） -->
        <span class="num">{{
          nullableCountText(row.week_score as number | null | undefined)
        }}</span>
      </template>
      <template #cell-last="{ row }">
        <span class="muted">{{ formatMonthDayTime(row.last_submit_at) }}</span>
      </template>
    </AppTable>
  </div>
</template>

<script setup lang="ts">
/**
 * 排行榜表格（W3e-04）：数值列 tabular-nums；null/undefined 一律「—」，不 fallback 成 0。
 * 判空必须发生在转数字之前——Number(null) === 0，先转再判就分辨不出「没有数据」。
 * 空态默认只给标题；页面可传 #empty 插槽放「刷新」等动作（由调用方决定动作与权限）。
 */
import AppTable, { type TableColumn } from "@/shared/ui/AppTable.vue"
import UserLink from "@/shared/ui/UserLink.vue"
import { useAuthStore } from "@/shared/stores/auth"
import { formatMonthDayTime } from "@/shared/utils/datetime"
import { nullableCountText } from "@/shared/utils/nullable"
import type { RankingRow } from "../api"
import { RANK_SCORE_TITLE } from "../constants"
import MyRankBar from "./MyRankBar.vue"

withDefaults(
  defineProps<{
    rows: Record<string, unknown>[]
    loading?: boolean
    errorText?: string
    /** 同一份响应的 my_rank；null/未传时不渲染置顶条，也不预留空间 */
    myRank?: RankingRow | null
  }>(),
  { loading: false, errorText: "", myRank: null },
)

defineEmits<{ retry: [] }>()

const auth = useAuthStore()

/** 只认登录用户 id：同名不同人不能误标；旧后端缺 my_rank 时仍能标出当前页的自己 */
const isSelf = (row: Record<string, unknown>): boolean => {
  const id = auth.user?.id
  return typeof id === "string" && id.length > 0 && row.user_id === id
}

const rowClass = (row: Record<string, unknown>): string => (isSelf(row) ? "rank-self-row" : "")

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
</style>
