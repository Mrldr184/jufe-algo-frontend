<template>
  <section class="page">
    <PageHeader :crumbs="crumbs">
      <AppButton size="sm" :disabled="classesLoading" data-testid="coach-refresh" @click="reload">
        刷新
      </AppButton>
    </PageHeader>

    <NoPermission v-if="forbidden" description="只有助教 / 教师 / 管理员可以查看全组状态。" />

    <template v-else>
      <ErrorState
        v-if="classesError"
        title="班级列表加载失败"
        :message="classesError"
        @retry="reload"
      />

      <LoadingState v-else-if="classesLoading && classes.length === 0" title="正在读取班级列表" />

      <div v-else-if="classes.length === 0" class="card" data-testid="coach-empty">
        <EmptyState
          title="还没有可查看的班级"
          description="名单导入或管理员建班后，这里会出现班级与统计"
          icon="inbox"
        >
          <AppButton size="sm" @click="reload">刷新</AppButton>
        </EmptyState>
      </div>

      <div v-else class="grid">
        <section class="card" data-testid="coach-class-list">
          <div class="card-h">
            <div class="card-t">班级列表</div>
            <div class="card-s">共 {{ classes.length }} 个在用班级</div>
          </div>
          <div class="card-b class-list" role="group" aria-label="班级列表">
            <button
              v-for="item in classes"
              :key="item.id"
              type="button"
              class="class-btn"
              :class="{ on: item.id === selectedId }"
              :aria-pressed="item.id === selectedId"
              :data-testid="'coach-class-' + item.id"
              @click="select(item.id)"
            >
              <LongText :text="item.name" />
              <span class="meta">
                <span class="badge other">{{ classTypeLabel(item.type) }}</span>
                <span class="num">{{ item.member_count ?? 0 }} 人</span>
              </span>
            </button>
          </div>
        </section>

        <div class="main-col">
          <section class="card" data-testid="coach-class-stats">
            <div class="card-h">
              <div class="card-t">班级统计</div>
              <div class="card-s">
                <RouterLink v-if="selectedId" :to="'/classes/' + selectedId" class="link">
                  查看班级详情 →
                </RouterLink>
              </div>
            </div>
            <div class="card-b">
              <ErrorState
                v-if="statsError"
                title="班级统计加载失败"
                :message="statsError"
                @retry="loadStats"
              />
              <LoadingState
                v-else-if="statsLoading"
                title="正在读取班级统计"
                subtitle=""
                :height="90"
              />
              <dl v-else-if="stats" class="kpis">
                <div class="kpi">
                  <dt>成员</dt>
                  <dd class="num">{{ stats.member_count }}</dd>
                </div>
                <div class="kpi">
                  <dt>已解决题数</dt>
                  <dd class="num">{{ stats.total_ac }}</dd>
                </div>
                <div class="kpi">
                  <dt>本周已解决</dt>
                  <dd class="num">{{ stats.week_ac }}</dd>
                </div>
                <div class="kpi">
                  <dt>人均已解决</dt>
                  <dd class="num">{{ stats.avg_ac.toFixed(1) }}</dd>
                </div>
                <div class="kpi">
                  <dt>本周活跃</dt>
                  <dd class="num">{{ stats.active_members ?? "—" }}</dd>
                </div>
              </dl>
              <EmptyState v-else title="暂无班级统计" description="同步一次 OJ 数据后再看看" />
              <p v-if="statsNote" class="note" data-testid="coach-availability">{{ statsNote }}</p>
            </div>
          </section>

          <section class="card" data-testid="coach-class-ranking">
            <div class="card-h">
              <div class="card-t">班内榜</div>
              <div class="card-s">本班成员按已解决题数排名</div>
            </div>
            <div class="card-b">
              <RankingTable
                :rows="rankRows"
                :loading="rankLoading"
                :error-text="rankError"
                @retry="loadRanking"
              />
              <CursorPager
                :has-prev="rankHasPrev"
                :has-next="rankHasNext"
                :depth="rankDepth"
                :disabled="rankLoading"
                @prev="rankGoPrev"
                @next="rankGoNext"
              />
            </div>
          </section>
        </div>
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
/**
 * 全组状态（P30，staff）：班级列表 + 班级统计 + 班内榜。
 *
 * - 班级列表：GET /api/classes（staff 可读；缺省只返回 ACTIVE）；
 * - 班级统计：GET /api/classes/{id}/statistics（汇总 + 365 天序列；本页只展示汇总）；
 * - 班内榜：GET /api/rankings?scope=CLASS&scope_id=（游标；不支持 offset）；
 * - 403（学生）走 NoPermission；班级列表/统计/榜单各自错误态可重试。
 */
import { computed, onMounted, ref, watch } from "vue"
import { RouterLink } from "vue-router"
import { listClasses, type AdminClass } from "@/features/admin-classes"
import { fetchClassStatistics, type ClassStatistics } from "@/features/stats"
import { RankingTable, useRankings } from "@/features/rank"
import { problemMessage } from "@/shared/api/problem"
import AppButton from "@/shared/ui/AppButton.vue"
import CursorPager from "@/shared/ui/CursorPager.vue"
import EmptyState from "@/shared/ui/states/EmptyState.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import LoadingState from "@/shared/ui/states/LoadingState.vue"
import LongText from "@/shared/ui/states/LongText.vue"
import NoPermission from "@/shared/ui/states/NoPermission.vue"
import { platformLabelOf } from "@/shared/utils/platform"
import PageHeader from "@/shared/ui/PageHeader.vue"

const crumbs = [{ label: "全组状态" }]

const classes = ref<AdminClass[]>([])
const classesLoading = ref(true)
const classesError = ref("")
const forbidden = ref(false)
const selectedId = ref("")

const stats = ref<ClassStatistics | null>(null)
const statsLoading = ref(false)
const statsError = ref("")

const {
  rows: rankRowsRaw,
  loading: rankLoading,
  errorText: rankError,
  hasNext: rankHasNext,
  hasPrev: rankHasPrev,
  depth: rankDepth,
  applyFilters,
  refresh: refreshRank,
  goNext: rankGoNext,
  goPrev: rankGoPrev,
} = useRankings()

const rankRows = computed(() => rankRowsRaw.value as unknown as Record<string, unknown>[])

const statsNote = computed(() => {
  const excluded = stats.value?.availability?.excluded_platforms ?? []
  if (!excluded.length) return ""
  return (
    excluded.map((item) => platformLabelOf(item)).join("、") +
    "没有每日 AC 明细，今日/本周聚合不含这些平台（不以 0 冒充）。"
  )
})

const classTypeLabel = (type: unknown): string => (type === "ELECTIVE" ? "选课班" : "行政班")

const loadClasses = async (): Promise<void> => {
  classesLoading.value = true
  classesError.value = ""
  forbidden.value = false
  const result = await listClasses({ limit: 100, status: "ACTIVE" })
  classesLoading.value = false
  if (result.problem) {
    classes.value = []
    if (result.problem.status === 403) {
      forbidden.value = true
      return
    }
    classesError.value = problemMessage(result.problem)
    return
  }
  classes.value = result.data?.items ?? []
  if (!selectedId.value && classes.value.length) {
    selectedId.value = classes.value[0]?.id ?? ""
  }
}

const loadStats = async (): Promise<void> => {
  if (!selectedId.value) {
    stats.value = null
    return
  }
  statsLoading.value = true
  statsError.value = ""
  const result = await fetchClassStatistics(selectedId.value)
  statsLoading.value = false
  if (result.problem) {
    stats.value = null
    statsError.value = problemMessage(result.problem)
    return
  }
  stats.value = result.data
}

const loadRanking = async (): Promise<void> => {
  if (!selectedId.value) return
  await applyFilters({ scope: "CLASS", scopeId: selectedId.value, period: "CAREER" })
}

const select = (id: string): void => {
  if (id === selectedId.value) return
  selectedId.value = id
}

const reload = (): void => {
  void loadClasses()
}

watch(selectedId, () => {
  void loadStats()
  void loadRanking()
})

onMounted(() => {
  void loadClasses()
})
</script>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: 16px;
  max-width: 1200px;
}
.grid {
  display: grid;
  grid-template-columns: 300px minmax(0, 1fr);
  gap: 16px;
  align-items: start;
}
.main-col {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
}
.class-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
  max-height: 520px;
  overflow-y: auto;
}
.class-btn {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 6px;
  width: 100%;
  padding: 8px 10px;
  border: 1px solid transparent;
  border-radius: var(--r-ctl);
  background: transparent;
  color: var(--ink);
  font-family: var(--font);
  font-size: 13px;
  text-align: left;
  cursor: pointer;
}
.class-btn:hover {
  background: var(--card-2);
}
.class-btn.on {
  border-color: var(--line);
  background: var(--card-2);
}
.class-btn:focus-visible {
  outline: none;
  box-shadow: var(--focus-ring);
}
.meta {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: var(--ink-3);
}
.kpis {
  display: flex;
  flex-wrap: wrap;
  gap: 24px;
  margin: 0;
}
.kpi dt {
  font-size: 12px;
  color: var(--ink-3);
}
.kpi dd {
  margin: 4px 0 0;
  font-size: 18px;
  font-weight: var(--fw-bold);
  color: var(--ink);
}
.note {
  margin: 12px 0 0;
  font-size: 12px;
  color: var(--ink-2);
  overflow-wrap: anywhere;
}
.link {
  color: var(--accent);
  font-size: 12px;
}
@media (max-width: 1024px) {
  .grid {
    grid-template-columns: minmax(0, 1fr);
  }
  .class-list {
    flex-direction: row;
    flex-wrap: wrap;
    max-height: none;
  }
  .class-btn {
    width: auto;
    min-width: 200px;
    flex: 1 1 200px;
  }
}
</style>
