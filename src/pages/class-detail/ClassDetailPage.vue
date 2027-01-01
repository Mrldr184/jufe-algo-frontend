<template>
  <section class="page">
    <NoPermission v-if="forbidden" description="当前账号无权查看该班级。" />

    <template v-else>
      <PageHeader :crumbs="crumbs">
        <AppButton v-if="canExport" size="sm" data-testid="class-export" @click="exportOpen = true">
          导出
        </AppButton>
        <AppButton size="sm" :disabled="loading" data-testid="class-refresh" @click="load">
          刷新
        </AppButton>
      </PageHeader>

      <ErrorState v-if="errorText" title="班级统计加载失败" :message="errorText" @retry="load" />

      <template v-else>
        <div class="card">
          <div class="card-h">
            <div class="card-t">成员榜</div>
            <div class="card-s">
              按累计已解决排序；人数 {{ nullableCountText(stats?.member_count) }}
            </div>
          </div>
          <div class="card-b">
            <AppTable
              :columns="memberColumns"
              :rows="memberRows"
              :loading="loading"
              :row-key="(row) => String(row.user_id ?? '')"
              empty-title="这个班还没有成员"
              empty-description="名单导入后，认领成功的学生会出现在这里"
            >
              <template #cell-rank="{ row }">
                <span class="num">{{ nullableCountText(row.rank as number) }}</span>
              </template>
              <template #cell-name="{ row }">
                <UserLink
                  :user-id="String(row.user_id ?? '')"
                  :name="String(row.name ?? '')"
                  :username="String(row.username ?? '')"
                />
              </template>
              <template #cell-role="{ row }">{{ userRoleLabel(String(row.role ?? "")) }}</template>
              <template #cell-total="{ row }">
                <span class="num">{{ nullableCountText(row.total_ac as number) }}</span>
              </template>
              <template #cell-week="{ row }">
                <span class="num">{{ nullableCountText(row.week_ac as number) }}</span>
              </template>
              <template #cell-last="{ row }">
                <span class="muted">{{ formatMonthDayTime(row.last_submit_at) }}</span>
              </template>
            </AppTable>
          </div>
        </div>

        <div class="card">
          <div class="card-h">
            <div class="card-t">近 365 天每日 AC</div>
            <div class="card-s">
              按 Asia/Shanghai 自然日切分、固定 365 点（含无数据日）
              <span v-if="excludedNote" data-testid="class-availability">
                · {{ excludedNote }}</span
              >
            </div>
          </div>
          <div class="card-b">
            <LoadingState v-if="loading" title="正在读取日序列" subtitle="" :height="120" />
            <HeatmapCard
              v-else
              :data="dailyCells"
              :year="currentYear"
              :kind-label="'AC'"
              :loading="false"
              :error="''"
            />
          </div>
        </div>

        <div class="card">
          <div class="card-h">
            <div class="card-t">本班团队</div>
            <div class="card-s">队长当前属于该班的在用团队</div>
          </div>
          <div class="card-b">
            <AppTable
              :columns="teamColumns"
              :rows="teamRows"
              :loading="loading"
              :row-key="(row) => String(row.team_id ?? '')"
              empty-title="本班暂无团队"
              empty-description="团队由组长申请、管理员审核"
            >
              <template #cell-name="{ row }">
                <LongText :text="String(row.team_name ?? '')" />
              </template>
              <template #cell-members="{ row }">
                <span class="num">{{ nullableCountText(row.members as number) }}</span>
              </template>
              <template #cell-total="{ row }">
                <span class="num">{{ nullableCountText(row.total_ac as number) }}</span>
              </template>
              <template #cell-week="{ row }">
                <span class="num">{{ nullableCountText(row.week_ac as number) }}</span>
              </template>
            </AppTable>
          </div>
        </div>
      </template>
    </template>

    <ExportDialog
      :open="exportOpen"
      default-target-type="CLASS"
      :default-target-id="classId"
      :default-target-name="title"
      @close="exportOpen = false"
    />
  </section>
</template>

<script setup lang="ts">
/**
 * 班级详情页（/classes/:id）。
 *
 * 数据来自 OJD 班级统计（汇总 + members + daily_series 365 + teams）；
 * 力扣日 AC 不可得时后端用 availability.excluded_platforms 说明，**不用 0 冒充**，
 * 本页把该说明直接透出，数值缺失一律「—」。
 */
import { computed, onMounted, ref } from "vue"
import { useRoute } from "vue-router"
import { ExportDialog } from "@/features/exports"
import AppButton from "@/shared/ui/AppButton.vue"
import AppTable, { type TableColumn } from "@/shared/ui/AppTable.vue"
import LongText from "@/shared/ui/states/LongText.vue"
import UserLink from "@/shared/ui/UserLink.vue"

import LoadingState from "@/shared/ui/states/LoadingState.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import NoPermission from "@/shared/ui/states/NoPermission.vue"
import {
  HeatmapCard,
  availabilityNote,
  fetchClassBrief,
  fetchClassStatistics,
  type ClassStatistics,
} from "@/features/stats"
import { classTypeText } from "@/shared/utils/adminLabels"
import { formatMonthDayTime } from "@/shared/utils/datetime"
import { nullableCountText } from "@/shared/utils/nullable"
import { platformLabelOf } from "@/shared/utils/platform"
import { userRoleLabel } from "@/shared/utils/role"
import { problemMessage } from "@/shared/api/problem"
import { useAuthStore } from "@/shared/stores/auth"
import PageHeader from "@/shared/ui/PageHeader.vue"

const crumbs = computed(() => [{ label: "排行榜", to: "/rank" }, { label: title.value }])

const route = useRoute()
const classId = computed(() => String(route.params.id ?? ""))
const auth = useAuthStore()
/** 班级导出：助教 / 管理员 / 教师可见（学生无 export.create_class_team_task） */
const canExport = computed(() => auth.isStaff)
const exportOpen = ref(false)

const stats = ref<ClassStatistics | null>(null)
const brief = ref<{ name?: string; type?: string } | null>(null)
const loading = ref(true)
const errorText = ref("")
const forbidden = ref(false)

const title = computed(() => brief.value?.name || stats.value?.class_name || "班级详情")
const typeText = computed(() => (brief.value?.type ? classTypeText(brief.value.type) : "班级"))
const excludedNote = computed(() => availabilityNote(stats.value?.availability, platformLabelOf))

const currentYear = computed(() => {
  const last = stats.value?.daily_series?.[stats.value.daily_series.length - 1]?.date
  return last ? Number(last.slice(0, 4)) : new Date().getFullYear()
})

const memberColumns: TableColumn[] = [
  { key: "rank", title: "班内排名", align: "right", width: "64px" },
  { key: "name", title: "姓名", primary: true },
  { key: "role", title: "角色", hide: "1024" },
  { key: "total", title: "累计已解决", align: "right", width: "112px" },
  { key: "week", title: "本周已解决", align: "right", width: "112px", hide: "640" },
  { key: "last", title: "最近提交", width: "120px", hide: "640" },
]

const teamColumns: TableColumn[] = [
  { key: "name", title: "团队", primary: true },
  { key: "members", title: "人数", align: "right", width: "64px" },
  { key: "total", title: "累计已解决", align: "right", width: "112px" },
  { key: "week", title: "本周已解决", align: "right", width: "112px", hide: "640" },
]

const memberRows = computed(
  () => (stats.value?.members ?? []) as unknown as Record<string, unknown>[],
)
const teamRows = computed(() => (stats.value?.teams ?? []) as unknown as Record<string, unknown>[])

/** 日序列 → 热力图格子（ac 为 0 是真实的 0；缺失日由后端零填充，本页不二次计算） */
const dailyCells = computed(() =>
  (stats.value?.daily_series ?? []).map((point) => ({ date: point.date, count: point.ac })),
)

const load = async (): Promise<void> => {
  if (!classId.value) {
    loading.value = false
    errorText.value = "缺少班级 ID"
    return
  }
  loading.value = true
  errorText.value = ""
  // 班级基础信息失败不阻塞统计（标题回落到统计里的 class_name）
  const [statsResult, briefResult] = await Promise.all([
    fetchClassStatistics(classId.value),
    fetchClassBrief(classId.value),
  ])
  loading.value = false
  if (briefResult.data) brief.value = { name: briefResult.data.name, type: briefResult.data.type }
  if (statsResult.problem) {
    if (statsResult.problem.status === 403) forbidden.value = true
    errorText.value = problemMessage(statsResult.problem)
    return
  }
  stats.value = statsResult.data
}

onMounted(load)
</script>

<style scoped>
.num {
  font-variant-numeric: tabular-nums;
}
.muted {
  color: var(--ink-3);
  font-size: 12px;
}

@media (max-width: 640px) {
  :deep(.table) {
    table-layout: fixed;
  }
}
</style>
